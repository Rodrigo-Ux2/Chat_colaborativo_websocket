import { prisma } from '../config/prisma';
import type { User } from '@prisma/client';

function randomSuffix(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export const userService = {
  async findOrCreateByGoogle(
    googleId: string,
    email: string,
    displayName: string,
  ): Promise<User> {
    return prisma.user.upsert({
      where: { googleId },
      create: { googleId, email, displayName, isGuest: false },
      update: { email, displayName },
    });
  },

  async createGuest(): Promise<User> {
    return prisma.user.create({
      data: { displayName: `Usuario_${randomSuffix()}`, isGuest: true },
    });
  },

  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  },
};
