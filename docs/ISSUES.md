# Known issues and next steps

This page lists what does not work yet, what could be safer and what would be built next. Each issue explains the effect, the cause and the planned fix.

**Last checked against the code:** 9 December 2026

| Group | Meaning |
|---|---|
| [Open issues](#open-issues) | Problems that are still in the code |
| [Recently fixed](#recently-fixed) | Problems solved in December 2026, with the cause of each |
| [Next improvements](#next-improvements) | New work that would make the product better |

---

## Open issues

### Docker Compose runs only Redis

- **Effect:** the gateway and services must be started with npm. They cannot be started with Docker Compose.
- **Cause:** `server/docker-compose.yml` defines only Redis. Each service has a Dockerfile, but Compose does not use them.
- **Fix:** add each service with an `env_file` entry, and add MongoDB and Qdrant containers.

### The gateway has no health check route

- **Effect:** on AWS, the load balancer's health check on `/` gets a `404`. Unless the target group accepts 404, every gateway task is marked unhealthy and replaced.
- **Fix:** add `GET /health` returning `200` to `server/gateway/index.js`, and point the target group at it. See [Deployment](DEPLOYMENT.md#step-3-network-firewalls-and-load-balancer).

### Deployment secrets are stored as plain text (security)

- **Effect:** API keys, `MONGO_URI` and `INTERNAL_SERVICE_SECRET` are visible to anyone who can read the ECS task definitions. The Firebase key is copied into the auth image.
- **Fix:** move them to AWS Secrets Manager and reference them from the task definitions. Give the agent service an IAM task role for S3 instead of access keys.

### Sign-in depends on cross-site cookies

- **Effect:** the website and the API have different `cloudfront.net` addresses. Browsers that block cross-site cookies, such as Safari, drop the session cookie.
- **Fix:** serve both from one domain you own, for example `app.example.com` and `api.example.com`.

### Services trust the user ID header (security)

- **Effect:** someone who can reach a service directly could pretend to be another user.
- **Cause:** only the gateway checks the login, and each service listens on its own port.
- **Today:** on AWS, the `ecs-sg` security group lets only other containers reach ports 8001–8004.
- **Fix:** move the services to private subnets, and sign the user ID so each service can check it.

### Saving a message does not check the owner (security)

- **Effect:** a logged-in user could add a message to someone else's conversation if they knew its ID. The agent request has the same gap, and could also use that conversation as context.
- **Cause:** the chat service checks the owner when a user reads messages, but not when a message is saved. The agent service reads messages without sending a user ID.
- **Fix:** check the owner before every read and save.

### A failed plan upgrade cannot be retried

- **Effect:** if the auth service is down when a payment is confirmed, the user has paid but is not upgraded.
- **Cause:** the payment is marked as paid before the upgrade request. A second confirmation then finds no unpaid order.
- **Fix:** add Razorpay webhooks, or mark the payment as paid only after the upgrade succeeds.

### Users without enough credits still use AI time

- **Cause:** credits are taken after the agent runs, so the balance is checked only at the end.
- **Fix:** check the balance, or reserve the credits, before the agent runs.

### Document and image requests depend on perfect JSON

- **Effect:** a small formatting mistake by the AI model makes the whole request fail. The user is not charged, but gets no result.
- **Fix:** use the models' structured output feature, check the result and try again once if it is invalid.

### Conversation memory can repeat a message

- **Cause:** the new message can already be in the list loaded from the database when the app adds it again.
- **Fix:** give each message an ID and skip any already in the list.

### Uploading the same PDF twice stores it twice

- **Effect:** the conversation's Qdrant collection holds duplicate pieces, so search results can repeat.
- **Fix:** store a hash of each file and skip files the conversation already has.

### Older accounts may never expire

- **Cause:** accounts created before the plan end date was added have no date, so the expiry check never matches them.
- **Fix:** give those accounts an end date once, as was done for missing credits.

### Unused refund code calls the wrong request

- **Cause:** `agent/src/utils/refundCredits.js` sends its request to `/internal/deduct-credits`. Nothing calls it now, but using it would take credits instead of returning them.
- **Fix:** point it at `/internal/refund-credits` with `{ userId, credits }`, or delete it.

---

## Recently fixed

| Problem | Cause | Fix |
|---|---|---|
| New accounts had no free credits | The user model had no starting balance | Default of 125 credits, plus a one-time update for existing users with no balance |
| Payments did not upgrade the plan | The upgrade request needed a login cookie that the billing service cannot send | The request is now signed like the credit requests, and each order is processed once |
| Uploads over 1 MB were refused | The gateway's forwarding library has a 1 MB limit | The gateway passes uploads straight through to the agent service |
| The chat box stayed locked after an error | The loading state was switched on before the message was checked, and the unlock call was never sent to Redux | It locks after the check and always unlocks at the end |
| Choosing PDF RAG ran the chat agent | The website changed `pdfRAG` to lowercase | The name is sent unchanged, and the server refuses unknown names |
| Signing out left the session active | The auth service could not read cookies | Added `cookie-parser`. Sign-out also deletes the user's pointer to the session, which would otherwise bring the session back |
| Redis had no password | Redis was started with no password and its port open to every network | It now requires `REDIS_PASSWORD`, and its port is open only to the local machine |
| Failed requests cost credits | Agents return a normal-looking "failed" reply | Agents set `failed: true`, and the agent service skips the charge |
| Download links expired after 24 minutes | The expiry was in minutes, while S3 expects seconds | All expiry values are now in seconds |
| Replies appeared in the wrong conversation | The website showed the reply in whichever conversation was open | A reply is shown only if its own conversation is still open |
| Uploaded PDF data was never removed | Every question created a new Qdrant collection | One collection per conversation, reused for follow-ups and deleted with the conversation |
| No way to deploy | Everything ran only on a laptop | Dockerfiles for each part, AWS deployment on ECS and S3 + CloudFront, and a GitHub Actions pipeline ([guide](DEPLOYMENT.md)) |
| The microphone button did nothing | Voice input was never built | The browser's speech recognition now types what the user says into the chat box |
| Plans did not expire | The end date was saved but never checked | Expired accounts return to the free plan before credits are taken |

---

## Next improvements

| Improvement | Benefit |
|---|---|
| **Automated tests** | Catch mistakes before release, starting with credits, payments and routing |
| **Word-by-word replies** | Users see progress immediately |
| **Razorpay webhooks** | Razorpay confirms payments directly with the server, even if the user closes the page |
| **Background jobs** | Long tasks keep running without holding the connection open |
| **Request tracking** | One ID follows a request through every service, which makes errors easier to find |
| **Health checks** | The system can notice and restart a broken service |
| **Live code preview** | Users could run generated code safely in the browser |

## Suggested order of work

1. Close the two security gaps.
2. Add tests for credits, payments and plan expiry.
3. Make the plan upgrade safe to retry, then add Razorpay webhooks.
4. Finish Docker Compose so the whole system starts with one command.
5. Add word-by-word replies and background jobs.
