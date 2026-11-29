import { Controller, Get, Param } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('runs')
export class RunsController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('experiment/:experimentId')
  forExperiment(@Param('experimentId') experimentId: string) {
    return this.prisma.run.findMany({
      where: { experimentId },
      include: { task: true, config: true },
      orderBy: [{ taskId: 'asc' }, { configId: 'asc' }, { repetitionIndex: 'asc' }],
    });
  }
  @Get(':id') get(@Param('id') id: string) {
    return this.prisma.run.findUnique({ where: { id }, include: { task: true, config: true } });
  }
}