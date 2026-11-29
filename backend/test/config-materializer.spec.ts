import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { materializeHermesHome } from '../src/hermes/config-materializer';

jest.mock('node:fs/promises', () => ({
  ...jest.requireActual('node:fs/promises'),
  symlink: jest.fn().mockResolvedValue(undefined),
}));

describe('Hermes configuration materialization', () => {
  it.each([true, false])('writes memory and explicit toolset settings for memory=%s', async (enabled) => {
    const home = await fs.mkdtemp(join(tmpdir(), 'evals-config-test-'));
    try {
      await materializeHermesHome(home, {
        id: 'test', name: 'test', version: 1, provider: 'openrouter', model: 'test',
        toolsets: [], skills: [], memoryEnabled: enabled, terminalBackend: 'local',
      });
      const config = yaml.load(await fs.readFile(join(home, 'config.yaml'), 'utf8'));
      expect(config).toMatchObject({
        memory: { memory_enabled: enabled, user_profile_enabled: enabled },
        platform_toolsets: { cli: [] },
      });
    } finally {
      await fs.rm(home, { recursive: true, force: true });
    }
  });

  it('uses the configured default Hermes home for installed skills', async () => {
    const root = await fs.mkdtemp(join(tmpdir(), 'evals-skill-test-'));
    const previousHome = process.env.HERMES_HOME;
    const previousDefaultHome = process.env.HERMES_DEFAULT_HOME;
    const link = jest.mocked(fs.symlink);
    link.mockClear();
    try {
      process.env.HERMES_HOME = join(root, 'shared');
      delete process.env.HERMES_DEFAULT_HOME;
      await fs.mkdir(join(root, 'shared', 'skills'), { recursive: true });
      await materializeHermesHome(join(root, 'run'), {
        id: 'test', name: 'test', version: 1, provider: 'openrouter', model: 'test',
        toolsets: [], skills: ['example'], memoryEnabled: false, terminalBackend: 'local',
      });
      expect(link).toHaveBeenCalledWith(join(root, 'shared', 'skills'), join(root, 'run', 'skills'));
    } finally {
      if (previousHome === undefined) delete process.env.HERMES_HOME;
      else process.env.HERMES_HOME = previousHome;
      if (previousDefaultHome === undefined) delete process.env.HERMES_DEFAULT_HOME;
      else process.env.HERMES_DEFAULT_HOME = previousDefaultHome;
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
