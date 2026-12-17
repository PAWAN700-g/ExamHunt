# ExamHunt Deployment Guide

This guide prepares **ExamHunt** for independent production hosting without modifying live services or incurring charges until you deploy.

---

## 1. PostgreSQL Database (Managed Hosting)
Recommended free-tier options: **Neon**, **Supabase**, or **Render PostgreSQL**.

1. Create a new PostgreSQL database named `examhunt`.
2. Copy the connection string (`DATABASE_URL` and `DIRECT_URL`).
3. Run migrations against your production database from `backend/`:
   ```bash
   npx prisma migrate deploy
   node prisma/seed.js
   ```

---

## 2. Backend Hosting (Render / Railway / VPS)
- **Root Directory**: `backend`
- **Build Command**: `npm install && npx prisma generate`
- **Start Command**: `npm start`
- **Required Environment Variables**:
  - `NODE_ENV=production`
  - `PORT=5000` *(or platform-assigned port)*
  - `DATABASE_URL=<your-production-postgres-url>`
  - `DIRECT_URL=<your-production-postgres-direct-url>`
  - `JWT_SECRET=<strong-random-64-char-secret>`
  - `JWT_EXPIRES_IN=7d`
  - `CORS_ORIGIN=https://your-examhunt-domain.com`
  - `REDIS_URL=<optional-redis-url>` *(falls back to in-memory cache if omitted)*
  - `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` *(optional, for OTP emails)*

---

## 3. Frontend Hosting (Vercel / Cloudflare Pages / Netlify)
`frontend/vercel.json` is included with security headers and static export configuration (`outputDirectory: "out"`).

- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `out`
- **Required Environment Variables**:
  - `NEXT_PUBLIC_API_URL=https://api.your-examhunt-domain.com`

---

## 4. Production Security Checklist
- [ ] Generate a brand-new `JWT_SECRET` (never use development secrets in production).
- [ ] Restrict `CORS_ORIGIN` strictly to your frontend HTTPS domain.
- [ ] Verify `.env` and `.env.local` are not committed (`git status`).
- [ ] Enable HTTPS/TLS on both frontend and backend hosting providers.
