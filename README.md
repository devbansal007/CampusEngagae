# CampusConnect

**Your Campus. Your Events. Your Experience.**

CampusConnect is a full-stack college event management platform built with React, Vite, TypeScript, Tailwind CSS, Three.js, Express, and dual database support for **PostgreSQL** (`DATABASE_URL` — auto-provisioned on Render) and **MongoDB Atlas** (`MONGODB_URI`), with automatic local JSON persistence (`./data/campusconnect.json`) when neither database URL is configured.

## Architecture Overview

- **Frontend (`/src`)**: React 19 + React Router + Motion + Three.js interactive 3D campus hero pavilion + centralized haptic feedback (`src/utils/haptics.ts`).
- **Backend (`/server` & `/server.ts`)**: Express REST API with JWT authentication (`HttpOnly` cookies + in-memory `Authorization: Bearer`), bcrypt password hashing, role-based access control, Zod validation, rate limiting, Helmet security headers, and transactional/atomic seat capacity enforcement.
- **Database Priority**:
  1. **MongoDB Atlas (`MONGODB_URI`)**: Mongoose schemas with unique indexes preventing duplicate registrations.
  2. **PostgreSQL (`DATABASE_URL`)**: Native `pg` connection pool with automatic schema creation, seed initialization, and `SELECT ... FOR UPDATE` row-level seat locking.
  3. **Local Persistent Store**: Atomic file-locked `./data/campusconnect.json` fallback when no remote database is configured.
- **External Integrations**:
  - **Cloudinary (`CLOUDINARY_*`)**: Server-side poster upload endpoint (`POST /api/events/upload-poster`) with local `/uploads` fallback when Cloudinary credentials are unset.
  - **Resend (`RESEND_API_KEY`)**: Branded HTML transactional emails for event registrations, announcements, and password resets.
  - **Google Calendar**: Direct Google Calendar `TEMPLATE` event creation links and authenticated RFC 5545 `.ics` pass downloads (`GET /api/registrations/:id/ics`).

## Environment Variables

Copy `.env.example` to `.env` for local configuration:

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Server port (defaults to `3000`) |
| `DATABASE_URL` | Render / PG | PostgreSQL connection string (auto-injected by `render.yaml`) |
| `MONGODB_URI` | Optional | MongoDB Atlas connection string (takes priority if set) |
| `FRONTEND_URL` | Split Prod | Deployed Vercel URL for CORS & reset links (e.g. `https://campusconnect.vercel.app`) |
| `VITE_API_BASE_URL` | Split Prod | Deployed Render API URL for Vercel frontend (e.g. `https://campusconnect-api.onrender.com`) |
| `APP_URL` | Prod | Public URL of the backend service (`RENDER_EXTERNAL_URL` is auto-detected on Render) |
| `JWT_SECRET` | Recommended | Secret key used to sign JWT session tokens |
| `ADMIN_SETUP_PASSCODE` | Optional | Optional passcode guarding the first-run Admin Console claim form |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional | Enables Cloudinary poster hosting |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional | Enables transactional email delivery via Resend |

## Deploying Backend + PostgreSQL on Render & Frontend on Vercel

### 1. Push Code to GitHub
Push this repository to a GitHub repository.

### 2. Deploy Backend + Managed PostgreSQL on Render
1. Open the Render Dashboard and choose **New -> Blueprint** (or connect the GitHub repo directly using `render.yaml`).
2. Render automatically provisions the **`campusconnect-db`** PostgreSQL database, injects `DATABASE_URL`, generates `JWT_SECRET`, builds the server bundle (`npm run build:render`), and starts `dist/server.mjs`.
3. Once deployed, copy your Render service URL (for example, `https://campusconnect-api.onrender.com`) and verify `/api/health` returns `"mode": "postgres"`.

### 3. Deploy Frontend on Vercel
1. Open Vercel and choose **Add New -> Project**, selecting the same GitHub repository (`vercel.json` is auto-detected).
2. Add the environment variable:
   - `VITE_API_BASE_URL` = `https://your-render-service.onrender.com` (no trailing slash).
3. Deploy the project and copy your Vercel URL (for example, `https://campusconnect.vercel.app`).

### 4. Link Frontend Origin on Render
1. In your Render web service **Environment** settings, set `FRONTEND_URL` to your Vercel URL (e.g., `https://campusconnect.vercel.app`) and save to trigger a quick redeploy.
2. Open `/admin` on your Vercel site to complete the one-time administrator account setup.

## Local Development & Verification

```bash
npm install
npm run dev
```

Run unit tests and type checking:

```bash
npm test
npm run lint
```
