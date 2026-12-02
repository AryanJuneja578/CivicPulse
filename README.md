# CivicPulse

AI-assisted civic complaint management, routing, and geospatial analytics platform built with the MERN stack and a dedicated Python ML classification service.

**Live Deployment:** [https://civicpulse-main.onrender.com](https://civicpulse-main.onrender.com)

---

## Overview

CivicPulse enables citizens to report local civic issues (roads, water supply, electricity, drainage, sanitation, and public safety), attach photo evidence with AI-assisted drafting, track complaint progress in real time, and view priority-weighted issue heatmaps. Department officers and municipal administrators get dedicated dashboards for triage, routing, escalation management, resolution verification, and analytics.

## Key Features

- **Citizen Issue Reporting & Photo-Assisted Drafting**: Submit geo-tagged complaints with photo uploads; optional Google Gemini vision integration (`photoDraft.js`) generates editable complaint title, description, and subcategory suggestions.
- **Structured Category Taxonomy**: 5 top-level categories (`road`, `water`, `electricity`, `drainage`, `other`) mapped to 27 granular subcategories (`backend/constants/categoryTaxonomy.js`).
- **ML Category Triage & Priority Scoring**:
  - FastAPI ML service (`ml-service/`) for category prediction with confidence thresholding and `manual_review` fallback.
  - Rule-based AI priority & urgency scoring (`aiPriorityService.js`) and background triage worker.
- **Duplicate Detection**: Geospatial radius, time window, and text similarity checks (`duplicateService.js`) to flag potential duplicate reports.
- **Interactive Map & Heatmap**: Public complaint map and priority-weighted heatmap built with Mapbox GL JS / Leaflet.
- **Role-Based Portals**:
  - **Citizen** (`citizen`): Report issues, track complaints (`TrackComplaint`), manage personal complaints, receive notifications, and submit feedback.
  - **Department Officer** (`department_officer`): Department dashboard, assigned complaint handling, resolution proof uploads, and analytics.
  - **Admin** (`admin`): System-wide complaint oversight, user & department management, escalation center, feedback review, and analytics.
- **Authentication & Verification**: JWT cookie/token authentication, role-based access control, and Brevo SMTP email support for OTP and password resets.

## Tech Stack

- **Frontend**: React 19, Vite, React Router, Axios, Mapbox GL JS, Leaflet / React Leaflet, Recharts, Lucide React, React Hot Toast
- **Backend**: Node.js 22, Express 5, MongoDB & Mongoose, JWT, bcryptjs, Multer, Cloudinary, Nodemailer (Brevo SMTP)
- **ML Service**: Python, FastAPI / Uvicorn, scikit-learn / joblib
- **Deployment**: Render ([https://civicpulse-main.onrender.com](https://civicpulse-main.onrender.com))

## Project Structure

```text
Civic_Pulse_project/
├── backend/         # Express API, MongoDB models, services, seeders, and tests
├── frontend/        # React + Vite web application
├── ml-service/      # Python FastAPI category classification service
├── Journal/         # Project development journals
├── package.json     # Root build, start, and dev orchestration scripts
└── LICENSE          # MIT License
```

## Getting Started

### Prerequisites

- Node.js `22.x`
- MongoDB instance (local or MongoDB Atlas)
- Python 3.10+ (optional, for running `ml-service`)

### 1. Install Dependencies

From the repository root:

```bash
npm run install-all
```

### 2. Configure Environment Variables

Create `backend/.env` with your configuration:

```env
PORT=8080
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/civicpulse
JWT_SECRET=your_private_jwt_secret
JWT_EXPIRE=7d
CLIENT_URL=http://localhost:5173

# Optional ML Service
ML_SERVICE_URL=http://127.0.0.1:8001
ML_SERVICE_TIMEOUT_MS=2500
ML_CATEGORY_CONFIDENCE_THRESHOLD=0.65

# Optional Gemini Photo-Drafting
GEMINI_API_KEY=your_gemini_api_key
GEMINI_VISION_MODEL=gemini-3.1-flash-lite

# Evidence Storage (Cloudinary, or set EVIDENCE_STORAGE=local in non-production)
EVIDENCE_STORAGE=local
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Email / OTP via Brevo SMTP
BREVO_HOST=
BREVO_PORT=587
BREVO_USER=
BREVO_PASS=
BREVO_FROM_EMAIL=
BREVO_FROM_NAME=CivicPulse
```

Create `frontend/.env` (see `frontend/.env.example`):

```env
VITE_MAPBOX_TOKEN=your_mapbox_public_token
```

### 3. Seed Initial Data (Optional)

```bash
npm run seed:departments --prefix backend
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=your_strong_password npm run seed:admin --prefix backend
```

### 4. Run Locally

Start the backend and frontend in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

- Frontend dev server: `http://localhost:5173` (proxies `/api` requests to `http://127.0.0.1:8080`)
- Backend API health check: `GET http://127.0.0.1:8080/api/health`

To run the optional Python ML service (see [`ml-service/README.md`](ml-service/README.md)):

```bash
cd ml-service
python -m pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

### Production Build & Start

From the repository root:

```bash
npm run build
NODE_ENV=production npm start
```

In production mode, the Express server serves the built frontend from `frontend/dist`.

## Testing

Run backend tests:

```bash
npm test --prefix backend
```

Run frontend lint:

```bash
npm run lint --prefix frontend
```

## License

Licensed under the [MIT License](LICENSE).
