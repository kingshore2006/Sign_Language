# AI-Based Sign Language Recognition and Communication System

A complete FastAPI + React application that rebuilds an existing Keras Sequential CNN from `model.pkl`, recognizes static Sign Language MNIST letters, stores prediction history in SQLite, and provides analytics, reports, user management, and browser voice output.

## Supported model classes

The model supports exactly:

`A B C D E F G H I K L M N O P Q R S T U V W X Y`

J and Z are intentionally excluded.

## Windows setup

### 1. Backend

```bat
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python scripts\verify_model.py
python scripts\seed_admin.py
uvicorn app.main:app --reload --port 8000
```

Expected verification output:

```text
input_shape: (None, 28, 28, 1)
output_shape: (None, 24)
prediction_shape: (1, 24)
```

Before seeding or production use, copy `.env.example` to `.env` and replace all placeholder values.

### 2. Frontend

Open a second terminal:

```bat
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Production deployment and persistence

The production frontend is a static Vite PWA. `frontend/vercel.json` and `frontend/netlify.toml` configure SPA route fallback and ensure the service worker is checked for updates instead of being served stale. The PWA caches the static interface for offline reopening; it does not cache private API responses or run model inference offline.

### Vercel production URL

1. Deploy the FastAPI backend separately (for example, as a Render web service). Set its root directory to `sign-language-recognition/backend`, build command to `pip install -r requirements.txt`, and start command to `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
2. Attach a persistent disk to the backend and set `DATABASE_URL=sqlite:////var/data/sign_language.db`, `UPLOAD_DIR=/var/data/uploads`, and `CORS_ORIGINS=https://<your-vercel-project>.vercel.app`. Without persistent storage, hosted SQLite data and uploaded images can be lost when a service is recreated.
3. In the Vercel project settings, set `VITE_API_URL` to the backend's HTTPS origin and set `VITE_GOOGLE_CLIENT_ID` if Google sign-in is enabled. Add the final Vercel origin to the Google OAuth authorized JavaScript origins.
4. In PowerShell:

```powershell
cd 'E:\intern project\sign-language-recognition\frontend'
npm ci
npx vercel login
npx vercel
npx vercel --prod
```

Choose a Vercel project name during the first `vercel` setup. Vercel assigns a stable production domain such as `https://my-project.vercel.app`; production deploys continue using the same domain. A hosted URL cannot be guaranteed to remain available forever: the account, project, provider, DNS, backend, and storage must remain active.

### Netlify alternative

Connect the repository with `frontend` as the base directory and set `VITE_API_URL` / `VITE_GOOGLE_CLIENT_ID` in the Netlify site environment settings, then run:

```powershell
cd 'E:\intern project\sign-language-recognition\frontend'
npm ci
npm run build
npx netlify login
npx netlify init
npx netlify deploy --prod --dir=dist
```

The production domain assigned to the Netlify site remains the same across production deploys. The included `netlify.toml` publishes `dist` and falls back to `index.html` for React Router routes.

### Persistence and inference boundaries

- The authentication token, profile, recognition settings, active sentence, review queue, and up to 500 prediction summaries are kept in browser local storage. Browser storage is device/profile-specific and can be cleared by the user or browser policy; it is not a server backup.
- The production prediction database and image directory must use persistent backend storage. A stable frontend URL alone cannot preserve server-side data.
- The current Keras model accepts static 28×28 grayscale images. Camera use is explicit still-frame capture; only that frame is uploaded to the API. It is not a MediaPipe landmark model, continuous live classifier, or offline/client-side inference engine. The PWA caches the interface only.
- Recognition is experimental and must not be used as an authoritative or sole channel for safety-critical or operational decisions. Validate signs and sentences with a qualified human interpreter.

### Debug monitor

The Recognition console has a **Backend Monitor** switch that is off by default. When enabled, the frontend sends `X-Recognition-Monitor: true`; the FastAPI prediction route emits a bounded in-process event trace through `app/services/monitor_event_bus.py` and returns that trace with the prediction. The browser event bus batches monitor UI updates at a maximum of 30 per second. It logs metadata only, not captured image bytes. Landmark stage remains `N/A` because the shipped static CNN does not produce landmarks. The panel's oscilloscope, throughput display, and alert effects are diagnostic visualization, not additional recognition or accuracy signals.

The **Decorative HUD motion** setting controls the ambient background drift, camera sweep, pulsing corners, breathing status light, and confidence shimmer. Panel transitions and recognition-state feedback remain active. `prefers-reduced-motion` is honored by the global Framer Motion configuration and reduced-motion CSS.

### 3. Google sign-in setup

1. Create an OAuth 2.0 Web application in Google Cloud Console and configure the OAuth consent screen. If the app is in testing mode, add your Google account as a test user.
2. Add the exact origin you open in the browser as an authorized JavaScript origin, without a path. For example, use `http://localhost:5173` for Vite dev or `http://127.0.0.1:4173` for the local preview.
3. Set the same Web client ID as `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env`.
4. Ensure `CORS_ORIGINS` in `backend/.env` includes the browser origin (the local defaults are listed in `backend/.env.example`).
5. Start the backend and frontend, then restart Vite after changing its `VITE_` environment variable. Google sign-in verifies the Google credential on the backend; the demo-login endpoint is not used as a Google sign-in fallback.

The backend verifies Google's signed ID credential server-side and creates a standard `USER` account for a verified Google email used for the first time.

### 4. One-click startup

From the project root:

```bat
start_project.bat
```

This validates the model against the complete held-out dataset, starts separate backend and frontend terminals, and opens `http://127.0.0.1:5173/login`. The URL stays the same on this computer; the app is available while both terminals and this computer are running. For a public URL that works when this computer is off, deploy the frontend and backend to hosting.

## Speech output

Voice output uses the browser's `SpeechSynthesis` API. Test it through Profile → Test voice or Prediction → Speak Result. Speech availability depends on the browser and installed operating-system voices.

## Local visual assets

Add the following local assets; the application deliberately does not use external image URLs.

- `frontend/public/images/hero-sign.jpg` — dark-toned hand-sign hero photo.
- `frontend/public/images/letter-cards/<A-Y>.jpg` — 24 supported letter images. J and Z must not be created or used.
- `frontend/public/images/how-it-works/1.jpg`, `2.jpg`, `3.jpg`.
- `frontend/public/images/empty-states/history.svg`, `analytics.svg`, `predictions.svg`.

Generated fallback assets are included. Missing letter or illustration images automatically fall back to designed gradient tiles or illustrated SVGs.

## API verification

- Swagger: `http://localhost:8000/docs`
- Health: `http://localhost:8000/api/health`
- Register a user, then sign in and call `/api/auth/me`.
- A USER token calling `/api/admin/dashboard` must return 403.
- Upload a real 28×28 Sign Language MNIST image to `/api/predict`.
- User history and analytics always filter by the authenticated user ID.

## Reports

Authenticated history CSV/PDF endpoints return only that user's real database rows. Administrator endpoints require an ADMIN JWT and export all prediction records.
