import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const prisma = new PrismaClient();
const SAMPLE = process.env.SAMPLE_DATA_ROOT ?? join(process.cwd(), '..', 'sample-data');

async function main() {
  const configs = JSON.parse(await readFile(join(SAMPLE, 'configs.json'), 'utf8'));
  for (const c of configs) {
    const exists = await prisma.agentConfig.findFirst({ where: { name: c.name, version: 1 } });
    if (!exists) await prisma.agentConfig.create({ data: { ...c, version: 1 } });
  }

  const manifest = JSON.parse(await readFile(join(SAMPLE, 'tasks.json'), 'utf8')) as Array<{ dir: string }>;
  for (const { dir } of manifest) {
    const taskDir = join(SAMPLE, 'tasks', dir);
    const task = JSON.parse(await readFile(join(taskDir, 'task.json'), 'utf8'));
    const cfg = task.scoringConfig as { type: string; command?: string; cwd?: string };
    if (cfg.type === 'command' && cfg.command && !cfg.command.includes('/')) {
      cfg.command = `python3 ${taskDir}/verify.py`;
    }
    const exists = await prisma.task.findFirst({ where: { name: task.name } });
    if (!exists) await prisma.task.create({ data: { ...task, taskDir } });
  }
  console.log(`Seeded ${configs.length} configs and ${manifest.length} tasks`);
}

main().finally(() => prisma.$disconnect());