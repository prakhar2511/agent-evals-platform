import { buildHermesArgs, buildHermesEnv, classifyHermesResult } from '../src/hermes/hermes.adapter';

const config = {
  id: 'config-id',
  name: 'test',
  version: 1,
  model: 'provider/model',
  provider: 'openrouter',
  toolsets: ['terminal'],
  skills: [],
  memoryEnabled: false,
  terminalBackend: 'local',
};

describe('Hermes query invocation', () => {
  it('treats a failed rate-limited provider response as infrastructure failure', () => {
    expect(classifyHermesResult(1, false, undefined, 'HTTP 429: Provider returned error')).toBe('infra_error');
    expect(classifyHermesResult(0, false, undefined, 'The answer is 429')).toBe('ok');
  });

  it('uses the pinned CLI one-shot query interface and preserves query text as one argument', () => {
    const instruction = 'Write "hello" to result.txt; do not run $(anything).';
    const args = buildHermesArgs({
      runId: 'run-id',
      instruction,
      config,
      timeoutMs: 1000,
      runtimeRoot: '/tmp/runtime',
    });

    expect(args).toContain('chat');
    expect(args).toContain('--oneshot');
    expect(args).toContain('--query');
    expect(args[args.indexOf('--query') + 1]).toBe(instruction);
    expect(args).not.toContain('-z');
    expect(args).toContain('--ignore-rules');
  });

  it('passes only runtime essentials and the selected provider key to the agent process', () => {
    const env = buildHermesEnv({
      runId: 'run-id',
      instruction: 'test',
      config,
      timeoutMs: 1000,
      runtimeRoot: '/tmp/runtime',
    }, '/tmp/run-home', {
      PATH: '/usr/bin',
      DATABASE_URL: 'database-secret',
      PROVIDER_API_KEY: 'provider-secret',
      OTHER_PROVIDER_KEY: 'unrelated-secret',
    });

    expect(env).toMatchObject({
      PATH: '/usr/bin',
      HOME: '/tmp/run-home',
      HERMES_HOME: '/tmp/run-home',
      OPENROUTER_API_KEY: 'provider-secret',
    });
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.PROVIDER_API_KEY).toBeUndefined();
    expect(env.OTHER_PROVIDER_KEY).toBeUndefined();
  });
});
