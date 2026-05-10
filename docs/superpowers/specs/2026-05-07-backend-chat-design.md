# Backend — Chat Colaborativo en Tiempo Real (WebSocket)

**Fecha:** 2026-05-07
**Estado:** Diseño aprobado, sin implementar

## 1. Objetivo

Diseñar el backend de un sistema de chat colaborativo en tiempo real que permita a empleados de una empresa comunicarse mediante una SPA. La comunicación instantánea se realiza por **WebSocket puro**, orquestada por una **API REST interna**, con persistencia en una base de datos relacional. La identidad se delega a un proveedor IAM externo (Google OAuth 2.0) con un modo invitado adicional.

## 2. Requisitos del enunciado y cómo se cubren

| Requisito | Cobertura |
|---|---|
| Servidor WebSocket que maneje múltiples conexiones simultáneas | `ws` (RFC 6455) montado sobre el `http.Server` de Express |
| Cliente envía y recibe mensajes en tiempo real | Protocolo WS JSON con tipos `message:send` / `message:new` |
| Historial visible de mensajes intercambiados | `GET /api/rooms/:id/messages` paginado por `createdAt` |
| Asignar nombre de usuario temporal si no se proporciona | Modo invitado: `POST /auth/guest` crea `User { isGuest: true, displayName: "Usuario_NNNN" }` |
| Notificar join/leave a todos los clientes | Eventos efímeros `user:joined` / `user:left` broadcasteados a la sala |
| Uso exclusivo de WebSocket para mensajería en vivo | `ws` puro, sin fallback a polling. Socket.IO descartado por incumplir esta restricción |
| Servicio de Identidad corporativo (Google, etc.) | Google OAuth 2.0 vía Passport + JWT propio para sesiones |
| Código organizado, comentado, en repositorio | Estructura modular por dominio, TypeScript, README, repo Git ya inicializado |

## 3. Stack tecnológico

| Capa | Elección | Motivo |
|---|---|---|
| Runtime | Node.js 20 LTS + TypeScript | Tipos estáticos + Zod hacen el protocolo WS resistente a errores |
| HTTP | Express 4 | Framework conocido, mínima fricción |
| WebSocket | `ws` | WebSocket puro, cumple literal el enunciado |
| ORM | Prisma | Migraciones, tipos generados, DX excelente con Postgres |
| DB | PostgreSQL 16 | Datos relacionales (usuarios ↔ salas ↔ mensajes); preferencia del equipo |
| Auth | Passport + `passport-google-oauth20` + `jsonwebtoken` | Estándar OAuth + JWT firmado por la API |
| Validación | Zod | Esquemas reutilizados para env, payloads REST y payloads WS |
| Logging | `pino` | Logs estructurados JSON, performante |
| Testing | `vitest` + `supertest` + cliente `ws` real | Cobertura unit, REST y WS end-to-end |
| Dev runner | `tsx watch` | Sin paso de build durante desarrollo |
| Orquestación local | Docker Compose | Levanta Postgres con `docker compose up -d` |

## 4. Arquitectura de alto nivel

```
┌─────────────────┐                    ┌─────────────────────────────────┐
│   Cliente SPA   │                    │     Backend Node.js             │
│   (browser)     │                    │                                 │
│                 │   HTTP / REST      │  ┌───────────────────────────┐  │
│  ┌───────────┐  │ ◄────────────────► │  │  Express App              │  │
│  │  Login UI │  │                    │  │  ├─ /auth/google (OAuth)  │  │
│  │  Chat UI  │  │                    │  │  ├─ /auth/guest           │  │
│  └───────────┘  │                    │  │  ├─ /api/rooms            │  │
│        │        │                    │  │  └─ /api/rooms/:id/msgs   │  │
│        │        │                    │  └───────────────────────────┘  │
│        │        │  WebSocket (wss)   │  ┌───────────────────────────┐  │
│        └────────┼───────────────────►│  │  WebSocket Hub (`ws`)     │  │
│                 │                    │  │  ├─ Auth en handshake     │  │
│                 │                    │  │  ├─ Registro de salas     │  │
│                 │                    │  │  └─ Broadcast por sala    │  │
│                 │                    │  └─────────────┬─────────────┘  │
│                 │                    │                │                │
│                 │                    │  ┌─────────────▼─────────────┐  │
│                 │                    │  │     Servicios (lógica)    │  │
│                 │                    │  │  Users · Rooms · Messages │  │
│                 │                    │  └─────────────┬─────────────┘  │
│                 │                    │                │                │
│                 │                    │  ┌─────────────▼─────────────┐  │
│                 │                    │  │  Prisma ORM → Postgres    │  │
│                 │                    │  └───────────────────────────┘  │
└─────────────────┘                    └─────────────────────────────────┘
```

### Componentes

1. **Express App** — sirve REST para auth, salas e historial. Punto único de bootstrap (`createServer(app)`).
2. **WebSocket Hub** — montado sobre el mismo `http.Server` de Express (reutiliza puerto). Maneja `upgrade`, valida JWT en el handshake, registra la conexión en una sala y broadcastea.
3. **Services layer** — `UserService`, `RoomService`, `MessageService`. Únicos que tocan la DB. Reutilizables tanto desde controladores REST como desde handlers WS.
4. **Prisma Client** — singleton, único punto de acceso a Postgres.
5. **Auth module** — Passport para OAuth de Google, emisión de JWT propio, middleware para REST y validador para handshake WS.

**Decisión clave:** Express y `ws` corren en el mismo `http.Server`. El servidor WS se monta con `noServer: true` y se engancha al evento `upgrade` solo para upgrades hacia `/ws`. Esto simplifica deploy, CORS y manejo de puertos.

## 5. Modelo de datos

```prisma
model User {
  id          String    @id @default(cuid())
  googleId    String?   @unique          // null para invitados
  email       String?   @unique          // null para invitados
  displayName String                      // "Juan Pérez" o "Usuario_8421"
  isGuest     Boolean   @default(false)
  createdAt   DateTime  @default(now())
  messages    Message[]
}

model Room {
  id        String    @id @default(cuid())
  name      String    @unique             // ej. "general", "dev-team", "lobby"
  isPublic  Boolean   @default(false)     // true → invitados pueden entrar
  createdAt DateTime  @default(now())
  messages  Message[]

  @@index([isPublic])
}

model Message {
  id        String   @id @default(cuid())
  content   String   @db.VarChar(2000)
  roomId    String
  userId    String
  createdAt DateTime @default(now())

  room Room @relation(fields: [roomId], references: [id], onDelete: Cascade)
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([roomId, createdAt])
}
```

### Decisiones de modelado

1. **Sin tabla `Membership`.** Las salas son abiertas dentro del nivel de acceso del usuario: cualquier autenticado puede entrar a cualquier sala; los invitados solo a salas con `isPublic = true`.
2. **Mensajes de sistema (join/leave) NO se persisten.** Se broadcastean en vivo y no contaminan el historial. El enunciado pide *"historial de mensajes intercambiados entre los usuarios"*; los eventos de presencia son ruido en ese contexto.
3. **`displayName` para invitados** se autogenera como `Usuario_<random4dígitos>` al crear el `User` con `isGuest = true`.
4. **Seed inicial:** sala `lobby` (`isPublic = true`, accesible para invitados) y sala `general` (`isPublic = false`, solo autenticados).
5. **Índice compuesto `(roomId, createdAt)`** soporta paginación eficiente del historial por sala.

## 6. Protocolo WebSocket

Todo mensaje sobre el WS es **JSON** con un campo discriminador `type`. El servidor valida cada payload con **Zod** antes de procesar.

### Cliente → Servidor

```jsonc
{ "type": "message:send", "content": "hola a todos" }

{ "type": "room:join",  "roomId": "ckl..." }
{ "type": "room:leave", "roomId": "ckl..." }

{ "type": "ping" }
```

### Servidor → Cliente

```jsonc
{
  "type": "connected",
  "user":  { "id": "...", "displayName": "Usuario_8421", "isGuest": true },
  "rooms": [{ "id": "...", "name": "lobby", "isPublic": true }]
}

{
  "type": "message:new",
  "message": {
    "id": "...", "roomId": "...", "content": "hola",
    "user": { "id": "...", "displayName": "Ana" },
    "createdAt": "2026-05-07T23:45:01Z"
  }
}

{ "type": "user:joined", "roomId": "...", "user": { "id": "...", "displayName": "Ana" } }
{ "type": "user:left",   "roomId": "...", "user": { "id": "...", "displayName": "Ana" } }

{ "type": "error", "code": "ROOM_FORBIDDEN",   "message": "..." }
{ "type": "error", "code": "INVALID_PAYLOAD",  "message": "..." }
{ "type": "error", "code": "RATE_LIMITED",     "message": "..." }

{ "type": "pong" }
```

### Reglas del servidor

1. **Una conexión, una sala activa a la vez.** `room:join` cambia la sala. Refleja el modelo "estoy mirando un canal" típico de chat. Expandible a multi-sala en el futuro sin romper el protocolo.
2. **Rate limit suave**: máximo 5 mensajes/segundo por conexión (sliding window in-memory). Excedido → `error / RATE_LIMITED`.
3. **Heartbeat** vía `ping/pong` nativo del protocolo WS (cada 30 s). Sin pong en 60 s → `terminate()`.
4. **Tamaño máximo**: `maxPayload: 4096` en `WebSocketServer`. Mensajes con `content` > 2000 chars → `INVALID_PAYLOAD`.
5. **El servidor nunca confía en el cliente** para `userId` ni `displayName`: ambos provienen del JWT validado en el handshake y se inyectan al persistir.
6. **Errores nunca cierran la conexión sin avisar.** Solo se cierra ante: JWT inválido (en handshake), heartbeat perdido, o petición explícita del cliente.

### Flujo de un mensaje

```
Cliente                Servidor                Postgres        Otros clientes (misma sala)
  │  message:send         │                       │                       │
  ├──────────────────────►│                       │                       │
  │                       │ Zod.parse + rate-limit│                       │
  │                       │ INSERT message        │                       │
  │                       ├──────────────────────►│                       │
  │                       │◄──────────────────────┤                       │
  │                       │ broadcast a la sala   │                       │
  │   message:new         │                       │   message:new         │
  │◄──────────────────────┼───────────────────────┼──────────────────────►│
```

## 7. Autenticación y autorización

### 7.1 Caso A — Usuario autenticado con Google

```
Cliente                              Backend (Express)               Google
   │  GET /auth/google                    │                             │
   ├─────────────────────────────────────►│                             │
   │                                      │ redirect 302                │
   │  redirect a accounts.google.com      │────────────────────────────►│
   │                                      │                             │
   │  ←── usuario aprueba ────────────────┼─────────────────────────────│
   │                                      │                             │
   │  GET /auth/google/callback?code=...  │                             │
   ├─────────────────────────────────────►│                             │
   │                                      │ intercambia code por token  │
   │                                      │────────────────────────────►│
   │                                      │◄────────── perfil ──────────│
   │                                      │ Upsert User (googleId)      │
   │                                      │ firma JWT propio            │
   │  302 → /chat?token=<JWT>             │ (15 min, HS256)             │
   │◄─────────────────────────────────────┤                             │
   │                                      │                             │
   │  guarda JWT en localStorage          │                             │
   │  abre WS: ws://host/ws?token=<JWT>   │                             │
   ├─────────────────────────────────────►│                             │
   │                                      │ verifica JWT en `upgrade`   │
   │                                      │ acepta o destroy()          │
```

### 7.2 Caso B — Invitado (sin login)

```
Cliente                              Backend
   │  POST /auth/guest                    │
   ├─────────────────────────────────────►│
   │                                      │ crea User { isGuest: true,
   │                                      │   displayName: "Usuario_8421" }
   │  { token, user }                     │ firma JWT con guest=true
   │◄─────────────────────────────────────┤
   │                                      │
   │  abre WS: /ws?token=<JWT>            │
   ├─────────────────────────────────────►│
   │                                      │ valida JWT
   │                                      │ marca conn como guest
```

### 7.3 Detalles

1. **JWT payload mínimo:**
   ```json
   { "sub": "<userId>", "name": "Ana", "guest": false, "iat": ..., "exp": ... }
   ```
   Firmado con `JWT_SECRET` (HS256). Expira en 15 min para usuarios autenticados; 4 h para invitados.

2. **Validación en el handshake WS:**
   - `WebSocketServer` se monta con `noServer: true`.
   - Express expone `httpServer.on('upgrade', handler)`.
   - El handler extrae `token` de la query string y lo verifica con `jsonwebtoken.verify`. Si falla → `socket.destroy()` con 401 *antes* del upgrade.
   - Si pasa → `wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, user))`.

3. **¿Por qué query string y no header?** La API `WebSocket` del browser **no permite setear headers personalizados**. Las opciones reales:
   - `?token=...` en la URL — simple, pero el token aparece en logs (aceptable para entrega académica y dev local).
   - `Sec-WebSocket-Protocol` como subprotocol — más limpio, pero más complejo.
   - Cookie HttpOnly + same-origin — requiere CORS estricto.

   Para esta entrega: **query string**.

4. **Autorización por sala:**
   - REST: middleware verifica JWT y luego el handler consulta la sala.
   - WS: en `room:join`, el handler verifica `if (room.isPublic === false && user.isGuest) → error ROOM_FORBIDDEN`.

5. **Logout:** el cliente borra el JWT de `localStorage` y cierra el WS. Sin invalidación server-side (sin refresh tokens) en esta entrega.

## 8. API REST

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET`  | `/auth/google` | — | Inicia OAuth con Google |
| `GET`  | `/auth/google/callback` | — | Callback de Google; emite JWT y redirige al frontend |
| `POST` | `/auth/guest` | — | Crea invitado y devuelve `{ token, user }` |
| `GET`  | `/api/me` | JWT | Devuelve el `User` actual |
| `GET`  | `/api/rooms` | JWT | Lista las salas accesibles para el usuario (filtra `isPublic` para invitados) |
| `GET`  | `/api/rooms/:id/messages` | JWT | Historial paginado: query `?before=<ISO>&limit=50` (máx 100) |

Errores REST devuelven JSON `{ error: { code, message } }` con códigos HTTP estándar (`401`, `403`, `404`, `400`, `429`, `500`).

## 9. Estructura del proyecto

```
backend/
├── src/
│   ├── config/
│   │   ├── env.ts                # carga y valida .env con Zod
│   │   └── prisma.ts             # singleton de PrismaClient
│   ├── auth/
│   │   ├── google.strategy.ts    # Passport Google OAuth
│   │   ├── jwt.ts                # sign/verify helpers
│   │   ├── auth.routes.ts        # /auth/google, /auth/google/callback, /auth/guest
│   │   └── auth.middleware.ts    # requireUser para REST
│   ├── users/
│   │   └── user.service.ts       # findOrCreateGoogleUser, createGuest
│   ├── rooms/
│   │   ├── room.service.ts       # listRooms, getRoomById, canAccess
│   │   └── room.routes.ts        # GET /api/rooms
│   ├── messages/
│   │   ├── message.service.ts    # createMessage, listByRoom (paginado)
│   │   └── message.routes.ts     # GET /api/rooms/:id/messages
│   ├── ws/
│   │   ├── server.ts             # crea WebSocketServer, monta upgrade handler
│   │   ├── hub.ts                # registry roomId → Set<Connection>; broadcast()
│   │   ├── connection.ts         # estado por conexión (user, currentRoomId)
│   │   ├── protocol.ts           # schemas Zod de mensajes in/out + tipos TS
│   │   └── handlers/
│   │       ├── message-send.ts
│   │       ├── room-join.ts
│   │       └── room-leave.ts
│   ├── app.ts                    # arma Express (middlewares, rutas)
│   └── server.ts                 # bootstrap: app + httpServer + ws + listen
├── prisma/
│   ├── schema.prisma
│   └── seed.ts                   # crea salas "lobby" (pública) y "general"
├── tests/
│   ├── auth.test.ts              # OAuth callback (mock), guest creation
│   ├── ws-protocol.test.ts       # handlers + broadcast (con WS de prueba)
│   └── messages.test.ts          # historial paginado
├── docker-compose.yml            # solo Postgres
├── .env.example
├── package.json
└── tsconfig.json
```

## 10. Configuración

### `.env.example`

```
DATABASE_URL=postgresql://chat:chat@localhost:5432/chat
PORT=3000
JWT_SECRET=change-me
JWT_EXPIRES_IN=15m
GUEST_JWT_EXPIRES_IN=4h
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
LOG_LEVEL=info
```

### Comandos

```bash
docker compose up -d           # postgres
npm install
npm run db:migrate             # prisma migrate dev
npm run db:seed                # crea lobby + general
npm run dev                    # tsx watch src/server.ts
npm test
```

## 11. Estrategia de testing

1. **Unit** — `user.service`, `message.service`, `room.service`. DB de test efímera vía `beforeEach` con transacción + rollback (o esquema separado).
2. **Integration REST** — `supertest` contra `app`: middleware de auth, paginación del historial, autorización por sala.
3. **WebSocket end-to-end** — abrir un cliente `ws` real contra el server en un puerto random; validar:
   - handshake exitoso con JWT válido y rechazo con JWT inválido.
   - broadcast entre dos clientes en la misma sala.
   - rechazo de invitado a sala privada (`ROOM_FORBIDDEN`).
   - `user:joined` / `user:left` recibidos por el resto.
   - rate limit dispara `RATE_LIMITED`.
   - heartbeat termina conexiones zombi.

## 12. Decisiones explícitamente fuera de alcance (YAGNI)

- Edición y borrado de mensajes.
- Mensajes directos 1-a-1.
- Indicador de "escribiendo…".
- Lectura/recibos de mensajes.
- Refresh tokens / blacklist de JWT.
- Adjuntos / archivos.
- Notificaciones push.
- Múltiples salas suscriptas simultáneamente por una misma conexión.
- Escalado horizontal (Redis pub/sub entre instancias). El hub de salas es in-memory.

Estas funciones se pueden agregar más adelante sin romper el protocolo ni el modelo de datos.
