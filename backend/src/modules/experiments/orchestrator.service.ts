import { Injectable, Logger } from '@nestjs/common';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../prisma/prisma.service';
import { SseService } from './sse.service';
import { PreflightService } from '../../hermes/preflight.service';
import { runHermes } from '../../hermes/hermes.adapter';
import { parseStateDb } from '../../hermes/hermes-session.parser';
import { ScorerRegistry } from '../../scorers/scorer.registry';
import { AnalysisService } from '../analysis/analysis.service';
import { totalEstimatedCost } from '../analysis/pricing';
import type { AgentConfigDto, TaskEvidence, Usage } from '@evals/types';

class Semaphore {
  private permits: number;
  private waiters: Array<() => void> = [];
  constructor(n: number) { this.permits = n; }
  async acquire() {
    if (this.permits > 0) { this.permits--; return; }
    await new Promise<void>((r) => this.waiters.push(r));
  }
  release() {
    const w = this.waiters.shift();
    if (w) w(); else this.permits++;
  }
}

const TRACE_CAP_BYTES = 5_000_000;

function positiveIntEnv(name: string, fallback: number): number {
  const value = process.env[name];
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function isMissingPath(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

@Injectable()
export class OrchestratorService {
  private readonly log = new Logger(OrchestratorService.name);
  private readonly global = new Semaphore(positiveIntEnv('MAX_CONCURRENT_RUNS', 4));
  private readonly perProviderLimit = positiveIntEnv('MAX_CONCURRENT_PER_PROVIDER', 2);
  private readonly perProvider = new Map<string, Semaphore>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sse: SseService,
    private readonly preflight: PreflightService,
    private readonly scorers: ScorerRegistry,
    private readonly analysis: AnalysisService,
  ) {}

  private providerSem(provider: string) {
    let s = this.perProvider.get(provider);
    if (!s) {
      s = new Semaphore(this.perProviderLimit);
      this.perProvider.set(provider, s);
    }
    return s;
  }

  async run(experimentId: string): Promise<void> {
    try {
      const exp = await this.prisma.experiment.findUniqueOrThrow({ where: { id: experimentId } });
      const tasks = await this.prisma.task.findMany({ where: { id: { in: exp.taskIds } } });
      const configs = await this.prisma.agentConfig.findMany({ where: { id: { in: exp.configIds } } });
      await this.prisma.experiment.update({ where: { id: experimentId }, data: { status: 'RUNNING' } });

      const preflight = new Map<string, { ok: boolean; reason?: string }>();
      await Promise.all(configs.map(async (c) => {
        const pf = await this.preflight.check(c as unknown as AgentConfigDto);
        preflight.set(c.id, pf);
        if (!pf.ok) this.sse.emit(experimentId, 'preflight_failed', { configId: c.id, reason: pf.reason });
      }));

      const total = configs.length * tasks.length * exp.repetitionsPerTask;
      let done = 0;
      this.sse.emit(experimentId, 'progress', { completed: 0, total });

      const jobs: Promise<void>[] = [];
      for (const cfg of configs) {
        for (const task of tasks) {
          for (let rep = 0; rep < exp.repetitionsPerTask; rep++) {
            jobs.push(this.one(exp, task, cfg, rep, preflight.get(cfg.id)!, () => {
              done++;
              this.sse.emit(experimentId, 'progress', { completed: done, total });
            }));
          }
        }
      }
      await Promise.all(jobs);

      await this.finalize(experimentId, tasks, configs, exp.repetitionsPerTask);
      await this.prisma.experiment.update({ where: { id: experimentId }, data: { status: 'COMPLETED', completedAt: new Date() } });
      this.sse.emit(experimentId, 'completed', {});
    } catch (e) {
      this.log.error(`experiment ${experimentId} failed: ${String(e)}`);
      await this.prisma.experiment.update({
        where: { id: experimentId },
        data: { status: 'FAILED', completedAt: new Date() },
      }).catch(() => { /* experiment row may be gone */ });
      this.sse.emit(experimentId, 'failed', { error: String(e) });
    } finally {
      this.sse.close(experimentId);
    }
  }

  private async one(
    exp: any, task: any, cfg: any, rep: number,
    pf: { ok: boolean; reason?: string }, onDone: () => void,
  ) {
    const runId = `${exp.id}-${task.id}-${cfg.id}-${rep}`;
    const startedAt = new Date();
    const runtimeRoot = process.env.RUNTIME_ROOT ?? '/tmp/evals-runtime';
    const workdir = join(runtimeRoot, runId, 'workdir');
    let providerSemaphore: Semaphore | undefined;
    let hasGlobalPermit = false;
    try {
      await mkdir(workdir, { recursive: true });

      if (task.taskDir) {
        const fixturesDir = join(task.taskDir, 'fixtures');
        let files: string[];
        try {
          files = await readdir(fixturesDir);
        } catch (error) {
          if (isMissingPath(error)) files = [];
          else throw error;
        }
        for (const f of files) {
          await cp(join(fixturesDir, f), join(workdir, f), { recursive: true });
        }
      }

      if (!pf.ok) {
        await this.persist(exp.id, task.id, cfg.id, rep, startedAt, 'ABSTAINED',
          null, null, null, null, pf.reason ?? 'preflight_failed');
        return;
      }

      providerSemaphore = this.providerSem(cfg.provider);
      await providerSemaphore.acquire();
      await this.global.acquire();
      hasGlobalPermit = true;

      const res = await runHermes({
        runId,
        instruction: task.instruction,
        config: cfg as unknown as AgentConfigDto,
        timeoutMs: task.timeoutSeconds * 1000,
        runtimeRoot,
      });

      if (res.classified !== 'ok' || !res.stateDbPath) {
        const status = res.classified === 'agent_error' ? 'FAILED' : 'ABSTAINED';
        await this.persist(exp.id, task.id, cfg.id, rep, startedAt, status,
          null, res.usage, null, res.durationMs,
          res.stderr.slice(0, 1000) || 'no_state_db');
        return;
      }

      const parsed = await parseStateDb(res.stateDbPath);
      const finalText = [...parsed.events].reverse().find((e) => e.kind === 'final');
      const text = finalText && finalText.kind === 'final' ? finalText.text : '';
      const score = await this.scorers.score(task.scoringType, {
        taskId: task.id,
        scoringConfig: task.scoringConfig as Record<string, unknown>,
        workdir,
        finalText: text,
      });

      const traceJson = JSON.stringify(parsed.events);
      const traceToPersist = Buffer.byteLength(traceJson, 'utf8') <= TRACE_CAP_BYTES ? parsed.events : null;
      const traceWasCapped = traceToPersist === null;

      await this.persist(
        exp.id, task.id, cfg.id, rep, startedAt,
        score.pass ? 'PASSED' : 'FAILED',
        score.score, res.usage, traceToPersist, res.durationMs, null,
        { scorer: score.details }, res.traceDegraded || traceWasCapped, res.hermesSessionId,
      );
    } catch (e) {
      this.log.error(`run ${runId} failed: ${String(e)}`);
      await this.persist(exp.id, task.id, cfg.id, rep, startedAt, 'ABSTAINED',
        null, null, null, null, String(e));
    } finally {
      if (hasGlobalPermit) this.global.release();
      providerSemaphore?.release();
      onDone();
    }
  }

  private async persist(
    experimentId: string, taskId: string, configId: string, rep: number,
    startedAt: Date,
    status: any, score: number | null, usage: Usage | null, trace: unknown,
    latencyMs: number | null, errorMessage: string | null,
    scorerOutput: unknown = null, traceDegraded = false, hermesSessionId: string | null = null,
  ) {
    await this.prisma.run.upsert({
      where: { experimentId_taskId_configId_repetitionIndex: { experimentId, taskId, configId, repetitionIndex: rep } },
      create: {
        experimentId, taskId, configId, repetitionIndex: rep, status,
        score, usage: usage as any, tracePayload: trace as any, traceDegraded,
        scorerOutput: scorerOutput as any, errorMessage, latencyMs,
        hermesSessionId, startedAt, finishedAt: new Date(),
      },
      update: {
        status, score, usage: usage as any, tracePayload: trace as any, traceDegraded,
        scorerOutput: scorerOutput as any, errorMessage, latencyMs,
        hermesSessionId, startedAt, finishedAt: new Date(),
      },
    });
  }

  private async finalize(experimentId: string, tasks: any[], configs: any[], K: number) {
    const runs = await this.prisma.run.findMany({
      where: { experimentId },
      select: {
        taskId: true, configId: true, repetitionIndex: true,
        status: true, usage: true, score: true,
      },
    });
    const pairs: Array<[any, any]> = [];
    for (let i = 0; i < configs.length; i++) {
      for (let j = i + 1; j < configs.length; j++) pairs.push([configs[i], configs[j]]);
    }
    const family = pairs.length;

    const results = pairs.map(([a, b]) => {
      const evidence: TaskEvidence[] = tasks.map((t) => {
        const ar = runs.filter((r) => r.taskId === t.id && r.configId === a.id);
        const br = runs.filter((r) => r.taskId === t.id && r.configId === b.id);
        const valid = (rs: typeof runs) => rs.filter((r) => r.status === 'PASSED' || r.status === 'FAILED');
        return {
          taskId: t.id,
          aPasses: valid(ar).filter((r) => r.status === 'PASSED').length, aValid: valid(ar).length,
          bPasses: valid(br).filter((r) => r.status === 'PASSED').length, bValid: valid(br).length,
        };
      });
      return { a, b, result: this.analysis.compare(evidence, K, { comparisonsInFamily: family }) };
    });
    const corrected = this.analysis.applyFamilyCorrection(results.map((r) => r.result));

    for (let i = 0; i < results.length; i++) {
      const { a, b } = results[i];
      const r = corrected[i];
      await this.prisma.comparison.create({
        data: {
          experimentId, configAId: a.id, configBId: b.id,
          metricName: r.metricName, valueA: r.valueA, valueB: r.valueB,
          difference: r.difference, ciLower: r.ciLower, ciUpper: r.ciUpper,
          pValueMid: r.pValueMid, pValueExact: r.pValueExact, pPermutation: r.pPermutation,
          correctedP: r.correctedP, verdict: r.verdict as any, detail: r.detail as any,
        },
      });
    }
    const totalCost = totalEstimatedCost(runs.map((r) => r.usage));
    await this.prisma.experiment.update({ where: { id: experimentId }, data: { totalCostUsd: totalCost } });
  }
}