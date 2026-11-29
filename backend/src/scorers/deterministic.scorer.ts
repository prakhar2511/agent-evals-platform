import { Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { GradeResult } from '@evals/types';
import type { ScorerInput } from './scorer.registry';

@Injectable()
export class DeterministicScorer {
  async score(input: ScorerInput): Promise<GradeResult & { raw: unknown }> {
    const cfg = input.scoringConfig as {
      type?: string;
      command?: string;
      cwd?: string;
      expectedText?: string;
      caseSensitive?: boolean;
    };
    if (cfg.type === 'text_exact' || cfg.type === 'text_contains') {
      const expected = cfg.expectedText?.trim() ?? '';
      if (!expected) {
        return { pass: false, score: 0, details: { error: 'expected_text_required' }, raw: null };
      }
      const actualText = input.finalText.trim();
      const normalize = (value: string) => cfg.caseSensitive ? value : value.toLowerCase();
      const actual = normalize(actualText);
      const target = normalize(expected);
      const pass = cfg.type === 'text_exact' ? actual === target : actual.includes(target);
      return {
        pass,
        score: pass ? 1 : 0,
        details: { rule: cfg.type, matched: pass, caseSensitive: cfg.caseSensitive === true },
        raw: { actualText, expectedText: expected },
      };
    }
    if (cfg.type !== 'command' || !cfg.command) {
      return { pass: false, score: 0, details: { error: 'unsupported deterministic scorer' }, raw: null };
    }
    // Treat "workdir" / "." as input.workdir (avoid double-append bug).
    let cwd = input.workdir;
    if (cfg.cwd && cfg.cwd !== 'workdir' && cfg.cwd !== '.') {
      cwd = join(input.workdir, cfg.cwd);
    }

    const res = await new Promise<{ code: number; out: string; err: string }>((resolve, reject) => {
      const env: NodeJS.ProcessEnv = {};
      for (const key of ['PATH', 'LANG', 'LC_ALL', 'TMPDIR']) {
        if (process.env[key] != null) env[key] = process.env[key];
      }
      const child = spawn('sh', ['-c', cfg.command!], { cwd, env });
      let out = '', err = '';
      const maxOutputLength = 1_000_000;
      const append = (current: string, chunk: unknown) =>
        current.length >= maxOutputLength
          ? current
          : current + String(chunk).slice(0, maxOutputLength - current.length);
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, 30_000);
      child.stdout.on('data', (d) => (out = append(out, d)));
      child.stderr.on('data', (d) => (err = append(err, d)));
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`Unable to start deterministic scorer: ${error.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          reject(new Error('Deterministic scorer timed out after 30000 ms'));
          return;
        }
        resolve({ code: code ?? -1, out, err });
      });
    });
    const pass = res.code === 0;
    return {
      pass,
      score: pass ? 1 : 0,
      details: { exitCode: res.code, stdout: res.out.slice(0, 2000), stderr: res.err.slice(0, 2000) },
      raw: res,
    };
  }
}