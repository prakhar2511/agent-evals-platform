import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseStateDb } from '../src/hermes/hermes-session.parser';

describe('Hermes state database parser', () => {
  it('reads the latest session and its active message trace using Node SQLite', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'evals-hermes-state-'));
    const path = join(directory, 'state.db');
    const db = new DatabaseSync(path);
    db.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, started_at REAL, input_tokens INTEGER, output_tokens INTEGER,
        cache_read_tokens INTEGER, cache_write_tokens INTEGER, estimated_cost_usd REAL
      );
      CREATE TABLE messages (
        session_id TEXT, role TEXT, content TEXT, tool_calls TEXT, tool_name TEXT,
        timestamp REAL, active INTEGER
      );
      INSERT INTO sessions VALUES ('session-1', 1700000000, 3, 5, 0, 0, NULL);
      INSERT INTO messages VALUES ('session-1', 'user', 'Question', NULL, NULL, 1700000000, 1);
      INSERT INTO messages VALUES ('session-1', 'assistant', 'Answer', NULL, NULL, 1700000001, 1);
    `);
    db.close();

    try {
      const parsed = await parseStateDb(path);
      expect(parsed.sessionId).toBe('session-1');
      expect(parsed.session.input_tokens).toBe(3);
      expect(parsed.events).toEqual([
        { kind: 'message', at: 1700000000000, role: 'user', text: 'Question' },
        { kind: 'message', at: 1700000001000, role: 'assistant', text: 'Answer' },
        { kind: 'final', at: 1700000001000, text: 'Answer' },
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
