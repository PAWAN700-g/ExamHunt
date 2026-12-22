# ExamHunt

**ExamHunt** is a full-stack competitive exam preparation platform for **JEE Mains**, **JEE Advanced**, **SSC CGL**, and **SSC CHSL**, featuring timed CBT mock tests, server-synced timers, durable PostgreSQL-backed attempts, KaTeX scientific rendering, daily study streaks, and a role-protected Admin & Question Bank Management Console.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, TypeScript), React 19, Tailwind CSS v4, KaTeX, Lucide React, `read-excel-file` (strictly validated CSV/XLSX imports)
- **Backend**: Node.js, Express v5, JWT Authentication, `bcryptjs`, Nodemailer
- **Database & ORM**: PostgreSQL 18 + Prisma ORM v7 (`@prisma/adapter-pg`)
- **Caching**: Redis (`ioredis`) with automatic in-memory fallback for local development

---

## Project Structure

```text
ILoveStudyAPP/
├── frontend/
│   ├── public/                  # ExamHunt logo & question assets
│   └── src/
│       ├── app/                 # Home, About, Contact, Login, Dashboard, Admin Console, CBT Workspaces
│       └── lib/                 # Centralized API clients (apiClient.ts, adminApi.ts, profileApi.ts, apiConfig.ts)
├── backend/
│   ├── prisma/                  # schema.prisma, migrations/, seed.js
│   ├── scripts/                 # Local CLI utilities (bootstrap-admin.js + tests)
│   └── src/
│       ├── config/              # Redis client config
│       ├── controllers/         # auth, admin, profile, exam, test, contact controllers
│       ├── lib/                 # Prisma Client singleton
│       ├── middleware/          # JWT verification & role-based access control (protect, requireRole)
│       ├── routes/              # Express API routes
│       └── server.js            # Express entrypoint with CORS, security headers, error handling
├── DEPLOYMENT.md                # Production hosting guide
└── package.json                 # Root helper scripts
```

---

## Environment Configuration

Copy the template files and fill in your local values before running the app. Never commit `.env` or `.env.local` files.

### Backend (`backend/.env` from `backend/.env.example`)
| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` or `production` |
| `PORT` | Backend API port (default `5000`) |
| `DATABASE_URL` | PostgreSQL connection URL used by Prisma Client & Adapter |
| `DIRECT_URL` | Direct PostgreSQL connection URL used by Prisma CLI migrations |
| `DB_POOL_MAX` | Optional max Postgres pool size per process (`2-50`; defaults: `15` prod / `10` dev) |
| `DB_POOL_IDLE_MS` | Optional idle connection timeout in ms (default `30000`) |
| `DB_CONNECT_TIMEOUT_MS` | Optional connection acquisition timeout in ms (default `10000`) |
| `DB_SSL_REJECT_UNAUTHORIZED` | Optional Postgres TLS strictness (`true` default; set `false` only if provider requires self-signed certs) |
| `JWT_SECRET` | Strong random signing secret (minimum 32+ characters) |
| `JWT_EXPIRES_IN` | JWT validity duration (e.g. `7d`) |
| `CORS_ORIGIN` | Allowed frontend HTTPS origins (comma-separated; wildcard `*` rejected in production) |
| `TRUST_PROXY_HOPS` | Reverse proxy hops (`1` default in production, disabled in development) |
| `REDIS_URL` | Redis connection URL (**required** in production for JWT revocation & distributed rate limiting; falls back to in-memory storage in local development) |
| `REDIS_TLS` | Set `"true"` if TLS is required on a `redis://` URL instead of `rediss://` |
| `EMAIL_*` / `SMTP_*` | Optional email / OTP transport settings |
| `ADMIN_BOOTSTRAP_EMAIL` | Optional temporary env var used **only** when running the local admin bootstrap script |

### Frontend (`frontend/.env.local` from `frontend/.env.example`)
| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | ExamHunt backend base URL (e.g. `http://localhost:5000`) |

---

## PostgreSQL & Prisma Setup

Make sure PostgreSQL is running and `backend/.env` points `DATABASE_URL` and `DIRECT_URL` to your `examhunt` database, then run:

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
```

Optional initial sample seed (if initializing a fresh database):

```bash
node prisma/seed.js
```

---

## Backend Setup & Commands

```bash
cd backend
npm install

# Run in production mode (port 5000)
npm start

# Run with auto-reload (nodemon)
npm run dev

# Prisma utilities
npm run db:generate
npm run db:migrate

# Run local admin bootstrap confirmation tests (no database mutations)
node --test scripts/bootstrap-admin.test.js
```

---

## Frontend Setup & Commands

```bash
cd frontend
npm install

# Start local development server (http://localhost:3000)
npm run dev

# Create production static build (outputs to frontend/out)
npm run build
```

You can also run convenience scripts from the repository root (`package.json`):

```bash
npm run dev     # Starts Next.js frontend dev server
npm run build   # Builds frontend production bundle
npm start       # Starts Express backend server
```

---

## Admin Bootstrap (One-Time Local CLI)

Role promotion is restricted strictly to a local CLI script (`backend/scripts/bootstrap-admin.js`) with **no web or API endpoint**:

1. Register the user account normally via `/login`.
2. Pass that email via `ADMIN_BOOTSTRAP_EMAIL` along with `--confirm` and enter `PROMOTE` at the interactive prompt:

```powershell
# Windows PowerShell
cd backend
$env:ADMIN_BOOTSTRAP_EMAIL="your-admin-email@example.com"
npm run admin:bootstrap -- --confirm
Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL
```

```bash
# macOS / Linux
ADMIN_BOOTSTRAP_EMAIL="your-admin-email@example.com" npm --prefix backend run admin:bootstrap -- --confirm
```

Re-running the script on an account that already has `ADMIN` exits cleanly without modifying data.

---

## Connecting to Your Own GitHub Repository

Verify `git remote -v` is clean, then add your new repository remote and push when ready:

```bash
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO_NAME>.git
git branch -M main
git push -u origin main
```
