import { BadRequestException } from '@nestjs/common';
import { ConfigsService } from '../src/modules/configs/configs.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('configuration immutability', () => {
  it('prevents edits after experiment creation even before the first run finishes', async () => {
    const prisma = {
      agentConfig: { update: jest.fn() },
      run: { count: jest.fn().mockResolvedValue(0) },
      experiment: { count: jest.fn().mockResolvedValue(1) },
    } as unknown as PrismaService;
    await expect(new ConfigsService(prisma).update('config-1', { model: 'changed' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.agentConfig.update).not.toHaveBeenCalled();
  });
});
