# Hueso

Marketplace de **suplencias urgentes ("huesos") y toquines en vivo** para músicos en México (Android, iOS y Web).

## Monorepo Structure

- `packages/shared` (`@hueso/shared`): Pure TypeScript enums, error codes, and Zod validation schemas shared between API and mobile/web.
- `apps/api` (`@hueso/api`): Node.js + TypeScript + Fastify API following Hexagonal Architecture (`domain/`, `application/`, `infrastructure/`, `presentation/`), Drizzle ORM (PostgreSQL 3NF), Argon2id, JWT + revocable rotating refresh tokens, and OpenAPI 3.1 (`/docs`).
- `apps/mobile` (`@hueso/mobile`): Expo (React Native + Expo Router + TypeScript + TanStack Query) targeting Android, iOS, and mobile-first Web.

---

## Local Development Runbook

### 1. Prerequisites

- Node.js `>= 20.11`, `pnpm` `>= 10`
- PostgreSQL running locally (e.g. `localhost:5432`) with databases `hueso` and `hueso_test` (or `docker compose up -d`)

### 2. Install & Configure Environment

```powershell
pnpm install
copy apps\api\.env.example apps\api\.env
copy apps\mobile\.env.example apps\mobile\.env
```

Edit `apps/api/.env` with your PostgreSQL connection strings (`DATABASE_URL`, `TEST_DATABASE_URL`) and a 32+ char `JWT_ACCESS_SECRET`.

### 3. Migrate & Seed PostgreSQL

```powershell
pnpm db:migrate
pnpm db:seed
```

### 4. Start the Backend API

```powershell
pnpm dev:api
```

- Healthcheck: `http://localhost:3000/health`
- Swagger / OpenAPI UI: `http://localhost:3000/docs`

### 5. Run Expo Web (Instant Browser / iOS Safari Pilot)

```powershell
pnpm dev:web
```

Opens Expo Web on `http://localhost:8081` (already allowed in `apps/api/.env` `CORS_ORIGIN`).

### 6. Run on Android via Expo Go (Physical Device on Same Wi-Fi)

1. Find your PC's local IPv4 address (`ipconfig`), e.g. `192.168.1.50`.
2. Update `apps/mobile/.env`:
   ```env
   EXPO_PUBLIC_API_URL=http://192.168.1.50:3000
   ```
3. Start Expo Metro:
   ```powershell
   pnpm dev:mobile
   ```
4. Scan the QR code with **Expo Go** on Android.

---

## Verification Commands

```powershell
pnpm format:check
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm export:web
```

---

## Generating an Android Pilot APK with EAS Build

1. Install EAS CLI and log in:
   ```powershell
   npm install -g eas-cli
   eas login
   ```
2. Set `EXPO_PUBLIC_API_URL` in EAS environment variables (pointing to your deployed HTTPS API URL).
3. Build the installable preview APK using the configured `preview` profile in `apps/mobile/eas.json`:
   ```powershell
   cd apps/mobile
   eas build --platform android --profile preview
   ```
4. Download and share the generated `.apk` link with pilot musicians.

---

## Production Deployment

### 1. Backend API + PostgreSQL (`render.yaml` / Docker)

- **Render Blueprint:** Connect this repository in Render using `render.yaml`. Render builds `apps/api/Dockerfile`, provisions `hueso-db`, runs `node apps/api/dist/infrastructure/database/migrate.js && node apps/api/dist/infrastructure/database/seed/run-seed.js` as a `preDeployCommand`, and monitors `/health`.
- **Docker / Railway / Fly.io:** Build from the repository root with `docker build -f apps/api/Dockerfile -t hueso-api .`, set `NODE_ENV=production`, `DATABASE_URL`, `DATABASE_SSL=true` (when using managed cloud Postgres), `JWT_ACCESS_SECRET` (32+ random characters), and `CORS_ORIGIN` (comma-separated frontend URLs), then run `pnpm --filter @hueso/api db:migrate:prod` and `pnpm --filter @hueso/api db:seed:prod`.

### 2. Web Client (`apps/mobile/vercel.json`)

1. Import the repository in **Vercel** and set the **Root Directory** to `apps/mobile`.
2. Add environment variable `EXPO_PUBLIC_API_URL` pointing to your deployed HTTPS API origin (e.g. `https://hueso-api.onrender.com`).
3. Deploy — `apps/mobile/vercel.json` builds `@hueso/shared` + Expo Web (`dist/`) and configures SPA rewrites for Expo Router deep links (`/gig/:id`).
4. Add the resulting Vercel URL to the backend `CORS_ORIGIN` environment variable.
