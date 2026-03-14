# Pineco — AI-Powered Serverless GPU Orchestration Platform
## Product Requirements Document (Hackathon Edition)

---

## 1. Overview

### 1.1 Product Summary
Pineco is a natural-language-first GPU cloud platform where users describe the AI model they want to run, and Pineco provisions the right instance automatically. Billing is prepaid via UPI wallet — no credit cards, no surprise monthly bills.

### 1.2 Problem Statement
GPU cloud platforms require deep infrastructure knowledge (instance types, VRAM requirements, CUDA compatibility) and charge post-usage, creating friction for Indian developers and students who want to experiment with AI models.

### 1.3 Solution
- Chat interface to describe your workload in plain English
- AI agent parses model + GPU requirements automatically
- Prepaid UPI wallet — top up before you run, never get billed more than you have
- One-click provisioning via SkyPilot SDK

### 1.4 Demo Story (Hackathon Pitch Flow)
1. User opens Pineco and sees their wallet balance (₹0)
2. User clicks "Add ₹500" → PineLabs UPI QR appears → payment succeeds → wallet shows ₹500
3. User types: *"I want to run Llama 2 7B for 2 hours"*
4. AI responds with a launch card: model confirmed, GPU recommended (T4), cost estimate (₹30), SkyPilot command shown
5. User clicks "Confirm & Launch" → wallet deducts ₹30 → instance appears as RUNNING with a mock IP
6. Dashboard shows the live instance + full transaction history

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Backend | Python 3.11, Django (no DRF — plain JsonResponse) |
| Database | PostgreSQL |
| AI Parser | Google Gemini API (gemini-2.0-flash or gemini-1.5-flash) |
| Model Metadata | HuggingFace Hub Python SDK |
| GPU Provisioning | SkyPilot SDK (mocked for hackathon) |
| AWS Mocking | LocalStack |
| Payments | PineLabs UPI API |
| Containerization | Docker Compose |

---

## 3. Phases

### Phase 1 — Core AI Provisioning Loop (MVP)
User chats → AI parses intent → instance launches (mocked) → instance shown in UI

### Phase 2 — PineLabs Prepaid Billing
UPI wallet top-up → balance management → cost deduction on launch

### Phase 3 — Dashboard
Running instances, past instances, transaction history, usage analytics

---

## 4. Data Models

### User
```
id               UUID, primary key
email            string, unique
name             string
created_at       datetime
```

### Wallet
```
id               UUID, primary key
user             OneToOne → User
balance_paise    integer (store in paise, display in ₹)
updated_at       datetime
```

### Transaction
```
id               UUID, primary key
wallet           ForeignKey → Wallet
type             enum: TOPUP | DEDUCTION
amount_paise     integer
description      string (e.g. "Launched llama-2-7b on T4")
pinelabs_ref     string, nullable (PineLabs payment reference)
status           enum: PENDING | SUCCESS | FAILED
created_at       datetime
```

### Instance
```
id               UUID, primary key
user             ForeignKey → User
model_name       string (e.g. meta-llama/Llama-2-7b-chat-hf)
gpu_type         enum: T4 | L4 | A100 | H100
cluster_name     string (e.g. pineco-llama-2-7b)
mock_ip          string (e.g. 34.142.88.21)
endpoint_url     string (e.g. http://{ip}:8000/v1)
cost_per_hr_paise integer
status           enum: PROVISIONING | RUNNING | STOPPED | FAILED
sky_command      text (the sky launch command shown to user)
launched_at      datetime
stopped_at       datetime, nullable
transaction      OneToOne → Transaction (the deduction)
```

### ChatMessage
```
id               UUID, primary key
user             ForeignKey → User
role             enum: USER | ASSISTANT
content          text
parsed_intent    JSON, nullable (stored when role=ASSISTANT)
created_at       datetime
```

---

## 5. API Endpoints

All endpoints return `application/json`. Authentication via Django session (single demo user for hackathon is acceptable).

### 5.1 Chat

**POST `/api/chat/`**
- Request: `{ "message": "Run Llama 2 7B for 2 hours" }`
- Calls Gemini API with system prompt to parse intent
- Optionally fetches model metadata from HuggingFace Hub
- Saves both user message and assistant response to ChatMessage
- Response:
```json
{
  "reply": "I'll set up Llama 2 7B on a T4 GPU for you. Here's what I found...",
  "intent": {
    "model_name": "meta-llama/Llama-2-7b-chat-hf",
    "gpu_type": "T4",
    "duration_hours": 2,
    "vram_required_gb": 14,
    "cost_inr": 30,
    "cost_paise": 3000,
    "sky_command": "sky launch -c pineco-llama2 serve-openai-api.yaml --gpus T4:1",
    "ready_to_launch": true
  }
}
```

**GET `/api/chat/history/`**
- Returns last 50 ChatMessages for the current user

### 5.2 Instances

**POST `/api/instances/launch/`**
- Request: `{ "model_name": "...", "gpu_type": "T4", "duration_hours": 2 }`
- Validates wallet balance >= estimated cost
- Calls mock SkyPilot provisioner
- Creates Instance record with status PROVISIONING then RUNNING
- Deducts wallet, creates Transaction
- Response: full Instance object

**GET `/api/instances/`**
- Returns all instances for current user, ordered by launched_at desc
- Includes status, mock_ip, cost_per_hr, duration, total_cost

**POST `/api/instances/{id}/stop/`**
- Sets status to STOPPED, sets stopped_at
- Calculates actual cost (min of estimated vs actual runtime)
- Refunds any unused balance

### 5.3 Wallet

**GET `/api/wallet/`**
- Returns: `{ "balance_inr": 470, "balance_paise": 47000, "transactions": [...last 20] }`

**POST `/api/wallet/topup/initiate/`**
- Request: `{ "amount_inr": 500 }`
- Calls PineLabs API to create payment order
- Creates Transaction with status PENDING
- Response: `{ "payment_url": "...", "qr_code_base64": "...", "transaction_id": "..." }`

**POST `/api/wallet/topup/callback/`**
- PineLabs webhook endpoint
- Validates signature/payload from PineLabs
- On SUCCESS: updates Transaction to SUCCESS, credits Wallet
- Response: `{ "status": "ok" }`

**POST `/api/wallet/topup/simulate/`** *(hackathon demo only)*
- Request: `{ "amount_inr": 500 }`
- Directly credits wallet without PineLabs call
- Used for judge demos when live UPI isn't feasible

---

## 6. AI Parser — Gemini System Prompt

Used in `/api/chat/` to parse user messages into structured provisioning intent.

```
You are Pineco's AI infrastructure assistant. 
Extract the user's intent from their message and respond in two parts:

1. A short, friendly reply (1-2 sentences) confirming what you understood.
2. A JSON block with the parsed intent.

GPU selection rules:
- Models < 7B params → T4 (14GB VRAM, ₹15/hr)
- Models 7B–13B → L4 (24GB VRAM, ₹40/hr)  
- Models 13B–70B → A100 (40GB VRAM, ₹120/hr)
- Models 70B+ or user requests H100 → H100 (80GB VRAM, ₹280/hr)

If the user specifies a GPU type explicitly, use that instead.
Duration defaults to 1 hour if not specified.

Respond ONLY in this format:
<reply>Your friendly reply here.</reply>
<intent>
{
  "model_name": "meta-llama/Llama-2-7b-chat-hf",
  "gpu_type": "T4",
  "duration_hours": 2,
  "vram_required_gb": 14,
  "cost_per_hr_inr": 15,
  "total_cost_inr": 30,
  "sky_command": "sky launch -c pineco-llama2 serve-openai-api.yaml --gpus T4:1",
  "ready_to_launch": true
}
</intent>

If the message is unclear or not about running a model, set ready_to_launch to false and omit the other fields.
```

---

## 7. SkyPilot Mock Implementation

For the hackathon, SkyPilot is mocked. The mock must:
- Accept model_name, gpu_type, duration_hours
- Sleep 2–3 seconds to simulate provisioning
- Return a realistic-looking cluster name and IP
- Log the equivalent `sky launch` command to console
- If LocalStack is running, also make a mock EC2 describe-instances call to show AWS integration

The actual `sky launch` command must be displayed verbatim in the UI as a code block — this demonstrates what would happen in production.

```
sky launch -c {cluster_name} serve-openai-api.yaml \
  --gpus {GPU_TYPE}:1 \
  --secret HF_TOKEN=$HF_TOKEN \
  --cloud aws
```

For LocalStack integration, use `--dry-run` flag equivalent in the mock and point boto3 to `http://localhost:4566`.

---

## 8. PineLabs Integration

### 8.1 Flow
1. User selects top-up amount (₹100 / ₹500 / ₹1000)
2. Frontend calls `/api/wallet/topup/initiate/`
3. Backend calls PineLabs create payment API
4. Frontend shows UPI QR code or deep link
5. User completes payment in their UPI app
6. PineLabs calls our callback webhook
7. Backend verifies, credits wallet, frontend polls and shows updated balance

### 8.2 PineLabs API Call (Initiate Payment)
```
POST https://api.pinelabs.com/v1/payments  (confirm actual endpoint from docs)
Headers: Authorization: Bearer {PINELABS_API_KEY}
Body:
{
  "merchant_id": "{PINELABS_MID}",
  "amount": {amount_paise},
  "currency": "INR",
  "payment_modes": ["UPI"],
  "callback_url": "https://{your_domain}/api/wallet/topup/callback/",
  "merchant_ref": "{transaction_id}"
}
```

### 8.3 Callback Validation
- Verify HMAC signature from PineLabs using shared secret
- Check `payment_status == "SUCCESS"` before crediting wallet
- Idempotent: check if transaction already credited before double-crediting

### 8.4 Hackathon Safety Net
Keep a `/api/wallet/topup/simulate/` endpoint that skips PineLabs entirely. Wire it to a "Simulate ₹500 Top-up" button visible only when `DEBUG=True`. This ensures the demo works even if PineLabs sandbox is flaky.

---

## 9. Frontend Pages & Components

### 9.1 Pages
| Route | Page | Description |
|---|---|---|
| `/` | Chat | Main chat interface, the entry point |
| `/dashboard` | Dashboard | Running instances + transaction history |
| `/wallet` | Wallet | Balance, top-up, transaction log |

### 9.2 Key Components

**ChatInterface**
- Message list (user bubbles right, AI bubbles left)
- LaunchCard component rendered inside AI bubble when intent is parsed
- LaunchCard shows: model name, GPU type, estimated cost, sky command (code block), "Confirm & Launch" button
- Input area with textarea + Send button

**LaunchCard**
- Displayed inside AI response when `ready_to_launch: true`
- Fields: Model, GPU, Duration, Cost estimate, SkyPilot command (syntax-highlighted)
- CTA: "Confirm & Launch" (disabled if insufficient balance, shows top-up prompt instead)

**WalletBar**
- Fixed top bar showing current balance in ₹
- Click to open quick top-up modal

**InstanceCard**
- Shows: cluster name, model, GPU, status badge (RUNNING=green, STOPPED=gray, PROVISIONING=amber)
- Mock IP with copy button
- OpenAI-compatible endpoint URL
- "Stop Instance" button
- Cost so far (running instances) or total cost (stopped)

**TransactionList**
- Table: date, description, type (TOPUP/DEDUCTION), amount, status badge

---

## 10. GPU Pricing Reference (for mock billing)

| GPU | VRAM | Price (₹/hr) | Best for |
|---|---|---|---|
| T4 | 16 GB | ₹15 | Models up to 7B |
| L4 | 24 GB | ₹40 | Models 7B–13B |
| A100 40GB | 40 GB | ₹120 | Models 13B–70B |
| H100 80GB | 80 GB | ₹280 | Models 70B+ |

---

## 11. Environment Variables

```
# Django
SECRET_KEY=
DEBUG=True
DATABASE_URL=postgres://pineco:pineco@db:5432/pineco

# Gemini
GEMINI_API_KEY=

# HuggingFace
HF_TOKEN=

# PineLabs
PINELABS_API_KEY=
PINELABS_MID=
PINELABS_SECRET=

# LocalStack
AWS_ENDPOINT_URL=http://localhost:4566
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_DEFAULT_REGION=ap-south-1
```

---

## 12. Docker Compose Services

```
services:
  db          — postgres:15
  backend     — Django on port 8000
  frontend    — Vite dev server on port 5173
  localstack  — localstack/localstack on port 4566
```

---

## 13. Out of Scope (Hackathon)

The following are explicitly NOT required for the hackathon demo:

- Real SkyPilot provisioning against actual cloud accounts
- User authentication / registration (single hardcoded demo user is fine)
- Real-time instance monitoring or logs
- Automatic instance shutdown on balance exhaustion
- Email/SMS notifications
- Multi-cloud support
- Rate limiting or abuse prevention
- HTTPS / production deployment

---

## 14. Hackathon 3-Hour Execution Plan

| Time | Milestone |
|---|---|
| 0:00–0:15 | Django project init, models, migrations, Docker Compose up |
| 0:15–0:35 | Vite + React + Tailwind scaffold, basic chat UI shell |
| 0:35–1:00 | `/api/chat/` endpoint with Gemini call + LaunchCard in frontend |
| 1:00–1:20 | Mock SkyPilot + `/api/instances/launch/` + connect to frontend |
| 1:20–1:40 | Wallet model + `/api/wallet/` + WalletBar in frontend |
| 1:40–2:10 | PineLabs top-up flow + callback + simulate button |
| 2:10–2:35 | Dashboard page (instances list + transaction history) |
| 2:35–2:50 | InstanceCard with stop button, cost calculation |
| 2:50–3:00 | README, demo script, smoke test full flow |

### Cut priority if time runs short
1. HuggingFace Hub metadata call → replace with hardcoded GPU lookup table
2. LocalStack wiring → just log the boto3 call, don't run LocalStack
3. Stop instance flow → show instances as permanently RUNNING
4. Dashboard analytics → plain transaction list is enough

### Must never cut
- PineLabs integration (it's a PineLabs hackathon — this is judged)
- The chat-to-launch flow (core demo loop)
- Wallet balance display (visible proof of prepaid model)
- "Simulate Payment" button (demo safety net)

---

## 15. Judging Demo Script

**Narration for judges (under 3 minutes):**

> "Most GPU clouds require a credit card and bill you at the end of the month. Pineco flips that — you top up first, like a mobile recharge, and only run what you can afford."

1. Show empty wallet → click "Add ₹500" → PineLabs UPI QR → payment completes → wallet updates to ₹500
2. Type: *"Run Llama 2 7B chat model for 1 hour"*
3. AI responds with launch card — highlight the auto-detected GPU (T4) and cost estimate (₹15)
4. Show the SkyPilot command — *"In production, this is the exact command that would run on real AWS infrastructure"*
5. Click "Confirm & Launch" — wallet drops to ₹485 — instance appears as RUNNING
6. Show dashboard — instance card with mock IP + OpenAI-compatible endpoint
7. Close with: *"Any Indian developer can now run production AI models with ₹100 and a UPI app"*