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

  const trabajo = await prisma.room.upsert({
    where: { name: 'trabajo' },
    create: { name: 'trabajo', isPublic: false },
    update: {},
  });

  const soporte = await prisma.room.upsert({
    where: { name: 'soporte tecnico' },
    create: { name: 'soporte tecnico', isPublic: true },
    update: {},
  });

  console.log(
    `Seeded rooms: ${lobby.name} (public), ${general.name} (private), ${trabajo.name} (private), ${soporte.name} (public)`,
  );
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
