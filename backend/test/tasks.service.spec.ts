import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TasksService } from '../src/modules/tasks/tasks.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('TasksService grader boundaries', () => {
  it('rejects user-supplied shell graders', () => {
    const prisma = {
      task: { create: jest.fn() },
    } as unknown as PrismaService;
    const service = new TasksService(prisma);

    expect(() => service.create({
      name: 'unsafe',
      instruction: 'run a grader',
      category: 'test',
      difficulty: 'easy',
      scoringType: 'DETERMINISTIC',
      scoringConfig: { type: 'command', command: 'whoami' },
    } as Prisma.TaskCreateInput)).toThrow(BadRequestException);
    expect(prisma.task.create).not.toHaveBeenCalled();
  });

  it('prevents edits after a task has run', async () => {
    const prisma = {
      task: { findUnique: jest.fn().mockResolvedValue({ id: 'task-1' }), update: jest.fn() },
      run: { count: jest.fn().mockResolvedValue(1) },
      experiment: { count: jest.fn().mockResolvedValue(0) },
    } as unknown as PrismaService;
    const service = new TasksService(prisma);

    await expect(service.update('task-1', { name: 'changed' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });

  it('prevents edits after experiment creation even before the first run finishes', async () => {
    const prisma = {
      task: { findUnique: jest.fn().mockResolvedValue({ id: 'task-1' }), update: jest.fn() },
      run: { count: jest.fn().mockResolvedValue(0) },
      experiment: { count: jest.fn().mockResolvedValue(1) },
    } as unknown as PrismaService;
    await expect(new TasksService(prisma).update('task-1', { name: 'changed' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });
});
