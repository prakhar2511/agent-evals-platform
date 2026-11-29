import { PrismaService } from '../src/prisma/prisma.service';

describe('restart recovery', () => {
  it('marks unfinished experiments failed when the single backend starts', async () => {
    const prisma = new PrismaService();
    jest.spyOn(prisma, '$connect').mockResolvedValue();
    const updateMany = jest.spyOn(prisma.experiment, 'updateMany').mockResolvedValue({ count: 1 });
    await prisma.onModuleInit();
    expect(updateMany).toHaveBeenCalledWith({
      where: { status: { in: ['PENDING', 'RUNNING'] } },
      data: { status: 'FAILED', completedAt: expect.any(Date) },
    });
  });
});
