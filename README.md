# KLBA Stud Book System

Official registry, herd management, milk recording, and certification system for the Kenya Livestock Breeders Association (KLBA).

## Requirements

- **Node.js**: `>= 20.0.0` (Node 22 LTS recommended)
- **npm**: `>= 10.0.0`

## Setup

```bash
npm install
cp .env.example .env
```

Configure optional variables in `.env` as needed (`PORT`, `APP_URL`, `ALLOW_DEMO_LOGIN`, `SAMPLE_USER_PASSWORD`, `OFFICE_SYNC_API_KEY`).

## Development

```bash
npm run dev
```

Runs the Express API and Vite frontend on `http://localhost:3000`.

## Typecheck, Test & Production Build

```bash
# TypeScript check
npm run lint

# Run automated unit tests
npm test

# Build frontend (dist/) and bundled server (dist/server.mjs)
npm run build

# Run production build
npm start
```

Health check endpoint: `GET /api/health`

## GitHub Pages Deployment

The repository includes `.github/workflows/pages.yml`, which builds `dist/` with the repository subpath (e.g., `/KLBO/`).

1. In GitHub **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
2. Push to `main` (or trigger **Deploy to GitHub Pages** manually).
3. GitHub Pages serves only the static frontend; for live login, certificates, and persistence, host `npm start` on a Node server (e.g., Render, Railway, or VPS) and optionally set the repository variable `VITE_API_BASE_URL` to your server URL.

