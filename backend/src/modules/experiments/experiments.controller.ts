import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Sse } from '@nestjs/common';
import { map, finalize } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';
import { OrchestratorService } from './orchestrator.service';
import { SseService } from './sse.service';

@Controller('experiments')
export class ExperimentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orchestrator: OrchestratorService,
    private readonly sse: SseService,
  ) {}

  @Get()
  list() { return this.prisma.experiment.findMany({ orderBy: { createdAt: 'desc' } }); }

  @Get(':id')
  async get(@Param('id') id: string) {
    const experiment = await this.prisma.experiment.findUnique({ where: { id } });
    if (!experiment) throw new NotFoundException('experiment not found');
    return experiment;
  }

  @Post()
  async create(@Body() body: { name: string; taskIds: string[]; configIds: string[]; repetitionsPerTask?: number }) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const taskIds = body?.taskIds;
    const configIds = body?.configIds;
    const repetitionsPerTask = body?.repetitionsPerTask ?? 5;

    if (!name) throw new BadRequestException('name is required');
    if (!Array.isArray(taskIds) || taskIds.length === 0 || taskIds.some((id) => typeof id !== 'string')) {
      throw new BadRequestException('taskIds must be a non-empty array of task IDs');
    }
    if (!Array.isArray(configIds) || configIds.length < 2 || configIds.some((id) => typeof id !== 'string')) {
      throw new BadRequestException('configIds must contain at least two configuration IDs');
    }
    if (new Set(taskIds).size !== taskIds.length || new Set(configIds).size !== configIds.length) {
      throw new BadRequestException('taskIds and configIds must not contain duplicates');
    }
    if (!Number.isInteger(repetitionsPerTask) || repetitionsPerTask < 1 || repetitionsPerTask > 100) {
      throw new BadRequestException('repetitionsPerTask must be an integer from 1 to 100');
    }
    if (taskIds.length * configIds.length * repetitionsPerTask > 5000) {
      throw new BadRequestException('an experiment may contain at most 5,000 runs');
    }

    const [tasks, configs] = await Promise.all([
      this.prisma.task.findMany({ where: { id: { in: taskIds } }, select: { id: true } }),
      this.prisma.agentConfig.findMany({ where: { id: { in: configIds } }, select: { id: true } }),
    ]);
    if (tasks.length !== taskIds.length) throw new BadRequestException('one or more task IDs do not exist');
    if (configs.length !== configIds.length) throw new BadRequestException('one or more configuration IDs do not exist');

    const exp = await this.prisma.experiment.create({
      data: {
        name,
        taskIds,
        configIds,
        repetitionsPerTask,
        comparisonsFamily: [],
      },
    });
    void this.orchestrator.run(exp.id);
    return exp;
  }

  @Get(':id/comparisons')
  comparisons(@Param('id') id: string) {
    return this.prisma.comparison.findMany({ where: { experimentId: id } });
  }

  @Sse(':id/events')
  events(@Param('id') id: string) {
    return this.sse.channel(id).pipe(
      map((e) => ({ event: e.event, data: e.data })),
      finalize(() => this.sse.release(id)),
    );
  }
}