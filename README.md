# H_gph CGP Studio

Deterministic full-stack workspace for **Gazi Pollob Hussain's Contextual Generative Protocol (`H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP`)**, combining client-side Jacobi Hessian eigen-spectrum decomposition, RK4 differential trajectory solvers, Web Crypto AES-256-GCM end-to-end encryption, Firebase Auth & encrypted Firestore sync, Gemini Search Grounding (`gemini-4-hydrogen`), fast synthesis/translation (`gemini-3.1-flash-lite`), and multimodal cosine similarity matching (`gemini-embedding-2`).

## Repository Tree

```text
.
├── .env.example
├── .dockerignore
├── .github/
│   └── workflows/
│       └── ci.yml
├── .gitignore
├── .npmrc
├── Dockerfile
├── README.md
├── bun.lock
├── colab/
│   └── H_gph_CGP_Studio_Colab_Deploy.ipynb
├── eslint.config.mjs
├── firebase-applet-config.json
├── firebase-blueprint.json
├── firestore.rules
├── index.html
├── metadata.json
├── package.json
├── package-lock.json
├── public/
│   └── assets/aistudio/          # Companion Python CGP FastAPI & Pytest reference modules
├── scripts/
│   ├── colab-bootstrap.sh        # Auto-installs Node 22 (>=22.18.0), builds, verifies, and launches
│   ├── colab_launcher.py         # Zero-config Colab runner after `!git clone`
│   └── verify-repo.mjs           # Deterministic SHA-256 manifest & contract verifier
├── security_spec.md
├── server.ts                     # Express + Vite SSR/production Node 22 entry point (port 3000)
├── server/                       # Modular Backend Server
│   ├── config/
│   │   └── constants.ts          # Protocol constants, MIME/language/equation allowlists
│   ├── middleware/
│   │   └── errorHandler.ts       # API JSON parse & status error middleware
│   ├── routes/
│   │   └── cgpRoutes.ts          # /api/health, /api/cgp/execute, /api/cgp/translate, /api/cgp/match
│   └── services/
│       ├── gemini.ts             # GenAI client, grounding synthesis, translation, gemini-embedding-2
│       └── provenance.ts         # SHA-256 provenance hashing, URL validation, protocol headers
├── src/                          # Modular React 19 Frontend
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   ├── i18n/
│   │   └── translations.ts       # 7-language localization (en, bn, es, fr, de, ja, ar/RTL)
│   ├── lib/
│   │   ├── cgpEngine.ts          # Symmetrization, Jacobi eigenvalues, RK4 ODE solvers, JSON codec
│   │   ├── cloudVault.ts         # Firestore encrypted envelope sync
│   │   ├── e2ee.ts               # Web Crypto PBKDF2 (310k) + AES-256-GCM client-side E2EE
│   │   └── firebase.ts           # Firebase Auth & Firestore client initialization
│   └── components/
│       ├── CitationLogSidebar.tsx
│       ├── ErrorBoundary.tsx
│       ├── SearchMatchView.tsx   # Multimodal semantic search via gemini-embedding-2
│       ├── SecurityView.tsx
│       ├── SpectralView.tsx
│       ├── TrajectoryChart.tsx
│       ├── VaultView.tsx
│       └── WorkbenchView.tsx
├── tsconfig.json
└── vite.config.ts
```

## Google Colab Deployment

### Option 1 — Two-Line Clone & Auto-Run (Any Colab Notebook)

Paste and run this cell in Google Colab (add `GEMINI_API_KEY` in **Colab Secrets** if using live Gemini routes):

```python
!git clone https://github.com/primetechsecuritysolution-glitch/H_gph-CGP-Studio.git
%run H_gph-CGP-Studio/scripts/colab_launcher.py
```

### Option 2 — Direct Notebook Launch

Open `colab/H_gph_CGP_Studio_Colab_Deploy.ipynb` directly in Google Colab and click **Runtime → Run all**:

- Direct Colab link: `https://colab.research.google.com/github/primetechsecuritysolution-glitch/H_gph-CGP-Studio/blob/main/colab/H_gph_CGP_Studio_Colab_Deploy.ipynb`
- Automatically clones `https://github.com/primetechsecuritysolution-glitch/H_gph-CGP-Studio.git`, installs Node.js 22 LTS (`>=22.18.0`), runs `npm ci`, builds Vite, launches `node server.ts` on port `3000`, and opens the live app inside Colab.

### Option 3 — Pure Shell Bootstrap

```bash
!git clone https://github.com/primetechsecuritysolution-glitch/H_gph-CGP-Studio.git
!GEMINI_API_KEY="your-key" bash H_gph-CGP-Studio/scripts/colab-bootstrap.sh
```

## Deterministic Local & Container Commands

```bash
# 1. Deterministic dependency installation
npm ci

# 2. Typecheck, Firestore rules lint, and Vite production build
npm run lint
npx eslint firestore.rules
npm run build

# 3. Verify repository integrity and deterministic SHA-256 manifest
npm run verify

# 4. Run full-stack production server on port 3000
NODE_ENV=production PORT=3000 npm start

# Development server (Express + Vite middleware on port 3000)
npm run dev
```

Docker build and run:

```bash
docker build -t hgph-cgp-studio .
docker run -p 3000:3000 -e GEMINI_API_KEY="$GEMINI_API_KEY" hgph-cgp-studio
```

## Server API Endpoints

- `GET /api/health` — Protocol metadata and runtime key configuration check.
- `POST /api/cgp/execute` — Executes live Search Grounding (`gemini-4-hydrogen`), fast synthesis (`gemini-3.1-flash-lite`), or offline deterministic CGP mode with SHA-256 provenance headers.
- `POST /api/cgp/translate` — Translates analytical synthesis output across supported languages (`gemini-3.1-flash-lite`).
- `POST /api/cgp/match` — Computes multimodal embeddings (`gemini-embedding-2`) for text, images, and audio server-side and ranks candidates by cosine similarity.
