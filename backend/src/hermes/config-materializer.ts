import { mkdir, writeFile, symlink, access } from 'node:fs/promises';
import { join } from 'node:path';
import yaml from 'js-yaml';
import type { AgentConfigDto } from '@evals/types';

export async function materializeHermesHome(runHome: string, cfg: AgentConfigDto): Promise<void> {
  await mkdir(runHome, { recursive: true });
  await mkdir(join(runHome, 'memories'), { recursive: true });
  await mkdir(join(runHome, 'sessions'), { recursive: true });

  const config = {
    model: { default: cfg.model, provider: cfg.provider },
    agent: { max_turns: 40 },
    memory: { memory_enabled: cfg.memoryEnabled, user_profile_enabled: cfg.memoryEnabled },
    platform_toolsets: { cli: cfg.toolsets },
  };
  await writeFile(join(runHome, 'config.yaml'), yaml.dump(config), 'utf8');

  const defaultHome = process.env.HERMES_DEFAULT_HOME ?? process.env.HERMES_HOME ?? join(process.env.HOME ?? '/root', '.hermes');
  const sharedSkills = join(defaultHome, 'skills');
  const runSkills = join(runHome, 'skills');
  try {
    await access(sharedSkills);
    await symlink(sharedSkills, runSkills).catch(() => void 0);
  } catch {
    /* no shared skills */
  }
}