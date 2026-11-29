import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AgentConfigDto, Usage } from '@evals/types';
import { materializeHermesHome } from './config-materializer';
import { parseStateDb } from './hermes-session.parser';
import { computeCost } from '../modules/analysis/pricing';
import { providerEnv, redactProviderKeys } from './provider-env';
import { withLocalGateway } from './local-gateway';

export interface HermesRunRequest {
  runId: string;
  instruction: string;
  config: AgentConfigDto;
  timeoutMs: number;
  runtimeRoot: string;
}

export interface HermesRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  stateDbPath: string | null;
  hermesSessionId: string | null;
  usage: Usage | null;
  classified: 'ok' | 'timeout' | 'infra_error' | 'agent_error';
  traceDegraded: boolean;
}

export function classifyHermesResult(
  code: number, timedOut: boolean, spawnError: Error | undefined, failureDetails: string,
): HermesRunResult['classified'] {
  if (spawnError) return 'infra_error';
  if (timedOut) return 'timeout';
  if (code !== 0 && /429|rate.?limit|ECONNRESET|ETIMEDOUT|5\d\d/i.test(failureDetails)) return 'infra_error';
  return code === 0 ? 'ok' : 'agent_error';
}

export function buildHermesArgs(req: HermesRunRequest): string[] {
  const args = [
    'chat',
    '--yolo',
    '--query', req.instruction,
    '--oneshot',
    '--provider', req.config.provider,
    '-m', req.config.model,
  ];
  if (req.config.toolsets.length) args.push('-t', req.config.toolsets.join(','));
  if (req.config.skills.length) args.push('-s', req.config.skills.join(','));
  if (!req.config.memoryEnabled && req.config.skills.length === 0) {
    args.push('--ignore-rules');
  }
  return args;
}

export function buildHermesEnv(
  req: HermesRunRequest,
  runHome: string,
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const keys = process.platform === 'win32'
    ? ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE']
    : ['PATH', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR'];
  const env: NodeJS.ProcessEnv = {};
  for (const key of keys) {
    if (source[key] != null) env[key] = source[key];
  }
  env.HOME = runHome;
  env.HERMES_HOME = runHome;
  return { ...env, ...providerEnv(req.config, source) };
}

export async function runHermes(req: HermesRunRequest): Promise<HermesRunResult> {
  const runDir = join(req.runtimeRoot, req.runId);
  const workdir = join(runDir, 'workdir');
  const runHome = join(runDir, 'hermes-home');
  await mkdir(workdir, { recursive: true });
  await materializeHermesHome(runHome, req.config);

  const args = buildHermesArgs(req);
  const started = Date.now();

  const env = buildHermesEnv(req, runHome);
  const proc = await withLocalGateway(runHome, workdir, env, () => new Promise<{
    code: number;
    out: string;
    err: string;
    timedOut: boolean;
    spawnError?: Error;
  }>((resolve) => {
    const child = spawn(process.env.HERMES_BIN ?? 'hermes', args, {
      cwd: workdir,
      env,
    });
    let out = '', err = '';
    let timedOut = false;
    let spawnError: Error | undefined;
    let settled = false;
    child.stdout.on('data', (d) => (out = appendCapped(out, d)));
    child.stderr.on('data', (d) => (err = appendCapped(err, d)));
    child.on('error', (e) => { spawnError = e; });
    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, req.timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timeoutTimer);
      if (settled) return;
      settled = true;
      resolve({ code: code ?? -1, out, err, timedOut, spawnError });
    });
  }));

  const stateDbPath = join(runHome, 'state.db');
  let usage: Usage | null = null;
  let sessionId: string | null = null;
  let traceDegraded = false;

  try {
    const parsed = await parseStateDb(stateDbPath);
    sessionId = parsed.sessionId;
    usage = toUsage(req.config.model, parsed.session);
  } catch {
    traceDegraded = true;
  }

  const failureDetails = redactProviderKeys([proc.out, proc.err].filter(Boolean).join('\n'), env);
  const classified = classifyHermesResult(proc.code, proc.timedOut, proc.spawnError, failureDetails);

  return {
    exitCode: proc.code,
    stdout: proc.out,
    stderr: proc.spawnError
      ? `${failureDetails}\nUnable to start Hermes: ${proc.spawnError.message}`
      : proc.code === 0 ? proc.err : failureDetails,
    durationMs: Date.now() - started,
    stateDbPath: sessionId ? stateDbPath : null,
    hermesSessionId: sessionId,
    usage,
    classified,
    traceDegraded,
  };
}

function toUsage(model: string, s: SessionRow): Usage {
  const inputTokens = s.input_tokens ?? 0;
  const outputTokens = s.output_tokens ?? 0;
  const computed = computeCost(model, {
    inputTokens,
    outputTokens,
    cacheReadTokens: s.cache_read_tokens ?? 0,
    cacheWriteTokens: s.cache_write_tokens ?? 0,
  });
  const hermes = s.estimated_cost_usd ?? null;
  const mismatch = hermes != null && computed != null && Math.abs(hermes - computed) / Math.max(computed, 1e-6) > 0.10;
  return {
    inputTokens, outputTokens,
    cacheReadTokens: s.cache_read_tokens ?? 0,
    cacheWriteTokens: s.cache_write_tokens ?? 0,
    hermesEstimatedCostUsd: hermes,
    computedCostUsd: computed,
    costMismatch: mismatch,
  };
}

export interface SessionRow {
  id: string;
  input_tokens?: number;
  output_tokens?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  estimated_cost_usd?: number | null;
}

const CAPTURE_LIMIT = 1_000_000;

function appendCapped(current: string, chunk: unknown): string {
  const text = String(chunk);
  if (current.length >= CAPTURE_LIMIT) return current;
  return current + text.slice(0, CAPTURE_LIMIT - current.length);
}