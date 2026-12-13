# CampusConnect

**Your Campus. Your Events. Your Experience.**

CampusConnect is a full-stack college event management platform built with React, Vite, TypeScript, Tailwind CSS, Three.js, Express, and MongoDB/Mongoose (with automatic atomic local persistence when `MONGODB_URI` is unset).

## Architecture Overview

- **Frontend (`/src`)**: React 19 + React Router + Motion + Three.js interactive 3D campus hero pavilion + centralized haptic feedback (`src/utils/haptics.ts`).
- **Backend (`/server` & `/server.ts`)**: Express REST API with JWT authentication (`HttpOnly` cookies + `Authorization: Bearer`), bcrypt password hashing, role-based access control, Zod validation, rate limiting, Helmet security headers, and atomic seat capacity enforcement.
- **Integrations**:
  - **MongoDB Atlas (`MONGODB_URI`)**: Mongoose schemas with unique indexes preventing duplicate registrations. Automatically falls back to atomic local JSON persistence (`./data/campusconnect.json`) when `MONGODB_URI` is not configured.
  - **Cloudinary (`CLOUDINARY_*`)**: Server-side poster upload endpoint (`POST /api/events/upload-poster`) with local `/uploads` fallback when Cloudinary credentials are unset.
  - **Resend (`RESEND_API_KEY`)**: Branded HTML transactional emails for event registrations, announcements, and password resets.
  - **Google Calendar**: Direct Google Calendar `TEMPLATE` event creation links and RFC 5545 `.ics` pass downloads (`GET /api/registrations/:id/ics`).

## Environment Configuration

Copy `.env.example` to `.env` and populate the required secrets:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Server port (defaults to `3000`) |
| `APP_URL` | Yes (prod) | Public URL of the deployed application |
| `MONGODB_URI` | Optional | MongoDB Atlas connection URI (uses local persistent store if omitted) |
| `JWT_SECRET` | Recommended | Secret key used to sign JWT session tokens |
| `ADMIN_SETUP_PASSCODE` | Optional | Optional passcode guarding the first-run Admin Console claim form |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional | Enables Cloudinary poster hosting |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional | Enables transactional email delivery via Resend |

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

## Production Build & Deployment

1. **Build frontend bundle**:
   ```bash
   npm run build
   ```
2. **Start production server**:
   ```bash
   NODE_ENV=production npx tsx server.ts
   ```
   - **Frontend + Backend Monolith**: Deploy directly to Render, Railway, or Fly.io with `npm run build` as the build command and `NODE_ENV=production npx tsx server.ts` as the start command.
   - **Split Deployment**: Host `/dist` on Vercel or Netlify and proxy `/api/*` requests to your Express backend service.
