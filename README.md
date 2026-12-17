# ExamHunt

**ExamHunt** is an independent competitive exam preparation platform for **JEE Mains**, **JEE Advanced**, **SSC CGL**, and **SSC CHSL**, featuring timed CBT mock tests, KaTeX scientific formula rendering, daily study streaks, and PostgreSQL-backed score analytics.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, TypeScript), React 19, Tailwind CSS v4, KaTeX, Lucide React
- **Backend**: Node.js, Express v5, JWT Authentication, `bcryptjs`, Nodemailer
- **Database & ORM**: PostgreSQL 18 + Prisma ORM v7 (`@prisma/adapter-pg`)
- **Caching**: Redis (`ioredis`) with automatic in-memory fallback for local development
- **Mobile Wrapper**: Capacitor 8 (`frontend/android`)

---

## Project Structure

```text
ILoveStudyAPP/
├── frontend/
│   ├── public/                  # ExamHunt logo & question diagram assets
│   └── src/
│       ├── app/                 # Home, About, Contact, Login, Dashboard, Profile, CBT Workspaces
│       └── lib/                 # Centralized API client (apiClient.ts, profileApi.ts, apiConfig.ts)
├── backend/
│   ├── prisma/                  # schema.prisma, migrations/, seed.js
│   └── src/
│       ├── config/              # Redis client config
│       ├── controllers/         # auth, profile, exam, test, contact controllers
│       ├── lib/                 # Prisma Client singleton
│       ├── middleware/          # JWT verification & role-based access control (protect, requireRole)
│       ├── routes/              # Express API routes
│       └── server.js            # Express entrypoint with CORS, security headers, error handling
├── DEPLOYMENT.md                # Production hosting guide
└── package.json                 # Root monorepo helper scripts
```

---

## Local Setup

### 1. Environment Variables
Copy the example files and fill in your local credentials (never commit `.env` or `.env.local`):

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env.local
```

### 2. Database Setup (PostgreSQL + Prisma)
```bash
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
node prisma/seed.js
```

### 3. Run Locally
```bash
# Terminal 1: Start Backend (http://localhost:5000)
cd backend
npm start

# Terminal 2: Start Frontend (http://localhost:3000)
cd frontend
npm run dev
```

---

## Connect to Your Own GitHub Repository

The original upstream remote has been removed so you will never accidentally push to it. To link your own repository:

```bash
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO_NAME>.git
git add .
git commit -m "Transform platform into ExamHunt"
git branch -M main
git push -u origin main
```
