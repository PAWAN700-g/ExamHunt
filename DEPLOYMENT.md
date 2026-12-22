# ExamHunt Deployment Guide

This guide prepares **ExamHunt** for independent production hosting without modifying live services or incurring charges until you deploy.

---

## 1. PostgreSQL Database & Backups (Managed Hosting)
Recommended options: **Neon**, **Supabase**, **Railway**, or **Render PostgreSQL**.

1. Create a new PostgreSQL database named `examhunt`.
2. Copy the connection strings (`DATABASE_URL` and `DIRECT_URL`).
3. Run migrations against your production database from `backend/`:
   ```bash
   npx prisma migrate deploy
   node prisma/seed.js
   ```
4. **Backup, Retention & Recovery Expectations**:
   - Enable automated daily managed backups on your PostgreSQL provider.
   - Retain at least **7–14 daily** snapshots and enable **Point-in-Time Recovery (PITR)** / WAL archiving wherever supported.
   - Never commit database dumps into Git or store backups inside public web directories.
   - Test recovery periodically: restore a snapshot into a staging Postgres database, run `npx prisma migrate status` to confirm schema compatibility, and verify table row counts (`User`, `Shift`, `Question`, `TestAttempt`) before updating production credentials.

---

## 2. Backend Hosting (Render / Railway / VPS)
- **Root Directory**: `backend`
- **Node Version**: `>=20.19.0` (Node `20.19+`, `22.12+`, or `24.x`; enforced by `engines.node` in `backend/package.json` for Prisma `7.x`)
- **Build Command**: `npm run render-build` *(runs `npm install --include=dev && npx prisma generate` so Prisma CLI stays available even when `NODE_ENV=production` is configured during build)*
- **Start Command**: `npm start` *(binds to `0.0.0.0:$PORT`, drains idle sockets on `SIGTERM`, closes Redis + PostgreSQL pool cleanly)*
- **Health Check Path**: `/health` *(returns HTTP `200`, PostgreSQL check via `SELECT 1`, Redis status, and rate-limiter mode without exposing credentials)*
- **Render Environment Variable Checklist**:
  - `NODE_ENV` = `production` *(required; enables HSTS, strict HTTPS CORS, production connection pool limits, and fail-closed `503` Redis revocation checks)*
  - `PORT` = `10000` *(optional; Render injects `PORT` automatically at runtime and `server.js` falls back to `5000`)*
  - `DATABASE_URL` = `<NEON_POOLED_POSTGRES_URL>` *(required; Neon pooled connection string used by `@prisma/adapter-pg` runtime pool with TLS)*
  - `DIRECT_URL` = `<NEON_UNPOOLED_POSTGRES_URL>` *(required for Prisma CLI migrations; direct unpooled Neon connection string)*
  - `REDIS_URL` = `<UPSTASH_TLS_REDIS_URL>` *(required in production; Upstash `rediss://...` or `redis://...` connection string)*
  - `REDIS_TLS` = `true` *(required when `REDIS_URL` uses `redis://` for TLS; optional/recommended if `rediss://` is used)*
  - `JWT_SECRET` = `<STRONG_RANDOM_64_CHAR_SECRET>` *(required; fresh production HS256 signing secret)*
  - `JWT_EXPIRES_IN` = `7d` *(optional; JWT expiration window)*
  - `FRONTEND_URL` = `https://your-examhunt-domain.vercel.app` *(required in production; explicit HTTPS frontend origin permitted by CORS)*
  - `CORS_ORIGIN` = `https://your-examhunt-domain.vercel.app` *(optional additional comma-separated HTTPS origin allowlist if multiple domains/custom domains are needed)*
  - `TRUST_PROXY_HOPS` = `1` *(optional; defaults to `1` in `NODE_ENV=production` for Render reverse proxy rate limiting)*
  - `EMAIL_SERVICE` = `gmail` *(or omit when using `SMTP_HOST`)*, `SMTP_HOST`, `SMTP_PORT` = `587`, `SMTP_SECURE` = `false`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` = `ExamHunt <noreply@yourdomain.com>` *(required for OTP registration emails)*
  - `DB_POOL_MAX` = `15`, `DB_POOL_IDLE_MS` = `30000`, `DB_CONNECT_TIMEOUT_MS` = `10000`, `DB_SSL_REJECT_UNAUTHORIZED` = `true` *(optional PostgreSQL pool & SSL overrides)*

### Upstash Redis Configuration Notes
- Create a TLS-enabled Redis database in Upstash and copy the **`rediss://`** connection string into Render's `REDIS_URL` environment variable manually. Never commit Upstash passwords or URLs into Git or `.env.example`.
- ExamHunt's Redis client ([backend/src/config/redis.js](backend/src/config/redis.js)) uses `ioredis` with `rediss://` TLS (`rejectUnauthorized: true`, SNI `servername`), `connectTimeout: 10000`, `commandTimeout: 5000`, `keepAlive: 30000`, fail-closed `503` revocation enforcement in production, and clean `quit()` shutdown on `SIGINT`/`SIGTERM`.
- Before switching production traffic on Render, run `REDIS_URL="rediss://..." node scripts/verify-upstash-redis.js` in a secure local shell to verify TLS `PING`, short-TTL expiration, and key cleanup without printing credentials.

---

## 3. Frontend Hosting (Vercel / Cloudflare Pages / Netlify)
`frontend/vercel.json` is included with security headers and static export configuration (`outputDirectory: "out"`).

- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `out`
- **Required Environment Variables** *(must be set before running `next build`)*:
  - `NEXT_PUBLIC_API_URL=https://api.your-examhunt-domain.com`

---

## 4. Production Security Checklist
- [ ] Generate a brand-new `JWT_SECRET` (never use development secrets in production).
- [ ] Restrict `CORS_ORIGIN` strictly to your frontend HTTPS domain (wildcard `*` is rejected).
- [ ] Verify managed TLS Redis (`REDIS_URL`) is connected so JWT revocation & distributed rate limiting stay active.
- [ ] Enable automated daily PostgreSQL backups & verify snapshot restore steps.
- [ ] Verify `.env` and `.env.local` are not committed (`git status`).
- [ ] Enable HTTPS/TLS on both frontend and backend hosting providers.
