import { prisma } from '../config/prisma';
import type { Room } from '@prisma/client';

export const roomService = {
  async list(isGuest: boolean): Promise<Room[]> {
    return prisma.room.findMany({
      where: isGuest ? { isPublic: true } : undefined,
      orderBy: { name: 'asc' },
    });
  },

  async findById(id: string): Promise<Room | null> {
    return prisma.room.findUnique({ where: { id } });
  },
};
