# InstaInsight

Intelligence dashboard for Instagram creators that scrapes the latest media, enriches it with Gemini-powered analysis, and visualizes the story in a modern React experience.

## Tech Stack
- Backend: Node.js, Express 5, MongoDB (Mongoose), Nodemon
- AI enrichment: Google Gemini (via `@google/generative-ai`)
- Media utilities: Sharp, fluent-ffmpeg (FFprobe), Axios
- Env management: dotenv
- Frontend: React 19 + Vite + Tailwind

## Status (live checklist)
- [x] Backend scaffold (Express JS) with health endpoint
- [x] MongoDB connection setup (`src/config/db.js`) and `.env`
- [x] Mongoose models: `Influencer`, `Post`, `Reel`
- [x] REST API endpoints (profile, posts, reels, analytics)
- [x] Instagram scraping pipeline (real data via `instagram-private-api`)
- [x] Image/Video analysis (heuristics + Gemini summaries)
- [x] Frontend scaffold (React + Vite + Tailwind)
- [x] Profile UI, categories chart, Gemini insights overlays

## Backend

### Prerequisites
- Node 18+
- MongoDB (local or Atlas)

### Environment
Create `backend/.env` with:

```
PORT=8000
MONGODB_URI=<your-mongodb-uri>
IG_USERNAME=<instagram-login-username>
IG_PASSWORD=<instagram-login-password>
IG_TARGET_USERNAME=<instagram-handle-to-sync>
IG_SCRAPE_COOLDOWN_MINUTES=360
IG_REQUEST_DELAY_MS=800
GEMINI_API_KEY=<google-ai-studio-key>
GEMINI_MODEL=gemini-2.5-flash   # optional override
# Optional proxy if you want to route requests
# IG_PROXY=http://user:pass@proxy-host:proxy-port
# MEDIA_PROXY_CACHE_SECONDS=900
# MEDIA_PROXY_TIMEOUT_MS=10000
# AI_ANALYSIS_DELAY_MS=250       # throttle between Gemini calls
```

Example (Atlas):
```
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster
```

### Install & Run
```
cd backend
npm install
npm run dev
```
Server runs at `http://localhost:8000`. The HTTP listener starts immediately; long-running ingest happens in the background so the API is ready even if Instagram rate-limits.

Health check:
```
GET http://localhost:8000/api/health
```

Root status (for quick checks or uptime monitors):
```
GET http://localhost:8000/
```
Returns `{ status: 'ok', timestamp }` once the server is live.

When the backend boots, it will automatically log into Instagram and ingest the profile configured in `IG_TARGET_USERNAME` (the `@` prefix is optional). If the most recent scrape is still within `IG_SCRAPE_COOLDOWN_MINUTES`, the ingest will be skipped to protect the session from rate limits.

### Scrape a new influencer

```
POST http://localhost:8000/api/scrape/<username>
```

- Provide the handle with or without `@` (e.g. `@virat.kohli` or `virat.kohli`).
- The endpoint respects the same cooldown window used at startup; pass `?force=true` to override in emergency situations.
- The scraper logs into Instagram using the credentials in `.env`, fetches the profile, up to 12 recent posts, and up to 6 recent reels, and then persists them in MongoDB with enriched analytics.
- Session cookies are cached in `backend/.cache/ig-state.json` to reduce repeated logins. Delete this file if you need to force a fresh login.
- A new media proxy lives at `GET /api/media?url=<encoded-instagram-cdn-url>` so the frontend can safely render Instagram-hosted assets without CORS issues.

### Structure
```
backend/
  src/
    config/db.js
    index.js
    routes/
      health.js
      influencer.js
      posts.js
      reels.js
      scraper.js
      media.js
      root.js
    controllers/
      influencerController.js
      postController.js
      reelController.js
      scraperController.js
      mediaController.js
    models/
      Influencer.js
      Post.js
      Reel.js
```

### Key API Endpoints
- `GET /` → root status payload for uptime checks
- `GET /api/health` → lightweight health heartbeat
- `GET /api/influencers/:username` → profile + recent posts/reels enriched with Gemini fields (`aiSummary`, `aiTags`, `aiObjects`, `vibe`, `quality`)
- `GET /api/influencers/:username/analytics` → averages, engagement, categories
- `GET /api/:username/posts` → recent posts
- `GET /api/:username/reels` → recent reels
- `POST /api/influencers` → upsert influencer basic info

## Frontend
Already scaffolded and integrated with the backend API, media proxy, and Gemini insights overlays (AI hero summary, tag/object chips, quality gauges).

### Environment
Create `frontend/.env` with:
```
VITE_API_URL=http://localhost:8000/api
VITE_DEFAULT_USERNAME=<instagram-handle-to-sync>
```

### Run
```
cd frontend
npm install
npm run dev
```
App runs at `http://localhost:5173` with live reload.

Production build:
```
npm run build
```
Outputs to `frontend/dist`.

## Notes / Assumptions
- Instagram credentials must belong to an account that can view the target profile (private accounts require mutual following).
- Login failures or 2FA prompts are surfaced back through the `/api/scrape/:username` endpoint with appropriate error messages.
- The Instagram session is cached locally; guard the `.cache` directory if you plan to distribute the project.
- Requests to Instagram are spaced out using `IG_REQUEST_DELAY_MS` and accompanied by scrape cooldowns to avoid triggering rate limits or challenges.
- Frontend media assets are requested through the backend proxy, so browsers never hit Instagram's CDN directly.
- Media analysis now blends engagement heuristics with Gemini object, vibe, and summary outputs. Increase `AI_ANALYSIS_DELAY_MS` if you hit Gemini quota caps.

## Scripts
```
# backend
npm run dev   # start with nodemon
npm start     # run once without watch

# frontend
npm run dev   # Vite dev server
npm run build # production bundle
```

