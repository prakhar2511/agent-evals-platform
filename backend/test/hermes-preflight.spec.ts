import { ChildProcess, spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { PreflightService } from '../src/hermes/preflight.service';
import * as localGateway from '../src/hermes/local-gateway';

jest.mock('node:child_process', () => ({
  ...jest.requireActual('node:child_process'),
  spawn: jest.fn(),
}));

describe('Hermes preflight', () => {
  const config = {
    id: 'test',
    name: 'free model',
    version: 1,
    model: 'openrouter/free',
    provider: 'openrouter',
    toolsets: ['terminal'],
    skills: [],
    memoryEnabled: false,
    terminalBackend: 'local',
  };

  it('uses the supported one-shot CLI and passes only the selected provider key', async () => {
    const previousEnv = process.env;
    process.env = {
      PATH: previousEnv.PATH,
      PROVIDER_API_KEY: 'test-provider-key',
      DATABASE_URL: 'database-secret',
      HERMES_GATEWAY_MODE: 'disabled',
    };
    const spawnMock = jest.mocked(spawn);
    spawnMock.mockImplementation(() => {
      const child = new ChildProcess();
      Object.defineProperties(child, {
        stdout: { value: new PassThrough() },
        stderr: { value: new PassThrough() },
      });
      process.nextTick(() => child.emit('close', 0));
      return child;
    });

    try {
      const result = await new PreflightService().check(config);

      expect(result).toEqual({ ok: true });
      const [, args, options] = spawnMock.mock.calls[0];
      expect(args).toContain('chat');
      expect(args).toContain('--query');
      expect(args).toContain('--oneshot');
      expect(args).not.toContain('-z');
      expect(options?.env?.OPENROUTER_API_KEY).toBe('test-provider-key');
      expect(options?.env?.DATABASE_URL).toBeUndefined();
      expect(options?.env?.PROVIDER_API_KEY).toBeUndefined();
    } finally {
      process.env = previousEnv;
      spawnMock.mockReset();
    }
  });

  it('reports gateway startup failures instead of starting the query', async () => {
    const gateway = jest.spyOn(localGateway, 'withLocalGateway')
      .mockRejectedValueOnce(new Error('gateway readiness failed'));
    try {
      expect(await new PreflightService().check(config)).toEqual({
        ok: false,
        reason: 'preflight_gateway_error: gateway readiness failed',
      });
      expect(spawn).not.toHaveBeenCalled();
    } finally {
      gateway.mockRestore();
    }
  });

  it('reports provider failures written to stdout without leaking the selected key', async () => {
    const previousEnv = process.env;
    process.env = { ...previousEnv, PROVIDER_API_KEY: 'test-provider-key', HERMES_GATEWAY_MODE: 'disabled' };
    const spawnMock = jest.mocked(spawn);
    spawnMock.mockImplementation(() => {
      const child = new ChildProcess();
      const stdout = new PassThrough();
      Object.defineProperties(child, {
        stdout: { value: stdout },
        stderr: { value: new PassThrough() },
      });
      process.nextTick(() => {
        stdout.write('HTTP 429 for test-provider-key');
        child.emit('close', 1);
      });
      return child;
    });
    try {
      const result = await new PreflightService().check(config);
      expect(result.ok).toBe(false);
      expect(result.reason).toContain('HTTP 429 for [REDACTED]');
      expect(result.reason).not.toContain('test-provider-key');
    } finally {
      process.env = previousEnv;
      spawnMock.mockReset();
    }
  });
});
