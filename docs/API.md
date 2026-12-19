# API

This page lists the requests the backend accepts. An **API** is how one program asks another to do something. Here, the website asks the backend to sign in a user, save a conversation or run an AI agent.

**On this page**

- [Basics](#basics)
- [All requests at a glance](#all-requests-at-a-glance)
- [Users and sign-in](#users-and-sign-in)
- [Conversations](#conversations)
- [Messages](#messages)
- [AI agents](#ai-agents)
- [Billing](#billing)
- [Requests between services](#requests-between-services)
- [API design choices](#api-design-choices)

---

## Basics

- **Address:** every request goes to the gateway at `http://localhost:8000/api/v1`.
- **Login:** the browser sends a `session` cookie with each request. Only sign-in and sign-out work without it.
- **Data format:** requests and replies use JSON. Sending a chat message uses form data, because it can include files.

Each request type has a common meaning:

| Type | Meaning |
|---|---|
| `GET` | Read something |
| `POST` | Create something or start an action |
| `PATCH` | Change part of something |
| `DELETE` | Remove something |

Each reply has a status code:

| Code | Meaning in this project |
|---|---|
| `200` | It worked |
| `201` | Something new was created |
| `400` | Information is missing or wrong, or there are not enough credits |
| `401` | The user is not logged in, or an internal signature is wrong |
| `404` | The item does not exist or belongs to someone else |
| `413` | The request is too large |
| `429` | Too many requests in one minute |
| `500` | Something failed on the server |

## All requests at a glance

| Request | Purpose |
|---|---|
| `POST /auth/login` | Sign in |
| `POST /auth/logout` | Sign out |
| `GET /me` | Get the logged-in user |
| `GET /chat/conversations` | List conversations |
| `POST /chat/conversations` | Create a conversation |
| `PATCH /chat/conversations/:conversationId` | Rename a conversation |
| `DELETE /chat/conversations/:conversationId` | Delete a conversation and its messages |
| `GET /chat/messages/:conversationId` | Load messages |
| `POST /agent/chat` | Send a message to the AI |
| `POST /billing/order` | Start a payment |
| `POST /billing/payment` | Confirm a payment |

---

## Users and sign-in

### `POST /auth/login`

Checks the Google sign-in token, creates the user if they are new and sets the login cookie.

```json
{ "token": "<token from Firebase>" }
```

The reply contains a message and the user's details.

### `POST /auth/logout`

Deletes the session from Redis and removes the login cookie. No data is needed. After this, the old session ID no longer works anywhere.

### `GET /me`

Returns the logged-in user. The website calls this when it opens.

```json
{
  "userId": "665f1c2a9b1e8a0012345678",
  "name": "Asha Rao",
  "email": "asha@example.com",
  "avatar": "https://example.com/photo.jpg",
  "planId": "starter",
  "credits": 480,
  "totalCredits": 500,
  "planExpiresAt": "2027-01-03T10:00:00.000Z"
}
```

## Conversations

### `GET /chat/conversations`

Returns the user's conversations, with the most recently updated record first.

### `POST /chat/conversations`

Creates an empty conversation named "New Chat". No data is needed.

```json
{
  "message": "Conversation created successfully",
  "conversation": {
    "_id": "665f1c2a9b1e8a0087654321",
    "title": "New Chat",
    "userId": "665f1c2a9b1e8a0012345678"
  }
}
```

### `PATCH /chat/conversations/:conversationId`

Renames a conversation. An empty title is refused.

```json
{ "newTitle": "Solar energy research" }
```

### `DELETE /chat/conversations/:conversationId`

Deletes the conversation, all of its messages and any PDF data stored for it in Qdrant. This cannot be undone.

## Messages

### `GET /chat/messages/:conversationId`

Returns all messages in a conversation, oldest first. Each message can contain:

| Field | Meaning |
|---|---|
| `role` | `user` or `assistant` |
| `content` | The text |
| `attachments` | Files the user uploaded |
| `images` | Pictures found by web search |
| `artifacts` | Generated code files |

The agent service saves messages through `POST /messages` on the chat service. The website does not use that request.

## AI agents

### `POST /agent/chat`

The main request of the app. It saves the message, runs an agent and returns the reply.

| Form field | Required | Meaning |
|---|:---:|---|
| `prompt` | Yes | The user's message |
| `conversationId` | Yes | The conversation it belongs to |
| `agent` | Yes | `auto`, `chat`, `coding`, `search`, `image`, `pdf`, `ppt`, `pdfRAG` or `vision`, spelled exactly like this. Any other value gets `400`. |
| `files` | No | Up to 10 PDFs or images, 20 MB each |

The gateway passes uploads straight through to the agent service without holding them in memory.

**Credits:** the agent's price is taken only when it returns a real answer. If the agent fails, the reply says so and costs nothing. If the user's plan has ended, the account first returns to the free plan with 125 credits.

**Download links** in the answer last 24 hours. Links to uploaded files last 7 days.

**Reply** is sent as NDJSON (`application/x-ndjson`), one JSON object per line. The chat, code review, PDF question and image analysis agents first send their text as it is written, one `{"token": "..."}` line per piece. The last line is the full reply below. If something fails after text has started, the last line is `{"success": false, "message": "..."}` and the status stays `200`. Errors before any text, such as `400` or `429`, are plain JSON with their usual status.

```json
{
  "success": true,
  "message": "Agent Response",
  "answer": "I've generated the code artifact: \"Todo App\".",
  "images": [],
  "artifacts": [
    {
      "id": "1764842400000",
      "title": "Todo App",
      "taskType": "web",
      "language": "JavaScript",
      "framework": "React",
      "files": [{ "name": "src/App.jsx", "content": "..." }],
      "entryPoint": "src/App.jsx",
      "notes": []
    }
  ],
  "credits": 475
}
```

**Reply when the user sends too many requests (`429`)**

```json
{
  "status": false,
  "message": "You have reached the image limit (5 requests/minute). Try again in 42s."
}
```

This reply also includes a `data` field with the limit and the waiting time.

## Billing

### `POST /billing/order`

Creates a Razorpay order. The server looks up the price, so the browser sends only the plan name.

```json
{ "planId": "starter" }
```

The reply contains the order and plan details needed to open the payment window.

### `POST /billing/payment`

Confirms a payment using the three values Razorpay returns.

```json
{
  "razorpay_order_id": "order_abc",
  "razorpay_payment_id": "pay_xyz",
  "razorpay_signature": "<signature>"
}
```

The server calculates the signature again with its secret key. If they do not match, the payment is refused. If they match, the payment is marked as paid and the plan is upgraded with its credits.

Each order is processed once. Confirming the same order again returns `404` and adds no credits.

## Requests between services

These auth service requests are for other services, not the website.

| Request | Called by | Protection |
|---|---|---|
| `PATCH /internal/deduct-credits` | Agent service | Signature |
| `PATCH /internal/refund-credits` | Not used yet | Signature |
| `PATCH /internal/payment` | Billing service | Signature |

Signed requests carry two extra headers:

| Header | Value |
|---|---|
| `x-internal-timestamp` | The current time in milliseconds |
| `x-internal-signature` | HMAC-SHA256 of the time and the request data |

The auth service refuses a request if its signature is wrong or it is more than 10 seconds old.

## API design choices

- **REST over GraphQL.** The website needs a small, fixed set of data, and simple addresses are easy to read and test. GraphQL is more useful when many different screens need different data.
- **One request for all agents.** The website sends every message to `/agent/chat` and names the agent. A new agent does not need a new address.
- **A version in the address.** `/api/v1` allows a future `v2` to change the rules without breaking older clients.
- **`404` for another user's conversation.** This does not reveal whether the conversation exists.
- **Streamed text, then one full reply.** Text agents send their words as they are written, so the user starts reading at once. The last line still holds the whole reply, so the website handles every agent the same way. Agents that build files or code send only that last line, because their output is JSON that is useful only when complete.
