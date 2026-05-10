# Chat Colaborativo en Tiempo Real — WebSocket

Chat en tiempo real con WebSocket puro, Express, Prisma + PostgreSQL y Google OAuth 2.0.

## Estructura del repo

```
├── backend/   API REST + servidor WebSocket (Node.js + TypeScript)
└── frontend/  SPA cliente (pendiente)
```

## Backend — inicio rápido

```bash
cd backend
cp .env.example .env         # completa GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, JWT_SECRET
docker compose up -d         # levanta PostgreSQL 16
npm install
npm run db:migrate           # aplica migraciones Prisma
npm run db:seed              # crea salas: lobby (pública) y general (privada)
npm run dev                  # servidor en http://localhost:3000
```

## Scripts disponibles

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga automática (tsx watch) |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm run db:migrate` | Crea/aplica migraciones |
| `npm run db:seed` | Seed de salas iniciales |
| `npm run db:studio` | Prisma Studio |
| `npm test` | Ejecuta los tests con Vitest |
