import { Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AgentConfigDto } from '@evals/types';
import { materializeHermesHome } from './config-materializer';
import { buildHermesArgs, buildHermesEnv, HermesRunRequest } from './hermes.adapter';
import { withLocalGateway } from './local-gateway';
import { redactProviderKeys } from './provider-env';

@Injectable()
export class PreflightService {
  private readonly maxCapturedError = 32_000;

  async check(cfg: AgentConfigDto): Promise<{ ok: boolean; reason?: string }> {
    const dir = await mkdtemp(join(tmpdir(), 'hermes-preflight-'));
    try {
      const home = join(dir, 'home');
      const request: HermesRunRequest = {
        runId: 'preflight',
        instruction: 'Reply with the single word: ok',
        config: { ...cfg, toolsets: [], skills: [], memoryEnabled: false },
        timeoutMs: 45_000,
        runtimeRoot: dir,
      };
      await materializeHermesHome(home, request.config);
      const env = buildHermesEnv(request, home);
      const res = await withLocalGateway(home, dir, env, () => this.spawnWithTimeout(request, env));
      if (res.timedOut) return { ok: false, reason: 'preflight_timeout' };
      if (res.spawnError) return { ok: false, reason: `preflight_spawn_error: ${res.spawnError.message}` };
      if (res.code !== 0) {
        const detail = redactProviderKeys([res.out, res.err].filter(Boolean).join('\n'), env);
        return { ok: false, reason: `preflight_exit_${res.code}: ${detail.slice(0, 1000)}` };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: `preflight_gateway_error: ${error instanceof Error ? error.message : String(error)}` };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private spawnWithTimeout(request: HermesRunRequest, env: NodeJS.ProcessEnv) {
    return new Promise<{
      code: number | null;
      out: string;
      err: string;
      timedOut: boolean;
      spawnError?: Error;
    }>((resolve) => {
      const child = spawn(process.env.HERMES_BIN ?? 'hermes', buildHermesArgs(request), {
        cwd: request.runtimeRoot,
        env,
      });
      let err = '';
      let out = '';
      child.stdout.on('data', (d) => {
        if (out.length < this.maxCapturedError) {
          out += String(d).slice(0, this.maxCapturedError - out.length);
        }
      });
      child.stderr.on('data', (d) => {
        if (err.length < this.maxCapturedError) {
          err += String(d).slice(0, this.maxCapturedError - err.length);
        }
      });
      let timedOut = false;
      let spawnError: Error | undefined;
      let settled = false;
      child.on('error', (e) => { spawnError = e; });
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, request.timeoutMs);
      child.on('close', (code) => {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        resolve({ code, out, err, timedOut, spawnError });
      });
    });
  }
}