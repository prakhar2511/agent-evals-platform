import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type TextGrader = {
  type: 'text_exact' | 'text_contains';
  expectedText: string;
  caseSensitive?: boolean;
};

const TASK_FIELDS = ['name', 'instruction', 'category', 'difficulty', 'timeoutSeconds', 'scoringType', 'scoringConfig'];

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.task.findMany({ orderBy: { createdAt: 'asc' } });
  }

  create(input: unknown) {
    const body = this.asRecord(input);
    this.assertAllowedFields(body);
    const grader = this.parseGrader(body.scoringType, body.scoringConfig);
    return this.prisma.task.create({
      data: {
        name: this.requiredString(body.name, 'name', 120),
        instruction: this.requiredString(body.instruction, 'instruction', 10000),
        category: this.requiredString(body.category, 'category', 60),
        difficulty: this.requiredString(body.difficulty, 'difficulty', 40),
        timeoutSeconds: this.timeout(body.timeoutSeconds),
        scoringType: 'DETERMINISTIC',
        scoringConfig: grader,
      },
    });
  }

  async update(id: string, input: unknown) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true, scoringType: true, scoringConfig: true },
    });
    if (!task) throw new NotFoundException('task not found');
    const body = this.asRecord(input);
    this.assertAllowedFields(body);
    if (Object.keys(body).length === 0) throw new BadRequestException('at least one task field is required');

    const [runs, experiments] = await Promise.all([
      this.prisma.run.count({ where: { taskId: id } }),
      this.prisma.experiment.count({ where: { taskIds: { has: id } } }),
    ]);
    if (runs > 0 || experiments > 0) {
      throw new BadRequestException('task is immutable once included in an experiment; create a new task instead');
    }

    const data: Prisma.TaskUpdateInput = {};
    if ('name' in body) data.name = this.requiredString(body.name, 'name', 120);
    if ('instruction' in body) data.instruction = this.requiredString(body.instruction, 'instruction', 10000);
    if ('category' in body) data.category = this.requiredString(body.category, 'category', 60);
    if ('difficulty' in body) data.difficulty = this.requiredString(body.difficulty, 'difficulty', 40);
    if ('timeoutSeconds' in body) data.timeoutSeconds = this.timeout(body.timeoutSeconds);
    if ('scoringType' in body || 'scoringConfig' in body) {
      data.scoringType = 'DETERMINISTIC';
      data.scoringConfig = this.parseGrader(
        body.scoringType ?? task.scoringType,
        body.scoringConfig ?? task.scoringConfig,
      );
    }

    return this.prisma.task.update({ where: { id }, data });
  }

  private asRecord(input: unknown): Record<string, unknown> {
    if (input == null || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('task body must be an object');
    }
    return input as Record<string, unknown>;
  }

  private assertAllowedFields(body: Record<string, unknown>) {
    const unknown = Object.keys(body).filter((key) => !TASK_FIELDS.includes(key));
    if (unknown.length) throw new BadRequestException(`unsupported task field: ${unknown.join(', ')}`);
  }

  private requiredString(value: unknown, field: string, maxLength: number): string {
    if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
      throw new BadRequestException(`${field} must be a non-empty string of at most ${maxLength} characters`);
    }
    return value.trim();
  }

  private timeout(value: unknown): number {
    const seconds = value ?? 120;
    if (!Number.isInteger(seconds) || Number(seconds) < 5 || Number(seconds) > 900) {
      throw new BadRequestException('timeoutSeconds must be an integer from 5 to 900');
    }
    return Number(seconds);
  }

  private parseGrader(scoringType: unknown, input: unknown): TextGrader {
    if (scoringType !== 'DETERMINISTIC') {
      throw new BadRequestException('only deterministic text graders can be created through the API');
    }
    const config = this.asRecord(input);
    const unknown = Object.keys(config).filter((key) => !['type', 'expectedText', 'caseSensitive'].includes(key));
    if (unknown.length) throw new BadRequestException(`unsupported grader field: ${unknown.join(', ')}`);
    if (config.type !== 'text_exact' && config.type !== 'text_contains') {
      throw new BadRequestException('only built-in exact-text and contains-text graders are supported');
    }
    const grader: TextGrader = {
      type: config.type,
      expectedText: this.requiredString(config.expectedText, 'expectedText', 2000),
    };
    if (config.caseSensitive !== undefined) {
      if (typeof config.caseSensitive !== 'boolean') throw new BadRequestException('caseSensitive must be a boolean');
      grader.caseSensitive = config.caseSensitive;
    }
    return grader;
  }
}
