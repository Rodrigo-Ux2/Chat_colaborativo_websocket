import { prisma } from '../config/prisma';
import type { Message } from '@prisma/client';

interface CreateInput {
  content: string;
  roomId: string;
  userId: string;
}

interface ListInput {
  roomId: string;
  before?: Date;
  limit?: number;
}

export const messageService = {
  async create(input: CreateInput): Promise<Message> {
    return prisma.message.create({ data: input });
  },

  async listByRoom({ roomId, before, limit = 50 }: ListInput) {
    return prisma.message.findMany({
      where: {
        roomId,
        ...(before ? { createdAt: { lt: before } } : {}),
      },
      include: { user: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });
  },
};
