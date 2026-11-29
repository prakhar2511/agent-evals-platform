import { Module } from '@nestjs/common';
import { ExperimentsController } from './experiments.controller';
import { OrchestratorService } from './orchestrator.service';
import { SseService } from './sse.service';
import { PreflightService } from '../../hermes/preflight.service';
import { ScorerRegistry } from '../../scorers/scorer.registry';
import { DeterministicScorer } from '../../scorers/deterministic.scorer';
import { JudgeScorer } from '../../scorers/judge.scorer';
import { AnalysisModule } from '../analysis/analysis.module';

@Module({
  imports: [AnalysisModule],
  controllers: [ExperimentsController],
  providers: [OrchestratorService, SseService, PreflightService, ScorerRegistry, DeterministicScorer, JudgeScorer],
})
export class ExperimentsModule {}