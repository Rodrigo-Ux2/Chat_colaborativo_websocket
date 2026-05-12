# Chat Colaborativo en Tiempo Real — WebSocket - CorpoChat

Chat en tiempo real con WebSocket puro, Express, Prisma + PostgreSQL y Google OAuth 2.0.

## Estructura del repo

```
├── backend/          API REST + servidor WebSocket (Node.js + TypeScript)
└── frontend/         SPA cliente (HTML + CSS + JS, servida con Vite)
    ├── index.html
    ├── style.css
    ├── app.js
    ├── package.json
    ├── vite.config.js
    └── components/
        └── icon.jpg
```

## Requisitos previos

- Node.js 20+
- PostgreSQL instalado y corriendo localmente

---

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

## Scripts backend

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

---

## Frontend — inicio rápido

> El frontend es una SPA (Single Page Application) en HTML + CSS + JS puro, servida con **Vite** en el puerto 5173. No requiere framework ni build — Vite actúa solo como servidor de desarrollo con hot-reload.

### 1. Dependencias

```bash
cd frontend
npm install
```

Esto instala únicamente Vite (la única dependencia de desarrollo).

### 2. Levantar el cliente

```bash
npm run dev            # http://localhost:5173 con hot-reload
```

> **Importante:** el backend debe estar corriendo en `http://localhost:3000` antes de abrir el frontend. Levantar ambos en terminales separadas.

### 3. Abrir en el browser

```
http://localhost:5173
```

Desde ahí podés iniciar sesión como invitado o con Google OAuth.

## Scripts frontend

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor Vite en http://localhost:5173 con hot-reload |
| `npm run build` | Genera la carpeta `dist/` lista para producción |
| `npm run preview` | Previsualiza el build de producción localmente |

## Levantar el proyecto completo (desarrollo)

Abrir **dos terminales** en la raíz del repo:

**Terminal 1 — Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
```

Luego abrir `http://localhost:5173` en el browser.

---

## Flujo de autenticación

| Método | Descripción |
|---|---|
| **Invitado** | Click en "Entrar como invitado" → `POST /auth/guest` → JWT de 4 horas. Solo accede a salas públicas. |
| **Google OAuth** | Click en "Continuar con Google" → redirige a `/auth/google` → Google autentica → backend redirige a `http://localhost:5173/chat?token=<JWT>` → frontend guarda el token y abre el chat. |

Si el flujo de Google falla, el backend redirige a `/login?error=oauth_failed` y el frontend muestra el error en pantalla. Vite maneja ambas rutas automáticamente (no requiere configuración extra).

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
