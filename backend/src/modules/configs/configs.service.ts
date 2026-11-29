import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ConfigsService {
  constructor(private readonly prisma: PrismaService) {}
  list() { return this.prisma.agentConfig.findMany({ orderBy: [{ name: 'asc' }, { version: 'desc' }] }); }
  create(data: any) { return this.prisma.agentConfig.create({ data: { ...data, version: 1 } }); }
  async update(id: string, patch: any) {
    const [runs, experiments] = await Promise.all([
      this.prisma.run.count({ where: { configId: id } }),
      this.prisma.experiment.count({ where: { configIds: { has: id } } }),
    ]);
    if (runs > 0 || experiments > 0) {
      throw new BadRequestException('config is immutable once included in an experiment; clone it to create a new version');
    }
    return this.prisma.agentConfig.update({ where: { id }, data: patch });
  }
  async clone(id: string) {
    const src = await this.prisma.agentConfig.findUniqueOrThrow({ where: { id } });
    const { id: _id, createdAt: _c, version, ...rest } = src as any;
    return this.prisma.agentConfig.create({ data: { ...rest, version: version + 1 } });
  }
}