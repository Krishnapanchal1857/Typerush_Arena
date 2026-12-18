# TypeRush Arena

3D typing racing game built with **React + Vite + Three.js** and an authoritative **Node.js + Socket.IO** multiplayer server, with optional **Neon PostgreSQL** persistence.

## Features
- **Modes:** Solo Race (1–7 AI bots), Real-Time Multiplayer (2–8 racers with room codes & invite links), and AI Challenge (all 6 bot tiers).
- **Asphalt-Style Garage & Tracks:** Class `D / C / B / A / S` cars, custom paint colors (plus **Original** factory finish), wheels, interactive cursor drag-to-rotate & zoom, and 10 tracks including **Tahiti Dirt Track**, **Nevada Canyon**, **Icelandic Ice**, **Venice Harbor**, **Tokyo Night**, **Dubai Highway**, **Alps Drift**, **Sunset Coast**, **Neon City**, and **Cyberpunk Arena**.
- **Admin Mode (`.glb` Cars & Maps):** Unlock Admin Mode in **Settings** using `VITE_ADMIN_PIN` from `.env` to upload, edit (name, class, stars, rank, 180° flip), or remove custom `.glb` cars and maps.
- **Profile, Daily Tasks & Leaderboard:** Asphalt-style player profile with avatars, typing speed stats, daily tasks, streak tracking, and leaderboards.

## Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env` and fill in your values:
   - `PORT=8080`
   - `CORS_ORIGIN=http://127.0.0.1:3000,http://localhost:3000`
   - `VITE_ADMIN_PIN=1234`
   - Optional Neon PostgreSQL (`DATABASE_URL`, `AUTH_SECRET`)

3. **Run both frontend & backend:**
   ```bash
   npm run dev:all
   ```
   - Frontend: `http://127.0.0.1:3000/`
   - Backend API / Socket.IO: `http://127.0.0.1:8080`

4. **Run tests & production build:**
   ```bash
   npm test
   npm run build
   ```


git add .
git commit -m "Show clear already-synced counts when pushing cars to Render/DB"
git push

## Neon PostgreSQL Setup (Optional)
1. Create a database project on [Neon](https://neon.tech).
2. Copy your connection string (`postgresql://...`) into `.env` as `DATABASE_URL=...`.
3. Set `AUTH_SECRET` in `.env` to a random secret string.
4. On server startup, `neon/schema.sql` is automatically applied to create `users`, `profiles`, `race_results`, `friendships`, and the `leaderboard` view.

## Hosting / Deployment
This project includes a `Dockerfile` that builds the React frontend (`dist/`) and starts `node server/index.js` on `PORT` (default `8080`), serving both the built web app and Socket.IO/API endpoints from a single server.
- **Fly.io / Railway / Render:** Deploy using the `Dockerfile`, set `CORS_ORIGIN`, `DATABASE_URL`, and `AUTH_SECRET`, and keep **1 instance** (rooms are stored in memory). Note: Vercel serverless cannot host persistent Socket.IO connections.
