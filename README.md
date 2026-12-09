# Choreograph AI

**One chat box, eight AI specialists.** Type a request in plain English and Choreograph AI sends it to the right specialist. It answers questions, writes code, searches the web, draws images, builds PDFs and slide decks, and reads files you upload.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-agents-1C3C3C)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-vector%20search-DC244C)
![AWS](https://img.shields.io/badge/AWS-ECS%20%7C%20ECR%20%7C%20S3%20%7C%20CloudFront-FF9900?logo=amazonaws&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)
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
| **Deployment** | Docker containers on AWS ECS Fargate behind a load balancer, website on S3 + CloudFront, released by GitHub Actions on every push |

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
    AG --> AI["AI models, Tavily, S3, Qdrant"]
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
- **Sessions that really end.** Sessions live in Redis, so signing out ends them on the server immediately. Redis itself requires a password.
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
| Speed | Redis | Sessions, request limits and recent conversation memory |
| PDF search | Qdrant | Finds text by meaning, not only exact words |
| Files | AWS S3 | Private storage with temporary download links |
| Sign-in | Firebase Auth | Google handles passwords; the app never stores one |
| Payments | Razorpay | Indian rupee payments; card details never reach the app |
| Hosting | Docker, AWS ECR, ECS Fargate, ALB, ElastiCache, S3, CloudFront | Each service scales and restarts on its own, with no servers to manage |
| CI/CD | GitHub Actions | Lint, build five images, redeploy and publish the website on every push to `main` |

The [architecture guide](docs/ARCHITECTURE.md) explains each decision, with the alternatives considered and the downsides accepted.

## Project structure

```text
choreograph-ai/
├── .github/workflows/      Deploy pipeline (GitHub Actions)
├── client/                 React app
│   └── src/
│       ├── components/     Chat, sidebar, code panel, billing
│       ├── features/       One file per backend request
│       ├── pages/          Login, home, not found
│       └── redux/          Shared data: user, conversations, messages
├── server/
│   ├── gateway/            Single entry point for the browser (each part has a Dockerfile)
│   ├── shared/             Redis connection and login check
│   ├── services/
│   │   ├── auth/           Users, sessions, credits, plans
│   │   ├── chat/           Conversations and messages
│   │   ├── agent/          Router and AI agents
│   │   ├── billing/        Razorpay payments
│   │   └── lib/            Plans, prices, limits and AI instructions
│   ├── docker-compose.yml  Redis for local development
│   └── .dockerignore       Keeps node_modules and .env out of images
└── docs/                   Architecture, flows, API, RAG, deployment, known issues
```

## Run it locally

**You need:** Node.js 22.12 or newer, Docker, MongoDB and Qdrant. You also need a Firebase project and keys for Groq, OpenRouter, Google AI, Tavily, AWS S3 and Razorpay.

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

Copy each `.env.example` to `.env` in the same folder and fill in the values. There is one in `client`, `server`, `server/gateway` and each service.

- `REDIS_PASSWORD` in `server/.env` sets the Redis password. Put the same password in every `REDIS_URL`. When the services run with npm, use the host `localhost`: `redis://:<password>@localhost:6379`.
- `INTERNAL_SERVICE_SECRET` must be the same in the auth, agent and billing services.
- `QDRANT_URL` is needed by the agent and chat services.
- Add `VITE_RAZORPAY_KEY_ID` to `client/.env` to open the payment window.
- **Add your own Firebase service account key.** The repo doesn't include one, and the auth service won't start without it. In the [Firebase console](https://console.firebase.google.com/), open your project, go to **Project settings → Service accounts → Generate new private key**, and save the downloaded file as `server/services/auth/serviceAccountKey.json`. Git ignores this file. Never commit it.
- Point the website at the same Firebase project. Put its web API key in `VITE_FIREBASE_API_KEY` in `client/.env`. Then replace the other values in `firebaseConfig` in `client/src/utils/firebase.js` (`authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) with the ones from **Project settings → General → Your apps**. Also turn on **Google** under **Authentication → Sign-in method**.

**3. Start Redis and Qdrant**

```bash
docker compose -f server/docker-compose.yml up -d
docker run -d -p 6333:6333 qdrant/qdrant
```

**4. Start the app**

```bash
npm --prefix server run dev   # gateway and all four services
npm --prefix client run dev   # the website
```

Open `http://localhost:5173`.

## Deployment

```mermaid
flowchart LR
    U["Browser"] --> F["CloudFront + S3: React app"]
    U --> CF["CloudFront: HTTPS"] --> ALB["Load balancer"]
    ALB --> G["Gateway"]
    subgraph ECS["AWS ECS Fargate"]
      G --> S["Auth, Chat, Agent, Billing"]
    end
    S --> R[("ElastiCache Redis")]
```

- **Backend:** each of the five backend parts is a Docker image in **ECR**, run as its own **ECS Fargate** service. The services find each other by name with ECS Service Connect (`http://auth:8001`). Only the gateway is reachable from the load balancer; firewall rules keep the other four private.
- **Frontend:** the Vite build is stored in **S3** and served by **CloudFront**. A second CloudFront distribution gives the backend an HTTPS address.
- **CI/CD:** every push to `main` runs [`deploy.yml`](.github/workflows/deploy.yml). It lints, then builds and pushes the five images in parallel and redeploys each ECS service, waiting until each is healthy. Finally it builds the website, uploads it to S3 and clears the CloudFront cache.

The [deployment guide](docs/DEPLOYMENT.md) covers the full AWS setup, where every setting lives, and common problems.

## Status

All main features work end to end, including credits, payments, plan expiry, uploads and PDF follow-up questions. The project is still in development. Replies arrive all at once rather than word by word, there are no automated tests yet, and two security gaps between services remain open.

The [known issues](docs/ISSUES.md) page lists each open gap with its cause and planned fix, along with the problems already solved.

## Documentation

1. [Architecture](docs/ARCHITECTURE.md): the parts of the system, the design decisions and a glossary.
2. [Flows](docs/FLOW.md): what happens, step by step, when a user does something.
3. [API](docs/API.md): the requests the backend accepts.
4. [PDF RAG](docs/RAG.md): chunking, embeddings, vector search and retrieval, with an improvement plan.
5. [Deployment](docs/DEPLOYMENT.md): Docker, AWS (ECR, ECS, ALB, ElastiCache, S3, CloudFront) and the CI/CD pipeline.
6. [Known issues](docs/ISSUES.md): open gaps, recent fixes and planned improvements.
