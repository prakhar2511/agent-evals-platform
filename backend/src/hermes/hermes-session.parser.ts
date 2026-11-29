import { DatabaseSync } from 'node:sqlite';
import type { TraceEvent } from '@evals/types';
import type { SessionRow } from './hermes.adapter';

export interface ParsedSession {
  sessionId: string;
  session: SessionRow;
  events: TraceEvent[];
}

interface MessageRow {
  role: string; content: string | null; tool_calls: string | null;
  tool_name: string | null; timestamp: number;
}

export async function parseStateDb(path: string): Promise<ParsedSession> {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const session = db.prepare('SELECT * FROM sessions ORDER BY started_at DESC LIMIT 1').get() as unknown as SessionRow | undefined;
    if (!session) throw new Error('state.db has no sessions');

    const cols = db.prepare('PRAGMA table_info(messages)').all() as unknown as Array<{ name: string }>;
    const hasActive = cols.some((c) => c.name === 'active');
    const sql = hasActive
      ? 'SELECT role, content, tool_calls, tool_name, timestamp FROM messages WHERE session_id = ? AND active = 1 ORDER BY timestamp'
      : 'SELECT role, content, tool_calls, tool_name, timestamp FROM messages WHERE session_id = ? ORDER BY timestamp';
    const rows = db.prepare(sql).all(session.id) as unknown as MessageRow[];

    const events: TraceEvent[] = [];
    let pendingTool: string | null = null;

    for (const r of rows) {
      const at = Math.round((r.timestamp ?? 0) * 1000);
      if (r.tool_calls) {
        for (const call of safeParseCalls(r.tool_calls)) {
          pendingTool = call.name;
          events.push({ kind: 'tool_call', at, tool: call.name, args: call.args });
        }
      }
      if (r.role === 'tool') {
        const { ok, value } = inspectToolResult(r.content);
        events.push({ kind: 'tool_result', at, tool: r.tool_name ?? pendingTool ?? 'unknown', result: value, ok });
        pendingTool = null;
      } else if (r.role === 'assistant' || r.role === 'user') {
        events.push({ kind: 'message', at, role: r.role, text: r.content ?? '' });
      }
    }

    const last = [...events].reverse().find(
      (e): e is Extract<TraceEvent, { kind: 'message' }> => e.kind === 'message' && e.role === 'assistant',
    );
    if (last) events.push({ kind: 'final', at: last.at, text: last.text });

    return { sessionId: session.id, session, events };
  } finally {
    db.close();
  }
}

function safeParseCalls(raw: string): Array<{ name: string; args: unknown }> {
  try {
    const list = JSON.parse(raw) as Array<{ function?: { name?: string; arguments?: string } }>;
    return list.map((c) => ({ name: c.function?.name ?? 'unknown', args: safeJson(c.function?.arguments) }));
  } catch {
    return [{ name: 'unknown', args: raw }];
  }
}

function safeJson(s?: string): unknown {
  if (!s) return null;
  try { return JSON.parse(s); } catch { return s; }
}

function inspectToolResult(content: string | null): { ok: boolean; value: unknown } {
  if (content == null) return { ok: true, value: null };
  const parsed = safeJson(content);
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (obj.success === false || obj.error) return { ok: false, value: parsed };
  }
  if (/^\s*(error|traceback|exception)\b/i.test(content)) return { ok: false, value: content };
  return { ok: true, value: parsed };
}