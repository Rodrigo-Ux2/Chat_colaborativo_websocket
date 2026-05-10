import http from 'http';
import { createApp } from './app';
import { attachWebSocketServer } from './ws/server';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';

async function main() {
  const app = createApp();
  const httpServer = http.createServer(app);

  attachWebSocketServer(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(env.PORT, resolve);
  });

  logger.info({ port: env.PORT }, `Server listening — http://localhost:${env.PORT}`);
}

main().catch(async (err) => {
  console.error('Fatal startup error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
