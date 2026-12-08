# FindIt AI — Backend

Node.js · Express · TypeScript (ESM/NodeNext) · Firebase Admin (Auth, Firestore, Storage) · Google Gemini (`@google/genai`).

## Local setup

```bash
cd backend
npm install
cp .env.example .env            # fill in GEMINI_API_KEY (never commit .env)
# place your Firebase service account JSON at backend/serviceAccountKey.json (git-ignored)
npm run dev                     # http://localhost:5000/api/v1
```

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` / `npm start` | compile to `dist/` and run |
| `npm test` | run the full Vitest suite (no network, no Gemini calls) |

## Environment variables

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | for Vision/AI matching | – | Without it Vision returns 503; matching falls back to deterministic scoring |
| `GEMINI_MODEL` | no | `gemini-2.5-flash` | |
| `GEMINI_REQUEST_TIMEOUT_MS` | no | `30000` | |
| `FIREBASE_STORAGE_BUCKET` | no | `<projectId>.firebasestorage.app` | |
| `MATCH_STRONG_THRESHOLD` / `MATCH_POSSIBLE_THRESHOLD` / `MATCH_MIN_STORE_SCORE` | no | `80` / `60` / `45` | Confidence bands and minimum score to store a match |
| `MATCH_WEIGHT_{CATEGORY,BRAND,COLOR,FEATURES,DESCRIPTION,LOCATION,DATETIME}` | no | `15/15/15/20/15/10/10` | Weights; normalized over attributes that are present |
| `VERIFICATION_MAX_ATTEMPTS` / `VERIFICATION_COOLDOWN_MINUTES` / `VERIFICATION_SESSION_TTL_HOURS` | no | `3` / `15` / `24` | |

## Agent architecture

```
src/agents/
  vision/        Gemini vision analysis of uploaded images
  matching/      hybrid lost↔found matching + `matches` collection
  verification/  ownership challenge + `verifications` collection
  recovery/      handover workflow + `recoveries` collection
  shared/        `agent_logs` activity log (admin endpoint)
```

Each agent has types, validator, model (Firestore access), service, controller and routes. Authentication, `AppError` handling, rate limiting and Firebase initialisation are reused from the existing infrastructure.

Lifecycle: `lost/found report → Matching (PENDING match) → Verification (match VERIFIED; lost MATCHED, found CLAIMED) → Recovery (both confirm → match COMPLETED; lost RECOVERED, found RETURNED)`.

### Vision Agent
`POST /api/v1/agents/vision/analyze` `{ "imagePath": "uploads/<uid>/lost-item/<uuid>.jpg", "purpose": "lost" }`
Checks path format and that the caller owns the image, downloads via Admin Storage, checks magic bytes (JPEG/PNG/WebP) and 5 MB limit, asks Gemini for schema-constrained JSON and validates it. Returns `itemName, category, brand, primaryColor, secondaryColors, visibleText, distinctiveFeatures, physicalCharacteristics, aiDescription, isClear, confidence, uncertaintyNotes` (+ `storagePath`, `model`). Unclear images cap confidence at 0.5. Failures map to 404/413/400/429/502/504.
Results are never written over the user's report. `POST /lost-items` and `POST /found-items` accept an optional `imagePath`; analysis then runs best-effort and is returned as `data.visionAnalysis` (or `null`) without affecting creation.

### Matching Agent
Deterministic weighted scoring (category, brand, colour, distinctive features, description Jaccard/substring similarity, location text similarity, date proximity) normalised to 0–100; missing optional attributes are excluded from the denominator rather than counted as mismatches; a clear category conflict caps the score below "possible". Gemini only adjusts (−10…+15) up to 5 ambiguous candidates per run and any failure falls back silently. A user's own lost and found reports are never matched. Match IDs are `<lostId>__<foundId>`, so duplicates are impossible, and non-PENDING matches are never overwritten.
Runs automatically after report creation (failures never fail creation) and via:
- `POST /api/v1/agents/matching/run` `{ "lostItemId": "…" }` or `{ "foundItemId": "…" }` (own reports / admin)
- `GET /api/v1/matches?page=&limit=&status=&confidenceLevel=` · `GET /api/v1/matches/:matchId`
- `PATCH /api/v1/matches/:matchId/status` `{ "status": "REJECTED" }` — participants may only reject a PENDING match; `VERIFIED`/`COMPLETED` are set only by the workflows (admins may override).

### Verification Agent
Found-item reporters may add up to 3 **private** `{question, answer}` pairs (`privateDetails` on create/update). They are stored only server-side and are never returned by any endpoint.
- `POST /api/v1/agents/verification/:matchId/start` — lost-item owner only; fails with `409 NO_PRIVATE_DETAILS` if the finder gave none. One session per match (id = matchId), so restarting cannot reset the attempt counter.
- `POST /api/v1/agents/verification/:verificationId/submit` `{ "answers": [{ "questionId": "…", "answer": "…" }] }` → `{ passed, attemptsRemaining, verification }`. Grading is server-side and strict (token matching, no substring shortcuts, answer-dumping rejected); the response never says which answers were wrong. Attempts are counted in a Firestore transaction; after `VERIFICATION_MAX_ATTEMPTS` failures the session locks, then allows one attempt per cooldown.
- `GET /api/v1/agents/verification/:verificationId` — claimant, finder or admin.
Success atomically sets match `VERIFIED`, lost `MATCHED`, found `CLAIMED`.

### Recovery Agent
- `POST /api/v1/agents/recovery/:matchId/start` — participant of a VERIFIED match; one recovery per match (409 on duplicate).
- `PATCH …/:recoveryId/propose` `{ proposedLocation, proposedDateTime }`
- `PATCH …/:recoveryId/respond` `{ action: ACCEPT | COUNTER | CANCEL | DISPUTE, … }`
- `PATCH …/:recoveryId/confirm` — each party confirms once; completion requires both.
- `GET …/:recoveryId` · `GET /api/v1/recoveries?page=&limit=&status=`
State machine `INITIATED → PROPOSED ⇄ PROPOSED → ACCEPTED → HANDED_OVER → COMPLETED`; `CANCELLED` (releases both reports and rejects the match) and `DISPUTED` (terminal for participants). All transitions are validated against stored state inside a transaction. The platform does not send messages or contact details; participants arrange handover in-app.

### Activity log
`GET /api/v1/agents/logs?page=&limit=&agentType=&status=` (admin only). `agent_logs` stores `agentType, action, status, relatedEntityId, durationMs, errorCode, createdAt` only.

## Example
```http
POST /api/v1/agents/verification/<matchId>/submit
Authorization: Bearer <Firebase ID token>

{ "answers": [{ "questionId": "pd_1a2b3c4d", "answer": "Property of …" }] }
→ 200 { "success": true, "data": { "passed": false, "attemptsRemaining": 2, "verification": { … } } }
```

## Security and privacy notes
- Private verification answers exist only on the finder's `found_items` document; never in API responses, sessions or logs. **Configure Firestore security rules to deny all direct client access** to `found_items`, `verifications`, `matches`, `recoveries` and `agent_logs` (the backend uses the Admin SDK).
- Reports expose user ids but no email/phone; match/recovery responses contain no contact details.
- Never commit `.env` or `serviceAccountKey.json` (both git-ignored). Gemini output is validated and bounded; errors returned to clients are generic.
- AI and verification endpoints are rate-limited (in-memory, per user; use a shared store if you run multiple instances).

## Known limitations
- "Location proximity" compares location text, not coordinates (reports have no geodata).
- Report image URLs are not yet attached to reports, so Vision output is returned alongside the report rather than stored/used for matching.
- Match and recovery list endpoints paginate in memory after a participant query; fine for MVP volumes.
- Admin resolution of `DISPUTED` recoveries is not implemented.
