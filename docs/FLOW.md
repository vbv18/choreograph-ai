# Flows

This guide follows what happens inside Choreograph AI when a user does something. Each flow starts with a short summary, then goes step by step.

**On this page**

- [Opening the app](#opening-the-app)
- [Signing in](#signing-in)
- [Sending a message](#sending-a-message)
- [What each request type does](#what-each-request-type-does)
- [Using conversation memory](#using-conversation-memory)
- [Deducting credits](#deducting-credits)
- [Buying a plan](#buying-a-plan)
- [Managing conversations](#managing-conversations)
- [Signing out](#signing-out)
- [When something fails](#when-something-fails)

---

## Opening the app

**In short:** the website asks the backend who is logged in, then shows either the chat or the login page.

1. The website sends `GET /me` to the gateway. The browser adds the login cookie automatically.
2. The gateway looks up the session in Redis.
3. If a session exists, the user's details come back and the chat opens.
4. If not, the gateway replies "not logged in" and the login page opens.

No database is needed for this check, so it is quick.

## Signing in

**In short:** Google confirms who the user is, and the app then creates its own session.

```mermaid
sequenceDiagram
    participant U as Browser
    participant F as Firebase
    participant A as Auth service
    participant D as MongoDB
    participant R as Redis
    U->>F: Sign in with Google
    F-->>U: Proof of login (token)
    U->>A: Send the token through the gateway
    A->>F: Check that the token is real
    A->>D: Find the user, or create a new one
    A->>R: Save a session for 7 days
    A-->>U: User details and a login cookie
```

The server checks the token itself because anything sent by a browser could be faked. The cookie contains only a random ID. The user's details stay on the server.

## Sending a message

**In short:** choose an agent, save the question, run the agent, save the answer, take credits and reply.

```mermaid
sequenceDiagram
    participant U as Browser
    participant G as Gateway
    participant AG as Agent service
    participant C as Chat service
    participant AI as AI model or tool
    participant A as Auth service
    U->>G: Message and files
    G->>AG: Same request with the user ID
    AG->>AG: Choose an agent and check the request limit
    AG->>C: Save the user's message
    AG->>AI: Do the work
    AI-->>AG: Result
    AG->>C: Save the reply
    AG->>A: Deduct credits (only if the agent succeeded)
    AG-->>U: Reply, images, code and new balance
```

**In the browser**

1. If no conversation is open, a new one is created.
2. A new conversation is named after the first 20 characters of the message.
3. The user's message appears straight away, before the server replies. This makes the app feel fast.
4. The message, chosen agent and any files are sent to the gateway.
5. When the reply arrives, it is shown only if the same conversation is still open. If the user has moved to another one, the reply is not shown there. It is already saved and appears when they return.
6. The input box unlocks when the request finishes, whether it worked or failed.

**In the agent service**

1. Check that the user ID, message, conversation and agent are present.
2. Choose an agent if the user selected "Auto".
3. Check the user's limit for that agent.
4. Upload any attached files to Cloudflare R2.
5. Save the user's message.
6. Run the agent.
7. Save the reply, with any images or code.
8. Ask the auth service to deduct credits, unless the agent reported a failure or returned nothing.
9. Update the conversation memory in Redis.
10. Send the reply to the browser.
11. Delete temporary files, whether the request worked or failed.

The user's message is saved *before* the AI runs. If the AI then fails, the question is not lost.

### Request limits

| Agent | Requests per minute |
|---|:---:|
| Chat | 20 |
| Search | 7 |
| Coding, Image, PDF, PDF RAG, PPT | 5 |
| Vision | 3 |

Limits are counted per user and per agent, so using all the image requests does not block chat.

## What each request type does

### Asking a question

The chat agent loads recent messages from memory, adds its instructions and the new question, and returns the model's answer.

### Searching the web

Tavily searches the web and returns text and images. The chat agent then writes an answer using only those results. This helps with recent events that the model was not trained on.

### Writing code

1. A model sorts the request into a type, such as new code, debugging or explanation.
2. For new code, a coding model returns a title, a list of files and notes.
3. The files open in the code panel, where the user can copy or download them.
4. For every other type, the user gets a written answer in the chat.

The app displays generated code but does not run it. Running unknown code safely needs an isolated environment.

### Creating a PDF, presentation or image

```mermaid
flowchart LR
    Q["User request"] --> M["AI writes structured content"]
    M --> F["Code builds the PDF or PPT, or Pollinations draws the image"]
    F --> S["Cloudflare R2 stores the file"]
    S --> L["User gets a temporary link"]
```

### Asking about an uploaded PDF

The PDF is split into small pieces and stored in the conversation's own Qdrant collection. Qdrant finds the 5 pieces closest in meaning to the question, and the model answers using only those pieces. Later questions in the same conversation can pick PDF RAG without uploading the file again. The [architecture guide](ARCHITECTURE.md#how-pdf-rag-works) explains each step.

### Asking about an uploaded image

The image is converted to text form (base64) and sent with the question to Gemini, which can understand images.

## Using conversation memory

**In short:** check the fast copy first and use the permanent copy as a backup.

1. The agent service looks for the conversation in Redis.
2. If it is there, those messages are used.
3. If not, the messages come from the chat service, and a copy is saved in Redis for 24 hours.
4. After each reply, the new question and answer are added, and only the latest 20 messages are kept.

## Deducting credits

**In short:** after a successful answer, the agent service sends a signed request, and the auth service takes the credits in one safe step.

1. The agent service checks the result. If the agent set `failed`, or the answer is empty, it skips the rest of this flow and the user pays nothing.
2. The agent service creates a signature from the time, the request data and a shared secret.
3. The auth service checks the signature and refuses requests more than 10 seconds old.
4. If the user's plan has ended, the account returns to the free plan with 125 credits and a new 30-day period.
5. It looks up the price of the agent.
6. MongoDB subtracts the credits only if the user has enough.
7. The session in Redis is updated, so the website shows the new balance.

Credits are taken after the agent finishes. The downside is that a user without enough credits still uses AI time before being refused.

## Buying a plan

| Plan | Price | Credits | Valid for |
|---|---:|---:|---|
| Free | ₹0 | 125 | 30 days |
| Starter | ₹499 | 500 | 30 days |
| Pro | ₹999 | 1,000 | 30 days |

**In short:** the server creates the order, Razorpay takes the payment, and the server checks that it is real.

```mermaid
sequenceDiagram
    participant U as Browser
    participant B as Billing service
    participant R as Razorpay
    participant A as Auth service
    U->>B: Chosen plan
    B->>R: Create an order with the server's price
    B-->>U: Order details
    U->>R: Pay in the Razorpay window
    R-->>U: Payment ID and signature
    U->>B: Payment ID and signature
    B->>B: Check the signature and mark the payment as paid
    B->>A: Signed request: upgrade the plan and add credits
```

Card details go directly to Razorpay and never reach this app.

Only an order that is still unpaid can be marked as paid, so confirming the same payment twice adds credits once. When a plan ends, the next request returns the account to the free plan.

## Managing conversations

- **Open:** the website loads all messages and shows the most recent generated code.
- **Rename:** the chat service checks that the conversation belongs to the user, then saves the new title.
- **Delete:** the conversation is deleted first, then all of its messages, then its PDF data in Qdrant.

## Signing out

1. The auth service reads the session ID from the cookie.
2. It deletes the session from Redis, along with the user's pointer to that session.
3. The browser's cookie is removed and the login page opens.

Deleting the pointer matters: without it, the next credit update would write the old session back into Redis.

## When something fails

| Problem | What happens |
|---|---|
| The main AI model fails | For chat, coding and documents, a backup model is tried |
| An agent fails completely | The user sees a short "failed to generate" message and is not charged |
| The user switches conversation while waiting | The reply is saved in the right conversation and shown when the user returns to it |
| Web search fails | The chat agent answers without search results |
| Too many requests | The user is told how long to wait |
| Redis fails while credits are being updated | MongoDB still has the correct balance |
| A file type is not supported | Only PDFs and images are accepted, so the request is refused |
| The message cannot be sent | The text goes back into the input box, which unlocks for another try |
