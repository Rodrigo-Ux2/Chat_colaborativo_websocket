# Chat Colaborativo en Tiempo Real — WebSocket

Chat en tiempo real con WebSocket puro, Express, Prisma + PostgreSQL y Google OAuth 2.0.

## Estructura del repo

```
├── backend/   API REST + servidor WebSocket (Node.js + TypeScript)
└── frontend/  SPA cliente (pendiente)
```

## Requisitos previos

- Node.js 20+
- PostgreSQL instalado y corriendo localmente

## Backend — inicio rápido

### 1. Base de datos

```bash
sudo -u postgres psql -c "CREATE USER chat WITH PASSWORD 'chat';"
sudo -u postgres psql -c "CREATE DATABASE chat OWNER chat;"
```

### 2. Dependencias y configuración

```bash
cd backend
npm install
cp .env.example .env
```

Editar `.env` — como mínimo generar `JWT_SECRET`:

```bash
openssl rand -hex 32   # pegar el resultado en JWT_SECRET
```

### 3. Migraciones y seed

```bash
npm run db:migrate     # crea las tablas
npm run db:seed        # inserta salas: lobby (pública) y general (privada)
```

### 4. Levantar el servidor

```bash
npm run dev            # http://localhost:3000 con hot-reload
```

## Scripts disponibles

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga automática (tsx watch) |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm start` | Ejecuta el build compilado |
| `npm run db:migrate` | Crea/aplica migraciones Prisma |
| `npm run db:seed` | Seed de salas iniciales |
| `npm run db:studio` | Prisma Studio en http://localhost:5555 |
| `npm test` | Ejecuta los tests con Vitest |
| `npm run test:watch` | Tests en modo watch |

## Variables de entorno

Ver `backend/.env.example` para la lista completa. Variables obligatorias:

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | `postgresql://chat:chat@localhost:5432/chat` |
| `JWT_SECRET` | Mínimo 16 chars — generar con `openssl rand -hex 32` |

Google OAuth es opcional. Sin `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, el flujo OAuth simplemente no se registra.

## Probar la API

Con el servidor corriendo, verificar salud:

```bash
curl http://localhost:3000/api/health
```

Para pruebas completas (REST + WebSocket) importar la colección:

```
postman/Chat_Colaborativo.postman_collection.json
```

Orden recomendado: `POST /auth/guest` → `GET /api/rooms` → conectar WebSocket → `room:join` → `message:send`.
