# Architecture

This guide explains the parts of Choreograph AI, how they fit together and the reason behind each main decision. It assumes no earlier knowledge of the project. Technical words are explained in the [glossary](#glossary).

**On this page**

- [The big picture](#the-big-picture)
- [The parts of the system](#the-parts-of-the-system)
- [How the AI agents work](#how-the-ai-agents-work)
- [Where data is stored](#where-data-is-stored)
- [Security](#security)
- [Design decisions](#design-decisions)
- [How the system would grow](#how-the-system-would-grow)
- [Glossary](#glossary)

---

## The big picture

Choreograph AI is a web app made of a React website, one gateway and four backend services.

```mermaid
flowchart LR
    B["Browser"] --> G["Gateway :8000"]
    G --> A["Auth :8001"]
    G --> C["Chat :8002"]
    G --> AG["Agent :8003"]
    G --> P["Billing :8004"]
    AG -->|"save and read messages"| C
    AG -->|"deduct credits"| A
    P -->|"upgrade plan"| A
    C -->|"delete PDF data"| Q[("Qdrant")]
```

The services talk to each other with normal HTTP requests. A caller sends a request and waits for the answer. There is no message queue.

## The parts of the system

### Website (`client/`)

A single-page React app with three areas: the conversation list on the left, the chat in the middle and a panel for generated code on the right.

Data used by more than one area lives in a Redux store with three sections:

| Section | What it holds |
|---|---|
| `user` | Name, picture, plan and credits |
| `conversation` | The list of conversations and the one that is open |
| `message` | Messages, generated code and the loading state |

### Gateway (`server/gateway/`)

The only part of the backend the browser talks to. It does three things:

1. Checks the login cookie against Redis.
2. Adds the user's ID to the request in a header named `x-user-id`.
3. Forwards the request to the right service.

Services behind the gateway do not repeat the login check. They read the user ID from the header.

### Auth service (`server/services/auth/`)

Owns everything about a user: profile, login session, plan and credits. It is the only service that can change a credit balance. Before taking credits, it checks the plan's end date and returns an expired account to the free plan.

### Chat service (`server/services/chat/`)

Saves and loads conversations and messages. It contains no AI code, so old conversations still open when an AI provider is down. When a conversation is deleted, it also deletes that conversation's PDF data from Qdrant.

### Agent service (`server/services/agent/`)

The centre of the project. It chooses an agent, runs it, saves the result and asks the auth service to deduct credits. If the agent reports a failure, no credits are taken.

### Billing service (`server/services/billing/`)

Creates Razorpay orders and checks that a payment is genuine. It then sends a signed request asking the auth service to upgrade the plan. Each payment is processed only once.

### Shared code

`server/shared/` holds the Redis connection and login check. `server/services/lib/` holds plan prices, credit costs, request limits and the instructions given to each AI agent. Keeping these in one place means a price or limit is changed once.

---

## How the AI agents work

### The graph

LangGraph lets a program be described as steps joined by arrows. Every request starts at the router, goes to one agent, and then ends. Search is the exception: it collects web results and passes them to the chat agent, which writes the answer.

```mermaid
flowchart TD
    S(["Request"]) --> R{"Router"}
    R --> chat["Chat"]
    R --> coding["Coding"]
    R --> image["Image"]
    R --> pdf["PDF"]
    R --> ppt["PPT"]
    R --> rag["PDF RAG"]
    R --> vision["Vision"]
    R --> search["Search"]
    search --> chat
    chat --> E(["Reply"])
    coding --> E
    image --> E
    pdf --> E
    ppt --> E
    rag --> E
    vision --> E
```

All steps share one object called the **state**. It carries the user's request, uploaded files, search results and final reply from step to step. An agent that fails sets `failed: true` in the state, so the agent service knows not to charge for that reply.

### How the router decides

The router uses the cheapest method that works, in this order:

1. The user picked an agent by hand: use that one. An unknown agent name is refused with `400`.
2. A PDF is attached: use PDF RAG.
3. An image is attached: use Vision.
4. Otherwise, ask an AI model to reply with one word naming the best agent.
5. The answer is not a known agent: use Chat.

### What each agent does

| Agent | Steps |
|---|---|
| **Chat** | Loads the recent conversation, adds the new message and asks the model for a reply. |
| **Coding** | First decides whether the user wants new code or help with existing code. New code comes back as structured files for the code panel. Anything else gets a written answer. |
| **Search** | Searches the web with Tavily, then passes the results to Chat. Chat is told to answer only from those results. |
| **Image** | A model turns a short request into a detailed image description. Pollinations draws the picture, and Cloudflare R2 stores it. |
| **PDF** | A model writes the content as structured data. PDFKit builds the document, and Cloudflare R2 stores it. |
| **PPT** | A model writes the slides as structured data. PptxGenJS builds the file with a cover, content slides, a conclusion and a closing slide. Cloudflare R2 stores it. |
| **PDF RAG** | Reads the uploaded PDF, finds the parts related to the question and answers only from those parts. |
| **Vision** | Sends the uploaded image and the question together to a model that can see images. |

### How PDF RAG works

RAG stands for *retrieval-augmented generation*. In simple terms: find the useful text first, then let the AI answer using that text.

1. The text is taken out of the PDF.
2. It is cut into pieces of about 1,000 characters. Neighbouring pieces share 250 characters, so a sentence on the boundary is not lost.
3. Each piece is turned into an **embedding**, a list of numbers that represents its meaning.
4. The embeddings are saved in a Qdrant collection named `pdf-<conversationId>`. Each conversation has one collection.
5. The question is turned into an embedding too, and Qdrant returns the 5 closest pieces.
6. The model receives those pieces and the question. It is told to say so when the answer is not in the document.

Sending only the relevant pieces costs less than sending the whole document, and it works for documents too long to fit in one request.

A follow-up question in the same conversation can choose PDF RAG without uploading the file again, because the collection is reused. Deleting the conversation deletes the collection.

The [PDF RAG guide](RAG.md) covers each stage in depth, compares the alternatives and lists the planned improvements.

### Models and backups

| Used for | First choice | Backup |
|---|---|---|
| Routing, chat, code help | GPT-OSS 120B on Groq | Gemini Flash-Lite |
| PDF, PPT, PDF RAG | GPT-OSS 120B on Groq, temperature 0 | GPT-OSS 120B on Groq, temperature 0.4 |
| Writing new code | DeepSeek on OpenRouter | GPT-OSS 120B on Groq |
| Image descriptions, Vision | Gemini Flash-Lite | None |

Each model has a **temperature**, which controls how varied its answers are. The coding and document models use 0, because code and document content should be exact and stay close to the source. The main chat model uses 0.4, which gives more natural conversation while staying focused.

### Conversation memory

AI models do not remember earlier messages. The app has to send the conversation again each time.

Recent messages are kept in Redis for 24 hours, and each update trims the list to the latest 20. If they are not in Redis, the agent service loads them from the chat service and saves a copy. The limit keeps requests small and cheap. The downside is that the AI forgets the early part of a very long conversation, although the user can still see it.

---

## Where data is stored

### MongoDB: permanent data

| Collection | Owner | Contents |
|---|---|---|
| `users` | Auth | Name, email, picture, plan, credits, plan end date |
| `conversations` | Chat | Title and owner |
| `messages` | Chat | Text, sender, images, attachments and generated code |
| `payments` | Billing | Order, amount, plan and payment status |

Each service has its own database connection and reads only its own collections. When it needs other data, it asks the service that owns it. This lets one service change its storage without breaking the others.

Generated code is stored inside its message. The two are always shown together, so one read returns both.

### Redis: fast, temporary data

| Key | Contents | Kept for |
|---|---|---|
| `session-<id>` | The logged-in user's details | 7 days |
| `user-session-<userId>` | The user's latest session ID | No time limit |
| `rate:<userId>:<agent>` | Number of requests in the current minute | 60 seconds |
| `messages-<conversationId>` | Recent messages for the AI | 24 hours |

The second key makes it possible to find a user's session and refresh it when their credits change. Signing out deletes both keys. Otherwise, the next credit update would write the old session back.

Redis is hosted on Upstash. The services reach it over HTTPS with a secret token, so there is no Redis server to run and no open connection to manage.

### Other storage

- **Cloudflare R2** holds uploaded and generated files. The bucket can stay private, because users receive temporary links. Links to generated files last 24 hours; links to uploads last 7 days, the most R2 allows.
- **Qdrant** holds the embeddings of uploaded PDFs, one collection per conversation.

---

## Security

| Protection | How it works |
|---|---|
| **No passwords stored** | Users sign in with Google through Firebase. The auth service checks the proof of login with Firebase before creating a session. |
| **Protected cookie** | The cookie holds only a random ID. JavaScript on the page cannot read it (`HttpOnly`), and other websites cannot make the browser send it (`SameSite=Strict`). In production it should travel only over HTTPS. |
| **Trusted user ID** | The gateway sets the user ID from the session and replaces any value sent by the browser. |
| **Ownership checks** | Reading, renaming and deleting a conversation also checks that it belongs to the user. |
| **Signed internal requests** | Credit and payment changes between services carry a signature. Explained below. |
| **Real sign-out** | Signing out deletes the session in Redis, so a copied session ID stops working. |
| **Redis token** | Upstash refuses requests without the secret token, and all traffic to it is encrypted. |
| **Request limits** | Each user has a limit per minute for each agent. |
| **Payment checks** | The server recalculates Razorpay's signature with its secret key, so a fake "payment successful" message is rejected. |
| **Price set by the server** | The browser sends only a plan name. The server looks up the price, so a user cannot change it. |
| **Safe links** | Links and images in AI replies are shown only if they use `http` or `https`. |

### Signed internal requests

Credits are worth money, so the auth service must know that a request to change them really came from another service. The agent service signs credit deductions, and the billing service signs plan upgrades.

1. The services share the same secret.
2. The calling service combines the current time, the request data and the secret into a signature (HMAC-SHA256).
3. The auth service calculates the signature again and compares the two.
4. Requests more than 10 seconds old are refused, which limits how long a copied request could be reused.

If anyone changes the data, the signatures no longer match. The secret itself is never sent.

---

## Design decisions

Each decision lists the reason, the main alternative and the downside that was accepted.

### Separate services instead of one large backend

- **Reason:** AI requests can take many seconds, while loading a conversation should be almost instant. Separate services can be scaled, restarted and changed on their own.
- **Alternative:** One backend application. It would be simpler to run and a sensible choice for a very small product.
- **Downside:** More setup, more network calls, and a single user action can fail halfway through.

### A gateway in front of the services

- **Reason:** The login check is written once, and the browser needs only one address.
- **Alternative:** Let the browser call each service directly. Each one would then need its own login check and cross-site settings.
- **Downside:** If the gateway stops, the whole app stops. Running several copies solves this.

### Several specialist agents instead of one large prompt

- **Reason:** Short, focused instructions are easier to test and improve. Each agent can also have its own model, price and request limit.
- **Alternative:** One model with every instruction and tool. It can combine tasks more freely, but it is harder to control.
- **Downside:** A wrong routing choice gives the wrong kind of answer. Users can avoid this by picking an agent themselves.

### LangGraph for the agent flow

- **Reason:** The steps and arrows are visible in one file, and the search-then-chat path is easy to express. More steps, such as checking an answer, can be added later.
- **Alternative:** A plain `switch` statement, which would be enough for today's simple flow.
- **Downside:** One more library to learn and keep up to date.

### Sessions in Redis instead of JWT

- **Reason:** A session stored on the server can be ended at any time, and it can hold up-to-date credits and plan details.
- **Alternative:** A JWT, which is a signed token holding the user's details. It needs no lookup, but it is hard to cancel before it expires.
- **Downside:** Every request needs a Redis lookup, and Redis must be running for anyone to stay logged in.

### Firebase only for sign-in

- **Reason:** Firebase handles Google sign-in well. The app then creates its own session, so the rest of the backend does not depend on Firebase.
- **Alternative:** Build email and password login, which brings password storage, reset emails and more security risk.
- **Downside:** Users need a Google account, and new logins depend on an outside service.

### MongoDB instead of a SQL database

- **Reason:** A message can be plain text, or have images, files or several code files. A document stores all of that together without many linked tables.
- **Alternative:** PostgreSQL. Its strict structure and strong transactions would suit the payment data well.
- **Downside:** The database enforces fewer rules, so the application code has to check more.

### Structured data for documents

- **Reason:** Models are good at writing but unreliable at layout. The model returns JSON, which is plain structured data, and tested code handles the design.
- **Alternative:** Ask the model to write the document code itself. Results would vary, and running AI-written code on the server is risky.
- **Downside:** Every document follows the same design, and a badly formed JSON reply makes the request fail.

### Credits instead of a fixed number of messages

- **Reason:** Agents do different amounts of work. Reading a PDF involves more steps than a short chat reply, so it costs more credits.
- **Alternative:** A flat message limit. It is easier to explain, but a few heavy users could cost far more than they pay.
- **Downside:** Users need to understand a price list.

### One database operation to deduct credits

- **Reason:** If the app first read the balance and then saved a new one, two requests could both read "5 credits" and both spend them. A single operation that says "subtract 5 only if at least 5 remain" prevents this.
- **Alternative:** Locks or database transactions, which are heavier than needed for one record.
- **Downside:** None that matters at this size.

### A simple request counter for limits

- **Reason:** Redis adds one to a counter that disappears after 60 seconds. It is fast and shared by every copy of the service.
- **Alternative:** A sliding window, which is more exact but stores more data.
- **Downside:** A user can send a burst at the end of one minute and another at the start of the next.

### Direct requests instead of a message queue

- **Reason:** The user is waiting for the reply, and direct requests are easy to follow and debug.
- **Alternative:** A queue with background workers. It would suit slow jobs such as building a presentation.
- **Downside:** The connection stays open for the whole job, and a failed step is not retried automatically.

---

## How the system would grow

The services keep their shared data in MongoDB and Redis, not in their own memory. Several copies of a service can therefore run side by side.

The likely order of work as the number of users increases:

1. Run more copies of the agent service, since it does the slowest work.
2. Send replies word by word, so users see progress sooner.
3. Move PDF, PPT and image jobs to a queue with background workers.
4. Load long conversations in pages instead of all at once.

---

## Glossary

| Word | Simple meaning |
|---|---|
| **Agent** | Code that uses an AI model to do one kind of job |
| **API** | The set of requests a program accepts from other programs |
| **Artifact** | Generated code shown in the side panel |
| **Cache** | A fast, temporary copy of data |
| **Cookie** | A small value the browser stores and sends with each request |
| **Embedding** | A list of numbers that represents the meaning of some text |
| **Fallback** | A backup used when the first choice fails |
| **Gateway** | The single front door to the backend |
| **HMAC** | A signature that proves who sent a message and that it was not changed |
| **JSON** | A common text format for structured data |
| **LLM** | Large language model, the kind of AI that reads and writes text |
| **Microservice** | A small program that does one part of a larger system's work |
| **Presigned URL** | A temporary link to a private file |
| **Prompt** | The instructions and text given to an AI model |
| **RAG** | Finding relevant text first, then asking the AI to answer from it |
| **Rate limit** | The most requests a user can make in a set time |
| **Session** | The server's record that a user is logged in |
| **Vector database** | A database that searches by meaning using embeddings |
