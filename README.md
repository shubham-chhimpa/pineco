# Pineco 🌲 — AI-Powered Serverless GPU Orchestration

> Natural-language GPU provisioning with a prepaid UPI wallet. Describe the model you want to run — Pineco handles the rest.

---

## Quick Start (Docker Compose)

```bash
# 1. Clone and enter the project
cd pineco

# 2. Add your Gemini API key (all other keys optional — mocks are used if absent)
echo "GEMINI_API_KEY=your_key_here" >> .env

# 3. Start all services
docker compose up --build

# 4. Run migrations (first time only)
docker compose exec backend python manage.py migrate

# 5. Open the app
open http://localhost:5173
```

---

## Local Development (without Docker)

### Backend

```bash
cd backend
pip install -r requirements.txt

# Use SQLite for local dev
DATABASE_URL=sqlite:///./db.sqlite3 python3 manage.py migrate
DATABASE_URL=sqlite:///./db.sqlite3 python3 manage.py runserver
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# Opens at http://localhost:5173
```

---

## Architecture

```
pineco/
├── backend/                  # Django 4.2, plain JsonResponse (no DRF)
│   ├── pineco/               # Django project settings + urls
│   └── api/
│       ├── models.py         # User, Wallet, Transaction, Instance, ChatMessage
│       ├── views.py          # All API endpoints
│       ├── gemini_parser.py  # Gemini AI intent parser + fallback
│       ├── skypilot_mock.py  # Mock GPU provisioner (async thread)
│       └── pinelabs.py       # PineLabs payment integration
└── frontend/                 # React 18 + Vite + Tailwind CSS
    └── src/
        ├── pages/            # ChatPage, DashboardPage, WalletPage
        ├── components/       # WalletBar, LaunchCard, InstanceCard, TransactionList
        ├── context/          # WalletContext (polls every 5s)
        └── api.js            # Typed API client
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/chat/` | Send message → Gemini parses intent |
| GET | `/api/chat/history/` | Last 50 messages |
| POST | `/api/instances/launch/` | Launch GPU instance (deducts wallet) |
| GET | `/api/instances/` | All user instances |
| POST | `/api/instances/{id}/stop/` | Stop instance + refund unused |
| GET | `/api/wallet/` | Balance + last 20 transactions |
| POST | `/api/wallet/topup/initiate/` | Create PineLabs payment |
| POST | `/api/wallet/topup/callback/` | PineLabs webhook |
| POST | `/api/wallet/topup/simulate/` | ⚡ Demo: direct credit |

---

## GPU Pricing

| GPU | VRAM | Price |
|-----|------|-------|
| T4 | 16 GB | ₹15/hr |
| L4 | 24 GB | ₹40/hr |
| A100 | 40 GB | ₹120/hr |
| H100 | 80 GB | ₹280/hr |

---

## Environment Variables

```env
GEMINI_API_KEY=        # Required for AI parsing (fallback works without it)
PINELABS_API_KEY=      # Optional — mock QR used if absent
PINELABS_MID=
PINELABS_SECRET=
HF_TOKEN=             # Optional — HuggingFace model metadata
```

---

## Demo Flow (Hackathon Pitch)

1. **Open** `http://localhost:5173` — wallet shows ₹0
2. **Top up** — click wallet → "Simulate ₹500" → balance updates instantly
3. **Chat** — type *"Run Llama 2 7B for 1 hour"*
4. **Review LaunchCard** — model, GPU (T4), cost (₹15), SkyPilot command
5. **Confirm & Launch** — wallet drops ₹15, instance appears as PROVISIONING
6. **Auto-updates to RUNNING** in ~3 seconds (Dashboard polls every 3s)
7. **Stop instance** → unused balance refunded
