# Auth API Demo (`@arkrealm/auth-api-demo`)

An open-source, production-structured session-based authentication API by [**ArkRealm**](https://arkrealm.mukteswar.me), built with Node.js 24, TypeScript, Express 5, PostgreSQL 18, Redis 8, Prisma 7, Docker, and Vitest.

* **Live Hosted Demo:** [auth.mukteswar.me](https://auth.mukteswar.me)
* **Storefront & Full Starter Kit:** [arkrealm.mukteswar.me/products/auth-starter](https://arkrealm.mukteswar.me/products/auth-starter)
* **Documentation:** [arkrealm.mukteswar.me/docs](https://arkrealm.mukteswar.me/docs)
* **OpenAPI Specification:** [`openapi.yaml`](./openapi.yaml)
* **AI Crawler Index:** [`llms.txt`](./llms.txt)

> **Looking for the full production starter kit?**
> This public repository demonstrates ArkRealm's architecture, layering, and Docker workflow using Redis-backed HTTP-only sessions and multi-device session management. For Argon2id password hashing, TOTP two-factor authentication, Google OAuth 2.0 (PKCE + One Tap), email verification, password reset flows, Origin CSRF protection, health/readiness probes, and commercial licensing, check out [**ArkRealm Auth Starter**](https://arkrealm.mukteswar.me/products/auth-starter).

## Demo vs. Full Starter Kit

| Capability | `auth-api-demo` (Free / MIT) | [**ArkRealm Auth Starter**](https://arkrealm.mukteswar.me/products/auth-starter) (Full Kit) |
| ----- | ----- | ----- |
| **Stack** | Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 18, Redis 8 | Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 18, Redis 8 (+ Next.js 16 UI) |
| **Auth & Session Strategy** | Stateful Redis sessions + `HttpOnly` `SameSite=Lax` cookie + multi-device session revocation | Stateful Redis sessions + `Origin` CSRF validation + multi-device session management |
| **Password Hashing** | `bcrypt` | `Argon2id` (OWASP-recommended parameters) |
| **Two-Factor Auth (2FA)** | — | TOTP 2FA (AES-256-GCM encrypted secrets, step replay lock, 8 single-use backup codes) |
| **OAuth 2.0** | — | Google OAuth 2.0 (Browser Authorization Code + PKCE & One Tap ID token verification) |
| **Account Lifecycle** | Register, Login, `/me`, Logout, Multi-Device Sessions, Logout All | Register, Login, `/me`, Logout, Multi-Device Sessions, Email Verification, Password Reset |
| **Rate Limiting** | Login rate limiter | Granular route-level rate limiting across auth & recovery endpoints |
| **Operations & Docker** | Single-stage Dockerfile + Compose | Hardened multi-stage Dockerfile (`non-root`, `cap_drop: ALL`), `/health` & `/ready` probes |
| **License** | MIT | Commercial Solo (1 dev) & Team/Agency (up to 10 devs) |

## Features

* User registration and login
* Session-based authentication backed by Redis with TTL expiration
* HTTP-only, `SameSite=Lax` authentication cookies (`Secure` in production)
* Multi-device session listing, individual device revocation, and global logout (`logout-all`)
* Password hashing with `bcrypt`
* Request validation with Zod v4
* Protected route middleware (`requireAuth`)
* CORS configured for frontend integration (`CLIENT_URL` with credentials)
* Helmet HTTP security headers & login rate limiting
* Centralized Express 5 error handling
* PostgreSQL persistence with Prisma 7 (`@prisma/adapter-pg`)
* Automatic migrations on container boot via Docker Compose
* Interactive Swagger/OpenAPI documentation (`/docs`)
* Self-contained Vitest + Supertest integration tests

## Tech Stack

| Technology | Purpose |
| ----- | ----- |
| Node.js 24 | JavaScript runtime |
| TypeScript | Strict static typing |
| Express 5 | HTTP API framework |
| Prisma 7 | Database ORM & migrations |
| PostgreSQL 18 | Primary relational database |
| Redis 8 | Session & active device storage with TTL |
| Zod 4 | Request schema validation |
| bcrypt | Password hashing |
| Helmet | HTTP security headers |
| express-rate-limit | Login brute-force protection |
| Swagger / OpenAPI 3 | Interactive API documentation |
| Vitest & Supertest | HTTP integration testing |
| Docker & Compose | Containerized runtime & local orchestration |

## Architecture

```text
                         ┌─────────────────┐
                         │     Client      │
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │   Express API   │
                         │   Node.js/TS    │
                         └────────┬────────┘
                                  │
                  ┌───────────────┼───────────────┐
                  │               │               │
                  ▼               ▼               ▼
           ┌────────────┐  ┌────────────┐  ┌────────────┐
           │ PostgreSQL │  │   Redis    │  │ Middleware │
           │   Users    │  │  Sessions  │  │ Validation │
           └────────────┘  └────────────┘  │  Security  │
                                           └────────────┘
```

PostgreSQL stores persistent user records, while Redis manages short-lived session state and active per-user session indexes.

## Authentication Flow

### Registration

```text
Client
  │
  │ email + password
  ▼
Zod validation
  │
  ▼
bcrypt password hashing
  │
  ▼
PostgreSQL
  │
  ▼
User created
```

### Login

```text
Client
  │
  │ email + password
  ▼
Zod validation
  │
  ▼
Find user in PostgreSQL
  │
  ▼
bcrypt.compare()
  │
  ▼
Generate session ID (32 random bytes)
  │
  ├──────────────► Redis
  │                session:<id> → session metadata + user ID (7-day TTL)
  │                user_sessions:<userId> → active session IDs
  │
  ▼
HTTP-only cookie
```

### Authenticated Request

```text
Client
  │
  │ HTTP-only session cookie
  ▼
Express API
  │
  ▼
Read session ID
  │
  ▼
Look up session in Redis
  │
  ▼
Retrieve user from PostgreSQL
  │
  ▼
Authenticated request
```

### Logout & Session Revocation

```text
Client
  │
  ├── POST /auth/logout         ──► Delete current session from Redis & clear cookie
  ├── DELETE /auth/sessions/:id ──► Revoke a specific device session in Redis
  └── POST /auth/logout-all     ──► Delete all active user sessions in Redis & clear cookie
```

## API Endpoints

| Method | Endpoint | Description | Authentication |
| ----- | ----- | ----- | ----- |
| `POST` | `/auth/register` | Create a new account | No |
| `POST` | `/auth/login` | Authenticate a user and issue session cookie | No |
| `GET` | `/auth/me` | Get the current authenticated user | Yes |
| `POST` | `/auth/logout` | End the current session and clear cookie | No (cookie-based) |
| `GET` | `/auth/sessions` | List all active sessions for the current user | Yes |
| `DELETE` | `/auth/sessions/:id` | Revoke a specific active session by ID | Yes |
| `POST` | `/auth/logout-all` | Invalidate all active sessions for the user | Yes |
| `GET` | `/docs` | Interactive Swagger/OpenAPI documentation | No |

## Security Controls

* **Password Hashing:** Passwords are hashed with `bcrypt` before persistence; plaintext passwords are never stored or returned in API responses.
* **HTTP-Only Cookies:** Session IDs are issued via `httpOnly` cookies so client-side JavaScript cannot access them.
* **SameSite & Secure Flags:** Uses `SameSite=Lax` to mitigate CSRF risks and enables `Secure` automatically when `NODE_ENV=production`.
* **CORS with Credentials:** Restricts cross-origin credentialed requests to `CLIENT_URL` (default `http://localhost:3000`; set `CLIENT_URL=http://localhost:3001` when running with `auth-ui-demo`).
* **Helmet Headers:** Sets standard HTTP security headers across all responses.
* **Rate Limiting:** Restricts repeated login attempts (`10` requests per 15-minute window).
* **Input Validation:** Validates request payloads with Zod before controller/service execution.
* **Session Expiration & Revocation:** Redis keys expire automatically via TTL, and individual or global logout invalidates sessions immediately.
* **Centralized Error Handling:** Catches errors in a single Express middleware without leaking stack traces.

## Running the Project

### Prerequisites

* Docker & Docker Compose
* Node.js 24+ and `pnpm` (optional, for running commands outside Docker)

### 1. Clone the repository

```bash
git clone https://github.com/arkrealm/auth-api-demo.git
cd auth-api-demo
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

*(If pairing with `auth-ui-demo` on port `3001`, set `CLIENT_URL=http://localhost:3001` in `.env`.)*

### 3. Start the application

```bash
docker compose up -d --build
```

The API container automatically runs `pnpm exec prisma migrate deploy --config prisma7.config.ts` on startup before accepting requests.

Check running containers:

```bash
docker compose ps
```

### 4. Explore the API

* **Base URL:** `http://localhost:3000`
* **Swagger UI:** `http://localhost:3000/docs`

Quick terminal verification (saves and sends the HTTP-only session cookie):

```bash
# 1. Register
curl -s -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@arkrealm.dev","password":"password123"}'

# 2. Login and save HTTP-only cookie
curl -s -c cookies.txt -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@arkrealm.dev","password":"password123"}'

# 3. Fetch authenticated profile
curl -s -b cookies.txt http://localhost:3000/auth/me

# 4. List active sessions
curl -s -b cookies.txt http://localhost:3000/auth/sessions
```

### 5. Stop the application

```bash
docker compose down
```

## Testing

The test suite uses Vitest and Supertest against PostgreSQL and Redis.

1. Ensure PostgreSQL and Redis are running (e.g., `docker compose up -d postgres redis`) and the test database exists (`auth_test_db` configured in `.env.test`).
2. Apply migrations to the test database and run the suite:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/auth_test_db pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm test
```

## Project Structure

```text
.
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── src/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── types/
│   ├── validators/
│   ├── app.ts
│   ├── db.ts
│   ├── redis.ts
│   ├── server.ts
│   └── swagger.ts
├── tests/
│   ├── auth.test.ts
│   └── setup.ts
├── compose.yaml
├── Dockerfile
├── LICENSE
├── package.json
├── pnpm-lock.yaml
├── prisma7.config.ts
├── tsconfig.json
└── vitest.config.ts
```

## Upgrade to the Full Production Starter Kit

Need Argon2id password hashing, TOTP two-factor authentication, Google OAuth 2.0 (PKCE + One Tap), email verification, password reset flows, and commercial rights for client or SaaS projects?

👉 [**Get ArkRealm Auth Starter**](https://arkrealm.mukteswar.me/products/auth-starter) · [**Read the Docs**](https://arkrealm.mukteswar.me/docs)

## License

Released under the [MIT License](./LICENSE) by [**ArkRealm**](https://arkrealm.mukteswar.me).
