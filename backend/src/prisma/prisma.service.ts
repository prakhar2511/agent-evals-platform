import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    const interrupted = await this.experiment.updateMany({
      where: { status: { in: ['PENDING', 'RUNNING'] } },
      data: { status: 'FAILED', completedAt: new Date() },
    });
    if (interrupted.count > 0) {
      this.logger.warn(`Marked ${interrupted.count} interrupted experiment(s) as FAILED`);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}