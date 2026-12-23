# Choreograph AI

**One chat box, eight AI specialists.** Type a request in plain English and Choreograph AI sends it to the right specialist. It answers questions, writes code, searches the web, draws images, builds PDFs and slide decks, and reads files you upload.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-agents-1C3C3C)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Upstash%20Redis-00E9A3?logo=upstash&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-vector%20search-DC244C)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare%20R2-storage-F38020?logo=cloudflare&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-hosting-000000?logo=vercel&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-payments-0C2451?logo=razorpay&logoColor=white)

---

## At a glance

| | |
|---|---|
| **What it is** | A full-stack AI assistant with a router that picks the best agent for each request |
| **Size** | React website, an API gateway and 4 backend services, with 8 AI agents |
| **AI work** | LangGraph agent graph, PDF search with embeddings (RAG), image understanding, backup models |
| **Product features** | Google sign-in, saved conversations, a credit system, request limits and Razorpay payments |
| **Engineering focus** | Service design, security, safe handling of money, and clear failure behaviour |
| **Deployment** | Vercel for the website and the backend services, Upstash for Redis, Cloudflare R2 for files |

## The problem it solves

A normal chatbot sends every message to one AI model and returns text. That works for conversation, but not for *"make me a presentation"*, where the user wants a real file.

Choreograph AI puts a **router** in front of a team of **agents**. Each agent is built for one kind of job, with its own instructions, AI model and tools. For *"Make a presentation about solar energy"*:

1. The router recognises a presentation request and picks the PPT agent.
2. The agent asks an AI model for the slide content as structured data.
3. Normal code turns that data into a real PowerPoint file.
4. The file goes to cloud storage, and the user gets a download link in the chat.

## Features

| Agent | What the user gets | Credits |
|---|---|:---:|
| **Chat** | Answers, explanations and general conversation | 1 |
| **Coding** | Complete code files in a side panel, or help with existing code | 5 |
| **Search** | Answers based on live web results | 5 |
| **PDF** | A formatted PDF document to download | 7 |
| **PPT** | A PowerPoint presentation to download | 7 |
| **Image** | An AI-generated picture | 10 |
| **PDF RAG** | Answers taken from an uploaded PDF, with follow-up questions | 12 |
| **Vision** | A description or analysis of an uploaded image | 12 |

## Architecture

```mermaid
flowchart TD
    U["React app"] --> G["Gateway: login check and routing"]
    G --> A["Auth: users, sessions, credits, plans"]
    G --> C["Chat: conversations and messages"]
    G --> AG["Agent: router and 8 AI agents"]
    G --> B["Billing: Razorpay payments"]
    AG -->|"signed: deduct credits"| A
    B -->|"signed: upgrade plan"| A
    AG --> AI["AI models, Tavily, Cloudflare R2, Qdrant"]
    A --> M[("MongoDB")]
    C --> M
    B --> M
    G --> R[("Redis")]
    A --> R
    AG --> R
```

The browser talks only to the **gateway**, which checks the login and forwards each request. Each service owns one area of the product. Slow AI work therefore never holds up fast work such as loading old messages.

## Engineering highlights

- **Cost-aware routing.** Uploads are routed by simple rules. Only plain-text requests need an AI model to choose the agent, which saves time and money.
- **AI writes the content, code builds the file.** Models return structured JSON, and tested code creates the PDF or PowerPoint. The layout stays consistent every time.
- **Backup models.** Chat, coding and document agents switch to a second AI provider when the first one fails.
- **Charging only for answers.** A failing agent marks its result as failed, and the user is not charged for it.
- **Credit updates that cannot overspend.** The balance check and the deduction happen in one MongoDB operation, so two requests at the same moment cannot push a balance below zero.
- **Payments processed exactly once.** Only an unpaid order can move to "paid", so a repeated confirmation cannot add credits twice.
- **Signed requests between services.** Changes to credits and plans carry an HMAC-SHA256 signature that expires after 10 seconds.
- **Sessions that really end.** Sessions live in Redis, so signing out ends them on the server immediately. Redis itself is reached only over HTTPS with a secret token.
- **Large uploads without memory pressure.** The gateway passes file uploads straight through to the agent service, up to 20 MB per file.
- **Search data with a clear lifetime.** Each conversation has its own Qdrant collection. Follow-up questions reuse it, and deleting the conversation deletes it.
- **Plans with real end dates.** An expired paid plan returns to the free plan automatically.

## Tech stack

| Area | Technology | Why it was chosen |
|---|---|---|
| Website | React, Vite, Redux Toolkit, Tailwind CSS | Many parts of the screen share the same conversation data |
| Backend | Node.js, Express | One language across the project; good at waiting on many slow network calls |
| AI flow | LangGraph | The router and agents form a visible graph; a new agent is a new step |
| AI models | Groq, DeepSeek (OpenRouter), Gemini | Different models for different jobs, with backups |
| Data | MongoDB | Messages vary in shape: text, images, attachments, code files |
| Speed | Upstash Redis | Sessions, request limits and recent conversation memory |
| PDF search | Qdrant | Finds text by meaning, not only exact words |
| Files | Cloudflare R2 | Private storage with temporary download links |
| Sign-in | Firebase Auth | Google handles passwords; the app never stores one |
| Payments | Razorpay | Indian rupee payments; card details never reach the app |
| Hosting | Vercel | Runs the website and the services with no servers to manage |
| CI | GitHub Actions | Lints both parts and builds the website on every push to `main` and every pull request |

The [architecture guide](docs/ARCHITECTURE.md) explains each decision, with the alternatives considered and the downsides accepted.

## Project structure

```text
choreograph-ai/
├── .github/workflows/      Lint and build checks (GitHub Actions)
├── client/                 React app
│   └── src/
│       ├── components/     Chat, sidebar, code panel, billing
│       ├── features/       One file per backend request
│       ├── pages/          Login, home, not found
│       └── redux/          Shared data: user, conversations, messages
├── server/
│   ├── gateway/            Single entry point for the browser
│   ├── shared/             Redis connection and login check
│   └── services/
│       ├── auth/           Users, sessions, credits, plans
│       ├── chat/           Conversations and messages
│       ├── agent/          Router and AI agents
│       ├── billing/        Razorpay payments
│       └── lib/            Plans, prices, limits and AI instructions
└── docs/                   Architecture, flows, API, RAG, known issues
```

## Run it locally

**You need:** Node.js 22.12 or newer, MongoDB, a Qdrant database (Qdrant Cloud has a free tier) and an [Upstash](https://upstash.com) Redis database. You also need a Firebase project, a Cloudflare R2 bucket, and keys for Groq, OpenRouter, Google AI, Tavily and Razorpay.

**1. Install packages**

```bash
git clone https://github.com/vbv18/choreograph-ai.git
cd choreograph-ai

npm --prefix client install
npm --prefix server install
npm --prefix server/gateway install
npm --prefix server/services/auth install
npm --prefix server/services/chat install
npm --prefix server/services/agent install
npm --prefix server/services/billing install
```

**2. Add your settings**

There are two settings files: one for the website and one for the whole backend. Copy each `.env.example` to `.env` in the same folder and fill in the values.

| File | Used by |
|---|---|
| `client/.env` | The website. Vite puts these values in the public bundle, so it never holds a secret |
| `server/.env` | The gateway and all four services |

- `MONGO_URI` is the address of the MongoDB cluster, without a database name. Each service uses its own database: `choreograph-auth`, `choreograph-chat`, `choreograph-agent` and `choreograph-billing`.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` come from the **REST API** section of your database in the Upstash console.
- For the `R2_*` values, create a private bucket in the Cloudflare dashboard, then an R2 API token with **Object Read & Write** on it.
- Add `VITE_RAZORPAY_KEY_ID` to `client/.env` to open the payment window.
- **Add your own Firebase service account key.** The auth service won't start without it. In the [Firebase console](https://console.firebase.google.com/), open your project, go to **Project settings → Service accounts → Generate new private key**, and paste the whole JSON on one line, inside single quotes, as `FIREBASE_SERVICE_ACCOUNT` in `server/.env`. Never commit the key.
- Point the website at the same Firebase project. Put its web API key in `VITE_FIREBASE_API_KEY` in `client/.env`. Then replace the other values in `firebaseConfig` in `client/src/utils/firebase.js` (`authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) with the ones from **Project settings → General → Your apps**. Also turn on **Google** under **Authentication → Sign-in method**.

**3. Start the app**

```bash
npm --prefix server run dev   # gateway and all four services
npm --prefix client run dev   # the website
```

Open `http://localhost:5173`.

## Deployment

```mermaid
flowchart LR
    U["Browser"] --> V["One Vercel project, one domain"]
    V -->|"/api/v1/*"| G["Gateway"]
    V -->|"everything else"| W["React website"]
    G -->|"private bindings"| S["Auth, Chat, Agent, Billing"]
```

The website and all five backend parts are deployed as **one Vercel project** with the **Services** preset, set up in [`vercel.json`](vercel.json).

- **Only the website and the gateway are public.** The other four services have no public address. Vercel gives each caller a private URL through a service binding, such as `AUTH_SERVICE_URL`.
- **One domain.** The website and the API share it, so the login cookie is a normal same-site cookie.
- **One release.** All parts deploy and roll back together.

**Settings.** In **Project → Settings → Environment Variables**:

1. Add everything in `server/.env` except the "Local only" block. Mark secrets as **Sensitive**.
2. For `FIREBASE_SERVICE_ACCOUNT`, paste the JSON without the surrounding single quotes.
3. Add the values from `client/.env`, with `VITE_API_URL` set to `/api/v1`.
4. In Firebase, add the Vercel domain under **Authentication → Settings → Authorized domains**.

**Upload limit.** Vercel's free plan accepts requests up to 4.5 MB, which is less than the app's own 20 MB limit per file.

[`ci.yml`](.github/workflows/ci.yml) lints both parts and builds the website on every push to `main` and every pull request. Vercel's Git integration does the deploying, so the workflow has no deploy step.

## Status

All main features work end to end, including credits, payments, plan expiry, uploads and PDF follow-up questions. The project is still in development. Replies arrive all at once rather than word by word, there are no automated tests yet, and two security gaps between services remain open.

The [known issues](docs/ISSUES.md) page lists each open gap with its cause and planned fix, along with the problems already solved.

## Documentation

1. [Architecture](docs/ARCHITECTURE.md): the parts of the system, the design decisions and a glossary.
2. [Flows](docs/FLOW.md): what happens, step by step, when a user does something.
3. [API](docs/API.md): the requests the backend accepts.
4. [PDF RAG](docs/RAG.md): chunking, embeddings, vector search and retrieval, with an improvement plan.
5. [Known issues](docs/ISSUES.md): open gaps, recent fixes and planned improvements.
