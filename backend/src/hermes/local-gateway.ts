import { ChildProcess, execFile, spawn } from 'node:child_process';
import { redactProviderKeys } from './provider-env';

const READY_CHECK = `
import sys, time
from hermes_cli.gateway_runtime import discover_gateway_endpoint
deadline = time.monotonic() + 60
while time.monotonic() < deadline:
    result = discover_gateway_endpoint(sys.argv[1])
    if result.state == "ready":
        sys.exit(0)
    if result.state in ("inaccessible", "incompatible", "conflict"):
        print("gateway discovery: " + str(result.reason_code), file=sys.stderr)
        sys.exit(1)
    time.sleep(0.5)
print("gateway readiness timed out", file=sys.stderr)
sys.exit(1)
`;

function stopGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform === 'win32') child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH')) throw error;
  }
}

async function stopGateway(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  stopGroup(child, 'SIGTERM');
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    closed,
    new Promise<void>((resolve) => { timer = setTimeout(resolve, 5000); }),
  ]);
  if (timer) clearTimeout(timer);
  if (child.exitCode === null && child.signalCode === null) {
    stopGroup(child, 'SIGKILL');
    await closed;
  }
}

export async function withLocalGateway<T>(
  home: string, workdir: string, env: NodeJS.ProcessEnv, run: () => Promise<T>,
): Promise<T> {
  const mode = process.env.HERMES_GATEWAY_MODE ?? 'managed';
  if (mode === 'disabled') return run();
  if (mode !== 'managed') throw new Error('HERMES_GATEWAY_MODE must be managed or disabled');

  const gateway = spawn(process.env.HERMES_BIN ?? 'hermes', ['gateway', 'run', '--force', '--no-supervise'], {
    cwd: workdir, env, detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderr = '';
  gateway.stderr?.on('data', (data) => { stderr = (stderr + String(data)).slice(-4000); });
  const exited = new Promise<never>((_, reject) => {
    gateway.once('error', (error) => reject(new Error(`gateway spawn failed: ${error.message}`)));
    gateway.once('close', (code) => {
      const safe = redactProviderKeys(stderr, env);
      reject(new Error(`gateway exited before readiness (${code}): ${safe.slice(-500)}`));
    });
  });
  let readiness: ChildProcess | undefined;
  const ready = new Promise<void>((resolve, reject) => {
    readiness = execFile('python', ['-c', READY_CHECK, home], { cwd: workdir, env, timeout: 65_000 }, (error, _stdout, err) => {
      if (error) reject(new Error(`gateway readiness failed: ${err.trim() || error.message}`));
      else resolve();
    });
  });
  try {
    await Promise.race([ready, exited]);
    return await run();
  } finally {
    if (readiness && readiness.exitCode === null && readiness.signalCode === null) readiness.kill();
    await stopGateway(gateway);
  }
}
