# FindIt AI — Intelligent Lost & Found Platform

An AI-powered platform that connects people who lose valuable items in colleges, offices, and public places with people who find them.

## Project Structure

- `frontend/` — React + TypeScript + Vite web application
- `backend/` — Node.js + Express.js + TypeScript API server
  - `backend/src/agents/vision/` — Vision agent (image analysis & feature extraction)
  - `backend/src/agents/matching/` — Matching agent (lost & found item matching)
  - `backend/src/agents/verification/` — Verification agent (ownership verification)
  - `backend/src/agents/recovery/` — Recovery agent (handoff & recovery coordination)
- `tests/` — Unit and integration tests
- `docs/` — Project documentation

## Getting Started


### Frontend
```bash
cd frontend
npm install
cp .env.example .env   # set VITE_API_BASE_URL and the Firebase Web App settings
npm run dev            # http://localhost:5173
npm run typecheck && npm test && npm run build
```
The backend must be running (see below) and `CORS_ORIGIN` must include `http://localhost:5173`.

### Backend
```bash
cd backend
npm install
npm run dev
```
