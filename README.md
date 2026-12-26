# CloudWise — Service-Model & Cloud Cost Advisor

## 1. Project Overview

- **Project Name:** CloudWise
- **Name:** Shivansh Srivastava
- **Roll Number:** `UPDATE_WITH_YOUR_ROLL_NO` *(also set in `ROLL_NO` env var for `/health`)*
- **Section:** `UPDATE_WITH_YOUR_SECTION` *(CSE 1 / CSE 2 / CSE 3 / CSE AIML / CSE DS)*
- **Problem Chosen:** Problem 2 · CloudWise (Fundamental Cloud Computing · 25VA302)
- **Summary (≤ 15 words):** Startup cloud advisor recommending service/deployment models, comparing costs, and simulating 24-hour elasticity.

---

## 2. System Parameters

Every system parameter and ABES Cloud rate card value is centralized in a **single config file**:
[`src/config/cloudwise.config.ts`](src/config/cloudwise.config.ts)

| Parameter | Value | Config Key |
| --- | --- | --- |
| Target utilisation | `70%` (`0.70`) per instance | `SYSTEM_PARAMETERS.targetUtilisation` |
| Minimum instances | `1`, at every hour | `SYSTEM_PARAMETERS.minInstances` |
| Scale-up delay | `1` hour (serves traffic from next hour) | `SYSTEM_PARAMETERS.scaleUpDelayHours` |
| Billing month | `30` days (`720` hours) | `SYSTEM_PARAMETERS.daysPerMonth` / `hoursPerMonth` |
| On-premise amortization | `36` months | `SYSTEM_PARAMETERS.onPremAmortizationMonths` |

Core scaling formula:

```text
instances_needed(hour) = max(1, ceiling(req_per_sec ÷ (instance_capacity × 0.70)))
```

All ABES Cloud fictional rate card values (`IaaS VM Small/Medium/Large`, `Reserved 40% off`, `PaaS ₹6/hr`, `SaaS ₹150/user/mo`, `On-premise ₹2,40,000 / 36 + ₹3,000/mo`, `Storage ₹2/GB-mo`, `Data transfer out ₹5/GB`) live in `ABES_RATE_CARD` in the same file.

---

## 3. Technical Architecture

![CloudWise Architecture Diagram](docs/architecture.svg)

*(A printable PNG export is also included at `docs/architecture.png` for submission upload.)*

| Layer | Technology & Host | Service Model | Why Chosen |
| --- | --- | --- | --- |
| **Frontend (UI)** | Next.js 15 App Router, React 19, Tailwind CSS, Recharts, jsPDF hosted on **Vercel Hobby** | **PaaS** | Managed builds, global HTTPS CDN, automatic Git deploys, zero server patching. |
| **Backend (API)** | Next.js Route Handlers (`/health`, `/api/estimate`, `/api/scenarios`, `/api/parse-workload`) on **Vercel Serverless Functions** | **PaaS (FaaS / Serverless)** | Stateless, scales to zero when idle, automatically bursts on concurrent requests. |
| **Database** | **Neon Free Postgres** (`@neondatabase/serverless`) storing `scenarios` (`JSONB` inputs & estimates) | **PaaS / DBaaS** | Persistent serverless PostgreSQL with scale-to-zero and no credit card required. |
| **Object Storage** | Not required (PDF reports are generated client-side with `jsPDF`) | — | Keeps deployment zero-cost and strictly stateless. |
| **Source Code & CI/CD** | **GitHub** public repository connected to Vercel | **SaaS** | Version control, commit history tracking, and automated CI/CD deploys. |
| **Optional AI Parser** | **Hugging Face Inference API** (free tier) with deterministic rule-based fallback | **SaaS / API** | Allows plain-English workload auto-fill without requiring a paid key or card. |

**Stateless design:** Nothing is stored in server memory or local disk. Restarts and redeployments lose zero data; all saved scenarios persist in Neon Postgres. No secrets are committed to Git.

---

## 4. Proof of Zero Cost

| Service | Free Tier Plan Used | Card Required? | Paid Plan Started? |
| --- | --- | --- | --- |
| **Vercel Hobby** | Personal non-commercial (~100 GB bandwidth, 100 GB-hrs functions/mo) | No | No |
| **Neon Free Postgres** | 1 GB storage, 100 compute-hours, scale-to-zero, no expiry | No | No |
| **GitHub Free** | Public repository hosting & integration | No | No |
| **Hugging Face Inference API** *(optional)* | Free community tier for natural-language workload parsing | No | No |

> **Confirmation:** No credit or debit card was entered on any platform, and no paid or pay-as-you-go plan was started.

---

## 5. Scaling to 800 Users

If all **800 students** open CloudWise simultaneously:

1. **What happens right away:** Static pages and assets are served from Vercel's global CDN edge with minimal latency. Dynamic API calls (`POST /api/estimate` and `GET /api/scenarios`) invoke stateless Vercel Serverless Functions.
2. **What fails first:**
   - **Neon Free Postgres cold start / connection bursts:** When idle for 5 minutes, Neon scales to zero; the first query after wake takes ~0.5–1.5s, and 800 simultaneous writes could briefly queue against Postgres compute-unit/concurrency limits.
   - **Optional Hugging Face free API rate limit:** If 800 users call `POST /api/parse-workload` together, the free external endpoint will return HTTP `429` or timeout.
   - **Vercel Hobby function concurrency:** Spikes may introduce slightly higher cold-start latency while new function instances initialize.
3. **How elasticity handles it:**
   - **Serverless compute:** Vercel auto-scales serverless function instances horizontally to absorb concurrent requests, then scales back to zero when traffic subsides.
   - **Stateless DB access:** `@neondatabase/serverless` connects over HTTPS/fetch rather than exhausting traditional TCP connection pools.
   - **Graceful degradation:** If Hugging Face rate-limits requests, `/api/parse-workload` automatically falls back to the instant local rule-based parser so users are never blocked.
   - **Client-side PDF & live previews:** PDF generation (`jsPDF`) runs entirely in each user's browser, offloading CPU from the backend.

---

## 6. Setup and API

### Run Locally

```bash
git clone https://github.com/Shivansh1067/cloudwise.git
cd cloudwise
npm install
cp .env.example .env.local
# Fill in ROLL_NO and DATABASE_URL (Neon Postgres)
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables (`.env.example`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `ROLL_NO` | Yes | University roll number returned by `GET /health` |
| `GIT_COMMIT_SHA` | No | Optional commit SHA override (`VERCEL_GIT_COMMIT_SHA` is auto-detected) |
| `DATABASE_URL` | Yes (for save/compare) | Neon Free Postgres connection string |
| `HF_API_TOKEN` | No | Optional free Hugging Face API token for plain-English workload parser |
| `HF_MODEL` | No | Optional Hugging Face model ID override |

### API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Mandatory health check returning `{ "roll_no", "problem": 2, "commit" }` |
| `POST` | `/api/estimate` | Computes recommendation, 30-day costs, 24h elasticity simulation, mixed plan, and break-even analysis |
| `GET` | `/api/estimate` | Returns endpoint documentation and sample request body |
| `GET` | `/api/scenarios` | Lists up to 50 saved scenarios from Neon Postgres |
| `POST` | `/api/scenarios` | Validates, estimates, and saves a scenario; returns shareable `id` |
| `GET` | `/api/scenarios/[id]` | Fetches a single saved scenario by ID |
| `DELETE` | `/api/scenarios/[id]` | Deletes a saved scenario by ID |
| `POST` | `/api/parse-workload` | Converts plain-English description to structured workload JSON |

#### Sample `POST /api/estimate` Request

```bash
curl -X POST https://<your-app>.vercel.app/api/estimate \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Food Delivery Startup",
    "users": 600,
    "hourlyTraffic": [45,25,15,10,10,18,35,65,90,110,150,260,390,360,210,130,145,220,370,460,430,310,180,90],
    "storageGb": 250,
    "dataOutGb": 1200,
    "needsOsControl": false,
    "dataOnCampus": false,
    "sharedCommunity": false,
    "preferredVmSize": "auto"
  }'
```

#### Response Structure (`200 OK`)

Returns JSON containing `input`, `systemParameters`, `trafficSummary`, `selectedVmSize`, `recommendation` (`serviceModel`, `deploymentModel`, rule IDs, reasons), `costComparison` (5 options with `computeMonthlyInr`, `storageMonthlyInr`, `transferMonthlyInr`, `totalMonthlyInr`), `elasticity` (`iaas`, `paas`, `iaasBySize` with hourly schedule, waste %, savings, and `slaBreachHours`), `mixedPlan`, and `breakEven`. Invalid inputs return `400 Bad Request` with clear validation messages.

---

## 7. Important Links

- **Live Deployed Frontend:** `UPDATE_WITH_VERCEL_URL`
- **Backend Health Endpoint:** `UPDATE_WITH_VERCEL_URL/health`
- **Public GitHub Repository:** `https://github.com/Shivansh1067/cloudwise`
- **Demo Video (2–3 min):** `UPDATE_WITH_YOUTUBE_OR_DRIVE_LINK`

---

## 8. Declaration

I declare that this project is my own individual work completed for the ABES Cloud Hackathon 2026 (Problem 2 · CloudWise), and I can explain every file, formula, and architectural decision in my codebase.

**AI Tools Used:**
- Used **Antigravity (AI coding assistant)** for scaffolding the Next.js app structure, drafting TypeScript calculation/UI components, generating the architecture diagram, and reviewing documentation. All formulas, config values, and architectural choices were verified against the official problem statement.
