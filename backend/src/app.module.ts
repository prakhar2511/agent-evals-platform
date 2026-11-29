import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { ConfigsModule } from './modules/configs/configs.module';
import { ExperimentsModule } from './modules/experiments/experiments.module';
import { RunsModule } from './modules/runs/runs.module';
import { AnalysisModule } from './modules/analysis/analysis.module';

@Module({
  imports: [PrismaModule, TasksModule, ConfigsModule, ExperimentsModule, RunsModule, AnalysisModule],
})
export class AppModule {}