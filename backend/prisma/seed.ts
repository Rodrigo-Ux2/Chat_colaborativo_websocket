import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const lobby = await prisma.room.upsert({
    where: { name: 'lobby' },
    create: { name: 'lobby', isPublic: true },
    update: {},
  });

  const general = await prisma.room.upsert({
    where: { name: 'general' },
    create: { name: 'general', isPublic: false },
    update: {},
  });

  console.log(`Seeded rooms: ${lobby.name} (public), ${general.name} (private)`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
