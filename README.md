# Auth API Demo (`@arkrealm/auth-api-demo`)

An open-source, production-structured session-based authentication API by **ArkRealm**, built with Node.js 24, TypeScript, Express 5, PostgreSQL 18, Redis 8, Prisma 7, Docker, and Vitest.

> **Looking for the full production starter kit?**
> This public repository demonstrates ArkRealm's code quality, layering, and Docker workflow using Redis-backed HTTP-only sessions. For JWT access + refresh token rotation with reuse detection, Argon2id hashing, email verification, password reset, distributed Redis rate limiting, health/readiness probes, and commercial licensing, check out **[ArkRealm Auth API (Full Starter Kit)](https://arkrealm.gumroad.com/l/auth-api)**.

## Demo vs. Full Starter Kit

| Capability | `auth-api-demo` (Free / MIT) | [`arkrealm/auth-api`](https://arkrealm.gumroad.com/l/auth-api) (Full Kit) |
| --- | --- | --- |
| **Stack** | Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 18, Redis 8 | Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 18, Redis 8 |
| **Auth Strategy** | Stateful Redis session ID + HTTP-only cookie | Stateless JWT access tokens + rotating refresh tokens with reuse detection |
| **Password Hashing** | `bcrypt` | `Argon2id` (OWASP-recommended parameters) |
| **Account Lifecycle** | Register, Login, `/me`, Logout | Register, Login, Refresh, Logout, Logout-All Devices, Email Verification, Password Reset |
| **Rate Limiting** | In-memory login rate limiter | Redis-backed distributed rate limiting across routes |
| **Operations & Docker** | Single-stage Dockerfile + Compose | Multi-stage production Dockerfile, `/health` & `/ready` probes, structured logging |
| **Automated Tests** | 8 HTTP integration tests (Vitest + Supertest) | 28+ full lifecycle & security integration tests |
| **License** | MIT | Commercial Solo (1 dev) & Team/Agency (up to 10 devs) |

## Features

- User registration and login
- Session-based authentication backed by Redis with TTL expiration
- HTTP-only, `SameSite=Lax` authentication cookies (`Secure` in production)
- Password hashing with `bcrypt`
- Request validation with Zod v4
- Protected route middleware (`requireAuth`)
- Logout with immediate Redis session invalidation
- Helmet HTTP security headers & login rate limiting
- Centralized Express 5 error handling
- PostgreSQL persistence with Prisma 7 (`@prisma/adapter-pg`)
- Automatic migrations on container boot via Docker Compose
- Interactive Swagger/OpenAPI documentation (`/docs`)
- Self-contained Vitest + Supertest integration tests

## Tech Stack

| Technology | Purpose |
| --- | --- |
| Node.js 24 | JavaScript runtime |
| TypeScript | Strict static typing |
| Express 5 | HTTP API framework |
| Prisma 7 | Database ORM & migrations |
| PostgreSQL 18 | Primary relational database |
| Redis 8 | Session storage with TTL |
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

PostgreSQL stores persistent user records, while Redis manages short-lived session state (`session:<id> -> userId`).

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
  │                session:<id> → user ID (7-day TTL)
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

### Logout

```text
Client
  │
  ▼
POST /auth/logout
  │
  ├── Delete session from Redis
  │
  └── Clear authentication cookie
```

## API Endpoints

| Method | Endpoint | Description | Authentication |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Create a new account | No |
| `POST` | `/auth/login` | Authenticate a user and issue session cookie | No |
| `GET` | `/auth/me` | Get the current authenticated user | Yes |
| `POST` | `/auth/logout` | End the current session and invalidate Redis key | Yes |
| `GET` | `/docs` | Interactive Swagger/OpenAPI documentation | No |

## Security Controls

- **Password Hashing:** Passwords are hashed with `bcrypt` before persistence; plaintext passwords are never stored or returned in API responses.
- **HTTP-Only Cookies:** Session IDs are issued via `httpOnly` cookies so client-side JavaScript cannot access them.
- **SameSite & Secure Flags:** Uses `SameSite=Lax` to mitigate CSRF risks and enables `Secure` automatically when `NODE_ENV=production`.
- **Helmet Headers:** Sets standard HTTP security headers across all responses.
- **Rate Limiting:** Restricts repeated login attempts (`10` requests per 15-minute window).
- **Input Validation:** Validates request payloads with Zod before controller/service execution.
- **Session Expiration:** Redis keys expire automatically via TTL, and logout deletes the key immediately.
- **Centralized Error Handling:** Catches errors in a single Express middleware without leaking stack traces.

## Running the Project

### Prerequisites

- Docker & Docker Compose
- Node.js 24+ and `pnpm` (optional, for running commands outside Docker)

### 1. Clone the repository

```bash
git clone https://github.com/arkrealm/auth-api-demo.git
cd auth-api-demo
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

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

- **Base URL:** `http://localhost:3000`
- **Swagger UI:** `http://localhost:3000/docs`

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

Need stateless JWT authentication with refresh token rotation, Argon2id password hashing, email verification, password reset flows, Redis-backed rate limiting, and commercial rights for client or SaaS projects?

👉 **[Get ArkRealm Auth API on Gumroad](https://arkrealm.gumroad.com/l/auth-api)**

## License

Released under the [MIT License](./LICENSE) by **ArkRealm**.
