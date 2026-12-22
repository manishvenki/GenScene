<div align="center">

<img src="frontend/public/favicon.svg" alt="GenScene Logo" width="76" height="76" />

# GenScene

**From information to imagination.**

An AI-powered video creation and editing platform that transforms websites, documents, datasets, SOPs, and ideas into narrated, subtitled, presentation-ready MP4 videos using React, Node.js, FastAPI, Gemini, Groq, Whisper, Remotion, and FFmpeg.

[![CI](https://github.com/manishvenki/GenScene/actions/workflows/ci.yml/badge.svg)](https://github.com/manishvenki/GenScene/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-8057F5.svg)](LICENSE)

[Overview](#product-overview) • [Screenshots](#product-screenshots) • [Architecture](#application-architecture) • [Quick Start](#local-installation) • [Deployment](#vercel-deployment) • [API Overview](#api-overview)

</div>

---

## Table of Contents

- [Product Overview](#product-overview)
- [Key Capabilities](#key-capabilities)
- [Technology Stack](#technology-stack)
- [Product Screenshots](#product-screenshots)
- [Application Architecture](#application-architecture)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Local Installation](#local-installation)
- [Environment Setup](#environment-setup)
- [Provider Configuration](#provider-configuration)
- [Website Crawling & Document Processing](#website-crawling--document-processing)
- [Video Rendering Workflow](#video-rendering-workflow)
- [Local Development Commands](#local-development-commands)
- [Build & Testing](#build--testing)
- [Vercel Deployment](#vercel-deployment)
- [External Rendering Worker Deployment](#external-rendering-worker-deployment)
- [API Overview](#api-overview)
- [Security Considerations](#security-considerations)
- [Troubleshooting](#troubleshooting)
- [Known Limitations](#known-limitations)
- [License](#license)

---

## Product Overview

**GenScene** streamlines corporate, instructional, technical, and executive video production into one end-to-end studio. Rather than manually scripting, designing slides, recording narration, aligning captions, and encoding video in disconnected tools, GenScene connects:

1. **Multi-source ingestion** — Websites, PDF, DOCX, XLSX, CSV, PPTX, TXT, or direct prompts.
2. **Fact-grounded AI orchestration** — Google Gemini for structured script/storyboard generation and Groq for fast text inference and Whisper transcription.
3. **Interactive editing** — A 3-column video editor with a multitrack timeline, undo/redo, AI scene regeneration, and visual themes.
4. **Automated media production** — Neural TTS narration with retry/fallback logic, word-level synchronized subtitles (SRT, VTT, and burned-in captions), synthesized royalty-free ambient music, Remotion composition, and FFmpeg H.264/AAC encoding verified by FFprobe.

---

## Key Capabilities

| Studio / Module | Purpose |
| :--- | :--- |
| **Dashboard** | Real-time MongoDB project metrics, pipeline breakdown chart, AI token/call counters, storage usage, and recent exports |
| **Create Video** | Unified workflow launcher for every input mode |
| **Website to Video** | SSRF-protected crawler with `robots.txt` compliance, deduplication, editable AI summary, and storyboard generation |
| **Document to Video** | Extracts headings, tables, worksheets, speaker notes, and metrics from PDF, DOCX, XLSX, CSV, PPTX, and TXT |
| **AI Video Generator** | Topic-to-storyboard generator supporting 14 video categories, 3 aspect ratios, tones, durations, Gemini, and Groq |
| **Presentation Studio** | Animated Remotion slide decks across 5 visual themes (Midnight Purple, Electric Blue, Corporate Slate, Emerald Tech, Clean Executive) |
| **SOP Studio** | Step-by-step instructional videos preserving exact objectives, prerequisites, warnings, roles, and animated checklists |
| **Video Editor** | Preview player, timeline scrubber, add/edit/reorder/split/duplicate/delete scenes, undo/redo, AI regenerate, TTS synthesize, and MP4 render |
| **Voice Studio** | Honest availability listing for Edge Neural TTS, Piper (optional), Google Cloud TTS (optional), and ElevenLabs (optional) with live preview |
| **Subtitle Studio** | Groq Whisper / local Faster-Whisper transcription, interactive cue timing editor, and SRT/VTT export |
| **Media Library** | Folder-organized uploads and previews for images, logos, videos, and audio with usage-rights metadata |
| **Projects** | Searchable, filterable project management with full MongoDB persistence |
| **Export Center** | In-app MP4 preview, FFprobe verification summary, and downloads for MP4, SRT, VTT, and ZIP bundles |
| **Settings** | Default voice, resolution, FPS, theme preferences, and server-side health/configuration status (never exposes secrets) |

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS 3, Framer Motion, Recharts, Lucide Icons, React Router 7
- **Backend API & Render Engine**: Node.js 20, Express, TypeScript, Mongoose (MongoDB), Remotion 4, FFmpeg/FFprobe, Cheerio, `robots-parser`, JWT, bcryptjs, Helmet, Zod, Multer
- **AI & Document Microservice**: Python 3.12, FastAPI, Uvicorn, PyMuPDF, `python-docx`, `openpyxl`, `pandas`, `python-pptx`, `edge-tts`, `faster-whisper`, Google Gemini API, Groq API (`openai/gpt-oss-20b` & `whisper-large-v3-turbo`)
- **Infrastructure & QA**: MongoDB Atlas / Docker Compose, GitHub Actions CI, Vercel (Frontend SPA), Render Blueprint (persistent backend & AI workers), Playwright screenshot & E2E automation

---

## Product Screenshots

> All screenshots below were captured directly from the live running GenScene application via Playwright (`docs/screenshots/`).

### Authentication & Dashboard
| Sign In | Dashboard |
| :---: | :---: |
| ![Sign In](docs/screenshots/auth.png) | ![Dashboard](docs/screenshots/dashboard.png) |

### Creation Workflows
| Create Video | Website to Video |
| :---: | :---: |
| ![Create Video](docs/screenshots/create-video.png) | ![Website to Video](docs/screenshots/website-to-video.png) |

| Document to Video | AI Video Generator |
| :---: | :---: |
| ![Document to Video](docs/screenshots/document-to-video.png) | ![AI Video Generator](docs/screenshots/ai-video-generator.png) |

| Presentation Studio | SOP Studio |
| :---: | :---: |
| ![Presentation Studio](docs/screenshots/presentation-studio.png) | ![SOP Studio](docs/screenshots/sop-studio.png) |

### Editing, Voice, Subtitles & Library
| Video Editor | Voice Studio |
| :---: | :---: |
| ![Video Editor](docs/screenshots/video-editor.png) | ![Voice Studio](docs/screenshots/voice-studio.png) |

| Subtitle Studio | Media Library |
| :---: | :---: |
| ![Subtitle Studio](docs/screenshots/subtitle-studio.png) | ![Media Library](docs/screenshots/media-library.png) |

### Management, Exports & Settings
| Projects | Export Center |
| :---: | :---: |
| ![Projects](docs/screenshots/projects.png) | ![Export Center](docs/screenshots/export-center.png) |

| Settings |
| :---: |
| ![Settings](docs/screenshots/settings.png) |

---

## Application Architecture

```mermaid
flowchart LR
    U[Browser Client] --> V["Frontend (React + Vite)<br/>Hosted on Vercel / Local :5175"]
    V -->|"REST API + JWT<br/>(VITE_API_URL)"| B["Backend API & Worker<br/>(Express + TS + Remotion + FFmpeg) :5055"]
    B --> M[("MongoDB / Atlas<br/>14 Collections")]
    B --> S[("Persistent Storage<br/>uploads, audio, subtitles, exports")]
    B -->|"HTTP"| A["Python AI Service<br/>(FastAPI) :8055"]
    A --> G["Google Gemini API"]
    A --> Q["Groq API + Whisper"]
    A --> T["TTS Providers<br/>(Edge / Piper / Google / ElevenLabs)"]
    A --> W["Local Faster-Whisper"]
    B --> R["Remotion + FFmpeg<br/>H.264 + AAC + FFprobe"]
```

**Why this separation matters for production**: Standard serverless deployments (like Vercel Functions) are not suited for long-running FFmpeg/Remotion rendering or local persistent disk storage. GenScene therefore separates the **Vercel-hosted SPA frontend** from the **containerized backend render worker** and **Python FastAPI AI service** (`render.yaml` + `docker-compose.yml`).

---

## Project Structure

```text
GenScene/
├── frontend/                   # React + TypeScript + Vite SPA (Vercel target)
│   ├── public/                 # favicon.svg, robots.txt
│   ├── src/
│   │   ├── components/         # UI primitives, AppShell sidebar, SlidePreview
│   │   ├── context/            # AuthContext (JWT session)
│   │   ├── lib/                # API client (VITE_API_URL aware), formatting helpers
│   │   ├── pages/              # All 14 studio pages + AuthPage
│   │   └── types/              # Shared TypeScript interfaces
│   └── .env.example
├── backend/                    # Express + Mongoose + Remotion + FFmpeg server
│   ├── src/
│   │   ├── config/             # Env validation, MongoDB, storage guards
│   │   ├── middleware/         # JWT auth, SSRF guard, upload rules, rate limiter
│   │   ├── models/             # 14 Mongoose models (genscene_* collections)
│   │   ├── remotion/           # Programmatic video compositions, themes, SubtitleBar
│   │   ├── routes/             # REST endpoints for all studios & exports
│   │   └── services/           # AI client, crawler, subtitles, music, renderPipeline
│   ├── tests/                  # Node built-in test runner unit tests
│   └── .env.example
├── ai-service/                 # Python FastAPI AI & document extraction service
│   ├── services/               # PDF/DOCX/XLSX/CSV/PPTX, Gemini, Groq, Whisper, TTS
│   ├── tests/                  # pytest test suite
│   ├── main.py
│   ├── requirements.txt
│   └── .env.example
├── docs/screenshots/           # Genuine Playwright screenshots of all pages
├── samples/                    # Sample dataset generator & illustrative templates
├── scripts/                    # validate_env.py, capture_screenshots.py, e2e_verify.py
├── .github/workflows/ci.yml    # GitHub Actions CI pipeline
├── docker-compose.yml          # Local multi-container stack (+ MongoDB 7)
├── render.yaml                 # Render Blueprint for backend + AI service
├── vercel.json                 # Vercel SPA deployment configuration
├── run.bat / run.ps1           # Windows one-click local launchers
└── .env.example                # Root environment variable template
```

---

## Prerequisites

- **Node.js** `>= 20.x` and **npm** `>= 10.x`
- **Python** `>= 3.12` and `pip`
- **FFmpeg** & **FFprobe** available on `PATH`
- **MongoDB** (Atlas connection string or local Docker container)
- **API Keys**: Google Gemini API key and Groq API key (optional: Google Cloud TTS, ElevenLabs, Pexels, Unsplash)

---

## Local Installation

```bash
# 1. Clone the repository
git clone https://github.com/manishvenki/GenScene.git
cd GenScene

# 2. Copy the environment template and fill in your credentials
cp .env.example .env

# 3. Validate your environment safely (masks secrets)
python scripts/validate_env.py

# 4. Install dependencies for root, backend, frontend, and Python AI service
npm run install:all

# 5. (Optional) Regenerate sample templates
npm run samples:generate
```

---

## Environment Setup

Copy `.env.example` to `.env` (never commit `.env`!). Per-service templates are also provided in `frontend/.env.example`, `backend/.env.example`, and `ai-service/.env.example`.

| Variable | Service | Required | Description |
| :--- | :--- | :---: | :--- |
| `MONGODB_URI` | Backend | Yes | MongoDB Atlas or local MongoDB connection URI |
| `JWT_SECRET` | Backend | Yes | Cryptographically random secret (min 16 chars; 32+ recommended) |
| `BACKEND_PORT` / `API_PORT` | Backend | Yes | Express API port (default `5055`) |
| `FRONTEND_PORT` | Frontend | Yes | Vite dev server port (default `5175`) |
| `AI_SERVICE_PORT` | AI | Yes | FastAPI service port (default `8055`) |
| `FRONTEND_URL` | Backend | Yes | Allowed CORS origin(s), comma-separated (default `http://localhost:5175`) |
| `AI_SERVICE_URL` | Backend | Yes | FastAPI service base URL (default `http://localhost:8055`) |
| `STORAGE_PATH` | Backend / AI | Yes | Local persistent storage root (default `./storage`) |
| `GEMINI_API_KEY` | Backend / AI | Yes* | Google Gemini API key for scripts, storyboards, and summaries |
| `GEMINI_MODEL` | Backend / AI | No | Default: `gemini-3.5-flash-lite` |
| `GROQ_API_KEY` | Backend / AI | Yes* | Groq API key for fast inference & Whisper transcription |
| `GROQ_CHAT_MODEL` | Backend / AI | No | Default: `openai/gpt-oss-20b` |
| `GROQ_WHISPER_MODEL` | Backend / AI | No | Default: `whisper-large-v3-turbo` |
| `TTS_PROVIDER` | Backend / AI | No | Default: `edge` (`edge`, `piper`, `google`, `elevenlabs`) |
| `GOOGLE_TTS_API_KEY` | Backend / AI | No | Enables Google Cloud TTS voices when provided |
| `ELEVENLABS_API_KEY` | Backend / AI | No | Enables ElevenLabs voices when provided |
| `PIPER_VOICE_MODEL_PATH` | Backend / AI | No | Path to local Piper `.onnx` model for offline TTS |
| `PEXELS_API_KEY` / `UNSPLASH_ACCESS_KEY` | Backend | No | Optional stock media adapters |
| `VITE_API_URL` | Frontend | Prod | Public backend API base URL for Vercel builds (empty in local dev) |

> *The application builds and runs without AI keys, displaying honest unconfigured states where credentials are absent.*

---

## Provider Configuration

- **Google Gemini**: Used for website summaries, structured corporate/SOP storyboards, scene regeneration, and slide generation. Includes retries and strict JSON parsing.
- **Groq**: Used for fast text rewriting and `whisper-large-v3-turbo` speech-to-text transcription.
- **Faster-Whisper**: Local offline speech recognition engine (`faster-whisper`) for subtitle generation with word-level timestamps.
- **Text-to-Speech (TTS)**:
  - **Edge Neural TTS (`edge-tts`)**: Default active provider with 11 English/Hindi/Tamil neural voices, text sanitization, 3 retries/backoff, and automatic fallback across English neural voices to mitigate transient WebSocket `1006` drops.
  - **Piper Local ONNX**: Automatically enabled when `./models/en_US-lessac-medium.onnx` and the `piper` CLI/package are installed.
  - **Google Cloud TTS & ElevenLabs**: Automatically enabled when their API keys are supplied in `.env`.
- **MongoDB**: Stores 14 Mongoose collections prefixed with `genscene_*`.

---

## Website Crawling & Document Processing

- **Multi-Layer Website Intelligence Engine** (`ai-service/services/browser_extractor.py`, `backend/src/services/websitePipeline.ts`, `assetDownloader.ts`):
  - **Layer 1 — Real Browser Rendering (Playwright Chromium)**: Runs in an isolated worker subprocess (`--worker`) for Windows Uvicorn compatibility and clean memory cleanup. Progressively scrolls for lazy-loaded content, handles bounded Load More actions, gently dismisses cookie dialogs, detects anti-bot/CAPTCHA gates honestly (never bypasses them), and captures page screenshots.
  - **Layer 2 — Structured Data Extraction**: Parses JSON-LD / Schema.org (`Product`, `ItemList`, `CollectionPage`, `BreadcrumbList`, `Organization`), Open Graph, Twitter Cards, and canonical URLs.
  - **Layer 3 — Generic Semantic DOM Extraction**: Zero site-specific hardcoded selectors. Extracts headings, paragraphs, tables, promotional banners, visible item counts (e.g., `"274 items found"`), contact details, and repeated product cards (merging current prices, strikethrough original prices, discounts, SKUs, and availability).
  - **Layer 4 — Safe Visual Asset Caching**: Downloads and caches eligible product photos, logos, and banners under `storage/assets/website-cache/` with SSRF validation, redirect revalidation, MIME checks, 5 MB cap, and SHA-256 deduplication.
  - **Layer 5 — AI Classification & Product Showcase Scenes**: Classifies site type (`ecommerce`, `corporate`, `saas`, `catalogue`, `education`, `healthcare`, `services`, `news`, `other`), separates **Extracted Facts** from **AI Interpretations**, and renders real **`product-showcase`** Remotion scenes displaying the **actual cached product photographs, verified prices, discounts, availability, and source attribution**.
  - **SSRF & Policy Guards**: Allows only `http://`/`https://`, blocks `localhost`, private IPv4/IPv6, link-local/metadata endpoints, revalidates DNS on redirects, respects `robots.txt` + `Crawl-Delay`, and enforces 2 MB HTML limits.

### Real E-Commerce Video Output Preview
Captured directly from a real `1920×1080` MP4 rendered from `https://www.fastrack.in/shop/accessories?lang=en_IN` (zero hardcoded selectors, zero stock photo substitutes):

![Fastrack Product Showcase Frame](docs/screenshots/fastrack-product-frame.jpg)

- **Document Extractor (`PyMuPDF`, `python-docx`, `openpyxl`, `pandas`, `python-pptx`)**:
  - Preserves page structure, headings, tables, worksheets, numeric column metrics, and PowerPoint speaker notes.
  - Flags SOP-like DOCX files automatically and recommends slide/chart layouts.
  - Extracts strictly what exists in the uploaded file without inventing statistics.

---

## Video Rendering Workflow

1. Validate storyboard scenes from MongoDB and detect safe CPU/RAM-aware concurrency plus available FFmpeg encoders (`GET /api/renders/capabilities`).
2. Synthesize narration per scene through a **bounded worker pool** with a **SHA-256 audio cache** (unchanged text/voice/rate/pitch skips TTS API calls completely).
3. Pad each clip in parallel with exact timing so FFmpeg audio and Remotion video stay synchronized.
4. Build word-level subtitle cues (global + per-scene local cues) and write `.srt` and `.vtt` files.
5. Concatenate narration and mix a **cached royalty-free ambient corporate music bed** with `loudnorm` loudness normalization.
6. Render only uncached scenes using a **single reused Remotion browser instance** (`openBrowser`) and a **SHA-256 per-scene incremental segment cache** (`storage/renders/scene-cache/`).
7. Assemble final MP4 via **FFmpeg stream-copy concat (`-c:v copy`) + single AAC audio mux** (`+faststart`), eliminating double H.264 re-encoding.
8. Verify output strictly with **FFprobe** (`h264`, `aac`, nonzero size, valid duration) **before** marking the job `completed`.

---

## Rendering Performance & Optimization

GenScene includes a hardware-aware, incrementally cached rendering pipeline (`backend/src/services/videoEncoder.ts`, `renderCache.ts`, `music.ts`, `renderPipeline.ts`).

### Encoding Profiles (All 1080p Capable)

| Profile | x264 Preset | CRF | Remotion Capture | Audio Bitrate | Recommended Use |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Fast** | `veryfast` | `26` | `jpeg` (`80`) | `128k` | Rapid previews and draft exports |
| **Balanced** *(default)* | `faster` | `22` | `jpeg` (`88`) | `192k` | Everyday professional exports |
| **High Quality** | `medium` | `19` | `png` | `192k` | Final production mastering |

### Hardware & Resource Adaptation
- Automatically probes `h264_nvenc`, `h264_qsv`, `h264_amf`, and `libx264` with a real 0.4s synthetic encode before use — never assumes GPU availability.
- Scales Remotion browser concurrency and FFmpeg thread count safely from actual CPU cores and free RAM (`1` worker when free RAM `< 1.8 GB`, up to `4` on high-memory machines).
- Uses throttled DB progress writes (every `2s` or `>= 5%` change) and prevents duplicate concurrent render jobs per project.

### Key Optimizations
- **Eliminated double H.264 re-encoding**: Final mux uses `-c:v copy` instead of re-encoding Remotion's H.264 output through `libx264 -preset medium`.
- **Single reused Chromium instance**: Uncached scenes share one `openBrowser("chrome")` instance instead of launching/closing Chromium per scene.
- **Per-scene incremental SHA-256 cache**: Editing 1 scene re-renders only that scene while reusing all unchanged cached segments. Cache keys include scene content, local subtitle cues, theme, resolution, FPS, CRF, and quality profile — stale scenes are never reused.
- **Content-hash TTS audio cache**: Identical `(text, provider, voice, rate, pitch)` reuses cached MP3 + word timestamps with zero API calls.
- **Cached ambient corporate music bed**: Pre-renders a 45s master bed once in `storage/audio/music-cache/` and loops/trims/fades in `< 0.2s`.
- **Automatic cleanup**: Per-job temp directories are deleted in `finally` while keeping reusable segment/audio caches intact.

### Measured Benchmark Results

Measured via `npx --prefix backend tsx backend/scripts/benchmark_render.ts` on identical **3-scene, 1920×1080, 24 FPS (12s / 288 frames)** Project63 scenes (`Intel Core i3-8145U`, 4 logical cores, `7.89 GB` RAM, `h264_qsv` detected, `libx264` used for Remotion segments):

| Metric | Baseline (Previous) | Optimized Balanced (Cold) | Optimized Balanced (1 Scene Edited) | Optimized Fast (Cold) |
| :--- | :---: | :---: | :---: | :---: |
| **Music Prep** | `0.89s` | `2.71s` *(one-time master)* | **`0.11s`** (`8.3×` faster) | **`0.19s`** (`4.6×` faster) |
| **Scene Rendering** | `57.73s` | **`40.48s`** (`-29.9%`) | **`11.95s`** (`-79.3%`, 2/3 cached) | **`32.42s`** (`-43.8%`) |
| **Mux & Encoding** | `7.62s` *(double x264)* | **`0.39s`** (`19.7×` faster) | **`0.38s`** (`20.2×` faster) | **`0.35s`** (`22.1×` faster) |
| **Total Render Time** | **`66.23s`** | **`43.57s`** (**`1.52×`, `-34.2%`**) | **`12.44s`** (**`5.32×`, `-81.2%`**) | **`32.96s`** (**`2.01×`, `-50.2%`**) |
| **Output Size** | `816 KB` | `1,049 KB` | `1,057 KB` | **`566 KB`** (`-30.6%`) |
| **FFprobe Streams** | `h264 1920×1080 + aac` | `h264 1920×1080 + aac` | `h264 1920×1080 + aac` | `h264 1920×1080 + aac` |

### Run the Benchmark Yourself

```bash
npx --prefix backend tsx backend/scripts/benchmark_render.ts
```

### Troubleshooting Slow Rendering
- Select **Fast (CRF 26)** in the Video Editor toolbar for rapid draft reviews; switch to **Balanced** or **High Quality** for final exports.
- Editing a single scene automatically hits the incremental cache so only the modified scene re-renders.
- Close memory-heavy apps on 8 GB machines so GenScene can safely raise Chromium concurrency from `1` to `2`.

---

## Local Development Commands

**Windows One-Click Launcher:**
```powershell
.\run.bat            # Double-click or run in PowerShell/CMD
.\run.ps1 -Rebuild   # Force backend TypeScript rebuild before starting
```

**Cross-Platform npm Scripts:**
```bash
npm run dev          # Starts API (:5055), AI Service (:8055), and Frontend (:5175)
npm run dev:frontend # Vite dev server on http://localhost:5175
npm run dev:backend  # Express API on http://localhost:5055
npm run dev:ai       # FastAPI AI service on http://localhost:8055
```

**Docker Compose (includes local MongoDB 7):**
```bash
docker compose up --build
```

---

## Build & Testing

```bash
# Production builds
npm run build:frontend   # tsc -b && vite build -> frontend/dist
npm run build:backend    # tsc -p tsconfig.json -> backend/dist

# Automated unit tests
npm run test:backend     # SSRF guard, storage traversal guard, SRT/VTT, FFmpeg/FFprobe
npm run test:ai          # FastAPI health, honest TTS availability, document extraction, path guard
npm test                 # Runs both suites

# Optional live integration scripts (requires running servers & .env keys)
python scripts/validate_env.py
python scripts/test_tts_resilience.py
python scripts/e2e_verify.py
python scripts/capture_screenshots.py
```

---

## Vercel Deployment

The React/Vite frontend is configured for zero-friction Vercel deployment via [vercel.json](vercel.json):

- **Framework Preset**: `vite`
- **Install Command**: `npm --prefix frontend install`
- **Build Command**: `npm --prefix frontend run build`
- **Output Directory**: `frontend/dist`
- **SPA Routing**: Rewrites non-asset routes to `/index.html` with security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

### Steps to Deploy Frontend on Vercel

1. Set the environment variable **`VITE_API_URL`** in Vercel Project Settings (Production & Preview) to your deployed backend URL (e.g., `https://genscene-backend.onrender.com`).
2. Deploy via Vercel CLI:
   ```bash
   vercel link
   vercel env add VITE_API_URL production
   vercel --prod
   ```
   Or import `https://github.com/manishvenki/GenScene` directly in the Vercel dashboard.

---

## External Rendering Worker Deployment

Because FFmpeg/Remotion rendering and Python AI/document processing require persistent containers and disk space, deploy `backend/` and `ai-service/` using the included [render.yaml](render.yaml) Blueprint (or any Docker host such as Render, Railway, Fly.io, or a VPS):

1. Deploy `genscene-ai-service` from `ai-service/Dockerfile` (`healthCheckPath: /health`).
2. Deploy `genscene-backend` from `backend/Dockerfile` with a persistent disk mounted at `/app/storage` (`healthCheckPath: /api/health`).
3. Set `FRONTEND_URL` on `genscene-backend` to your Vercel URL (for CORS).
4. Set `AI_SERVICE_URL` on `genscene-backend` to the internal/public URL of `genscene-ai-service`.
5. Set `VITE_API_URL` on Vercel to the public URL of `genscene-backend`.

---

## API Overview

All protected routes require `Authorization: Bearer <JWT>` (or `?token=<JWT>` for media/download links).

| Prefix | Highlights |
| :--- | :--- |
| `GET /api/health` | API & MongoDB connection health |
| `/api/auth` | `POST /register`, `POST /login`, `GET /me`, `PUT /profile` |
| `/api/dashboard` | `GET /stats` (real DB totals, AI usage, storage breakdown) |
| `/api/projects` | Full CRUD (`GET`, `POST`, `GET /:id`, `PUT /:id`, `DELETE /:id`) |
| `/api/documents` | `POST /upload`, `POST /load-sample`, `GET /:id/extracted`, `DELETE /:id` |
| `/api/websites` | `POST /scan` (SSRF-safe), `PUT /:id/overview`, `GET /` |
| `/api/generate` | `POST /storyboard` (Gemini/Groq), `POST /rewrite` (Groq) |
| `/api/scenes` | CRUD, `PUT /reorder`, `POST /:id/split`, `POST /:id/duplicate`, `POST /:id/regenerate`, `POST /:id/synthesize` |
| `/api/voices` | `GET /providers`, `POST /preview`, `GET /configs`, `POST /configs`, `GET /stream` |
| `/api/subtitles` | `GET/PUT /project/:projectId`, `POST /transcribe`, `GET /download/:id/:format` |
| `/api/media` | `GET /`, `POST /upload`, `GET /:id/file`, `DELETE /:id` |
| `/api/renders` | `POST /start`, `GET /:id`, `POST /:id/cancel`, `POST /:id/retry` |
| `/api/exports` | `GET /`, `GET /:id/stream`, `GET /:id/thumbnail`, `GET /:id/download/:type` (`mp4`/`srt`/`vtt`/`bundle`), `POST /:id/re-export`, `DELETE /:id` |
| `/api/settings` | `GET /`, `PUT /` (defaults + masked system provider status) |

---

## Security Considerations

- **No Secrets in Client Code**: API keys stay strictly inside backend/AI `.env` files; `frontend/.env.example` contains only `VITE_API_URL`.
- **Auth & Password Hashing**: Passwords hashed with `bcryptjs` (12 salt rounds); JWTs validated on every protected route.
- **SSRF Defense**: Crawler validates URL protocol, blocks loopback/private/metadata IPs, re-validates redirects, and respects `robots.txt`.
- **Upload & Path Safety**: File extension, MIME type, and size validation (`MAX_UPLOAD_SIZE_MB`); every disk read/write passes `safeResolveStoragePath()`.
- **HTTP Hardening**: Helmet headers, strict CORS origins, Zod request validation, and Express rate limiting.
- **CI Hygiene**: GitHub Actions checks that no `.env` secret files are committed.

---

## Troubleshooting

- **`ffmpeg` not recognized on Windows**: Close and reopen your terminal, or use `.\run.bat` which automatically refreshes `PATH` from the system registry.
- **Edge TTS WebSocket `1006` error**: GenScene automatically sanitizes text, retries 3 times with backoff, and falls back across healthy English neural voices. If a corporate firewall blocks Microsoft Edge TTS entirely, configure `GOOGLE_TTS_API_KEY`, `ELEVENLABS_API_KEY`, or a local Piper `.onnx` model.
- **Slow 1080p renders on CPU**: Choose `draft` quality or `24` FPS; CSS blur filters have already been replaced with GPU/CPU-friendly radial gradients.
- **MongoDB connection failure**: Verify your IP is allowlisted in MongoDB Atlas Network Access and confirm `MONGODB_URI` passes `python scripts/validate_env.py`.

---

## Known Limitations

- **Serverless rendering**: Vercel hosts the React/Vite frontend only; Remotion + FFmpeg rendering and Python FastAPI document/AI processing require a persistent Docker worker (`render.yaml` or `docker-compose.yml`).
- **Optional providers**: Piper local ONNX voice model (`./models/en_US-lessac-medium.onnx`), Google Cloud TTS, ElevenLabs, Pexels, and Unsplash require user-supplied assets/keys and honestly report as unconfigured until set.
- **Dependency advisory**: `backend` currently pins `multer@1.4.5-lts.2` (works with Express 4); upgrading to `multer@2.x` is recommended for future hardening.
- **Template sample notice**: `samples/project63_company_dataset.xlsx` contains illustrative company data for evaluation and must not be presented as verified business claims without confirmation.

---

## License

Released under the [MIT License](LICENSE).
