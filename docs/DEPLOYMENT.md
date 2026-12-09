# Deployment

This guide explains how Choreograph AI runs on AWS and how a push to `main` updates it automatically. It covers the first manual setup, where every setting lives, and the problems to expect.

**On this page**

- [The big picture](#the-big-picture)
- [AWS services used](#aws-services-used)
- [Step 1: Docker images](#step-1-docker-images)
- [Step 2: Push images to ECR](#step-2-push-images-to-ecr)
- [Step 3: Network, firewalls and load balancer](#step-3-network-firewalls-and-load-balancer)
- [Step 4: Redis on ElastiCache](#step-4-redis-on-elasticache)
- [Step 5: ECS task definitions](#step-5-ecs-task-definitions)
- [Step 6: ECS cluster and services](#step-6-ecs-cluster-and-services)
- [Step 7: HTTPS for the backend](#step-7-https-for-the-backend)
- [Step 8: Frontend on S3 and CloudFront](#step-8-frontend-on-s3-and-cloudfront)
- [Where every setting lives](#where-every-setting-lives)
- [CI/CD with GitHub Actions](#cicd-with-github-actions)
- [Common problems](#common-problems)
- [What would make it more production-ready](#what-would-make-it-more-production-ready)

---

## The big picture

```mermaid
flowchart LR
    U["Browser"] -->|HTTPS| CF1["CloudFront: frontend"]
    CF1 --> S3[("S3: React build")]
    U -->|"HTTPS /api/v1"| CF2["CloudFront: backend"]
    CF2 -->|HTTP| ALB["Application Load Balancer :80"]
    subgraph VPC
      ALB --> G["Gateway :8000"]
      subgraph ECS["ECS cluster (Fargate)"]
        G --> A["Auth :8001"]
        G --> C["Chat :8002"]
        G --> AG["Agent :8003"]
        G --> B["Billing :8004"]
        AG --> A
        AG --> C
        B --> A
      end
      G --> R[("ElastiCache Redis :6379")]
      A --> R
      AG --> R
    end
    A --> M[("MongoDB Atlas")]
    AG --> X["AI providers, Tavily, S3, Qdrant"]
```

- The **backend** is five Docker containers (gateway plus four services) running on **ECS Fargate**. Only the gateway is reachable from outside, through the load balancer.
- The **frontend** is the static `client/dist` folder in an **S3** bucket, served by **CloudFront**.
- A second CloudFront distribution sits in front of the load balancer. It gives the backend an HTTPS address without buying a domain or a certificate.
- **GitHub Actions** rebuilds and redeploys both on every push to `main`.

## AWS services used

| Service | What it does here | Everyday comparison |
|---|---|---|
| **ECR** (Elastic Container Registry) | Stores the Docker images | Docker Hub, but private and inside AWS |
| **ECS** (Elastic Container Service) on **Fargate** | Pulls images from ECR and runs them as containers, without servers to manage | A process manager for containers |
| **VPC** | A private network for the app | Your home Wi-Fi |
| **Subnets** | Smaller networks inside the VPC. Public subnets can reach the internet; private ones cannot | Separate buildings in one housing society |
| **Security groups** | Firewalls that decide which ports each resource accepts, and from whom | A guard with a guest list |
| **ALB** (Application Load Balancer) | The public entry point that forwards traffic to healthy gateway containers | A receptionist |
| **Target group** | The list of gateway containers the ALB sends to, with a health check | The receptionist's list of who is in today |
| **ElastiCache** | Managed Redis for sessions, rate limits and chat memory | |
| **CloudWatch Logs** | Each container's console output | |
| **S3 + CloudFront** | Stores the website files and serves them over HTTPS from locations near users | |

The ECS hierarchy is: a **cluster** contains **services**; each service keeps a number of **tasks** running; each task is started from a **task definition** (image, port, settings and log group).

---

## Step 1: Docker images

There is one Dockerfile per backend part:

| Image | Dockerfile | Port |
|---|---|---|
| `gateway` | `server/gateway/Dockerfile` | 8000 |
| `auth-service` | `server/services/auth/Dockerfile` | 8001 |
| `chat-service` | `server/services/chat/Dockerfile` | 8002 |
| `agent-service` | `server/services/agent/Dockerfile` | 8003 |
| `billing-service` | `server/services/billing/Dockerfile` | 8004 |

Every service imports code from `server/shared/` (Redis and the login check), and most also use `server/services/lib/` (prices, limits, prompts). Docker can copy only files inside the **build context**, so every image is built from the `server/` folder, not from the service's own folder:

```bash
cd server
docker build -f gateway/Dockerfile           -t gateway .
docker build -f services/auth/Dockerfile     -t auth-service .
docker build -f services/chat/Dockerfile     -t chat-service .
docker build -f services/agent/Dockerfile    -t agent-service .
docker build -f services/billing/Dockerfile  -t billing-service .
```

`-f` picks the Dockerfile, `-t` names the image, and the final `.` makes `server/` the build context.

Each Dockerfile follows the same steps:

1. Copy the root `server/package*.json` and install it. This provides `ioredis` for `shared/`.
2. Copy the service's own `package*.json` and install it. Copying package files before the source lets Docker reuse this slow layer when only code changes.
3. Copy the service source, `services/lib` and `shared`.
4. Switch the working folder to the service, expose its port and run `npm start` (`node index.js`).

`server/.dockerignore` keeps `node_modules`, `.env` files and Dockerfiles out of the images. Settings are never baked in; ECS supplies them when the container starts.

**Firebase key.** The auth service imports `serviceAccountKey.json` at startup. The file is gitignored but is not in `.dockerignore`, so a local build copies it into the auth image. In CI the checkout does not have the file, so the workflow writes it from the `FIREBASE_SERVICE_ACCOUNT` secret before building. See [What would make it more production-ready](#what-would-make-it-more-production-ready) for a safer approach.

**Test one locally:**

```bash
docker run -it -p 8000:8000 --env-file gateway/.env gateway
```

> Linux file names are case-sensitive and Windows names are not. An import such as `./AgentLimit.js` for a file named `agentLimit.js` works with `npm run dev` on Windows but crashes inside the container. Run each image once locally before pushing it.

## Step 2: Push images to ECR

1. Sign in to AWS as an **IAM user**, not the root account. All resources here use region `ap-south-1` (Mumbai).
2. In **ECR**, create five private repositories with the same names as the images: `gateway`, `auth-service`, `chat-service`, `agent-service`, `billing-service`.
3. Install the AWS CLI, create an access key under **IAM → Security credentials**, and run `aws configure`.
4. Log Docker in to ECR, then tag and push each image. The **View push commands** button on each repository shows these commands:

```bash
aws ecr get-login-password --region ap-south-1 \
  | docker login --username AWS --password-stdin <account-id>.dkr.ecr.ap-south-1.amazonaws.com

docker tag gateway:latest <account-id>.dkr.ecr.ap-south-1.amazonaws.com/gateway:latest
docker push <account-id>.dkr.ecr.ap-south-1.amazonaws.com/gateway:latest
# repeat tag + push for the other four images
```

This manual push is needed only once. After that, GitHub Actions pushes the images.

## Step 3: Network, firewalls and load balancer

**VPC.** In **VPC → Create VPC**, choose **VPC and more**. This creates public and private subnets in two Availability Zones. The tasks run in the **public subnets** with a public IP, so they can reach MongoDB Atlas, the AI providers and Qdrant without a NAT gateway.

**Security groups** (all in the new VPC):

| Group | Inbound rule | Source | Why |
|---|---|---|---|
| `alb-sg` | HTTP 80, HTTPS 443 | `0.0.0.0/0` | The public can reach the load balancer |
| `ecs-sg` | TCP 8000 | `alb-sg` | Only the load balancer can reach the gateway |
| `ecs-sg` | TCP 8001–8004 | `ecs-sg` | Services can reach each other, but the internet cannot |
| `redis-sg` | TCP 6379 | `ecs-sg` | Only the containers can reach Redis |

The `ecs-sg` rules matter for security. The services trust the `x-user-id` header set by the gateway (see [known issues](ISSUES.md#services-trust-the-user-id-header-security)). Ports 8001–8004 must never be open to `0.0.0.0/0`, even though the tasks have public IPs.

**Target group.** Target type **IP addresses** (required for Fargate), protocol HTTP, port `8000`, in the new VPC.

> **Health check.** The gateway has no route at `/`, so it answers `404`. A target group that expects `200` marks every gateway task unhealthy, and ECS keeps restarting them. Either add a `GET /health` route to `server/gateway/index.js` and use that path, or set the success codes to `200-404`.

**Load balancer.** Create an **Application Load Balancer**: internet-facing, in the new VPC, in the **public** subnets, with security group `alb-sg`. Add a listener on **HTTP:80** that forwards to the target group.

## Step 4: Redis on ElastiCache

Locally, Redis runs in Docker with a password. On AWS it runs on **ElastiCache**:

- Engine **Redis OSS**, port `6379`, a small node such as `cache.t4g.micro`, 0 replicas.
- Subnet group in the new VPC, security group `redis-sg`.
- When it is **Available**, copy the **primary endpoint**.

If encryption in transit and AUTH are off, the connection string has no password:

```text
REDIS_URL=redis://<primary-endpoint>:6379
```

In that case the only protection is `redis-sg`. To turn on encryption in transit and an AUTH token, use `rediss://:<token>@<primary-endpoint>:6379` (note the two `s`).

## Step 5: ECS task definitions

Create one **task definition** per service: launch type **Fargate**, task role and execution role **`ecsTaskExecutionRole`**, and a small size such as 0.5 vCPU and 1 GB.

| Task definition | Container name | Image | Container port |
|---|---|---|---|
| `auth-task` | `auth` | `…/auth-service:latest` | 8001 |
| `chat-task` | `chat` | `…/chat-service:latest` | 8002 |
| `agent-task` | `agent` | `…/agent-service:latest` | 8003 |
| `billing-task` | `billing` | `…/billing-service:latest` | 8004 |
| `gateway-task` | `gateway` | `…/gateway:latest` | 8000 |

In each container, open **Environment variables → Bulk edit** and paste the service's `.env`, with the changes in [Where every setting lives](#where-every-setting-lives). Turn on **CloudWatch logging**. If the log group (for example `/ecs/auth-task`) does not exist, create it in CloudWatch, or tick *auto-create*; otherwise the task fails to start.

The images use the `:latest` tag. That lets CI release a new version with `--force-new-deployment` alone, without registering a new task definition revision.

## Step 6: ECS cluster and services

1. **ECS → Create cluster**, infrastructure **Fargate**.
2. Create the four internal services first, then the gateway.

For **auth, chat, agent and billing**:

- Task definition: the matching task, latest revision. Desired tasks: 1.
- Networking: the new VPC, **public** subnets, security group `ecs-sg`, **public IP on**.
- **Service Connect: Client and server**, in one shared namespace. Give the port mapping a discovery name and DNS name equal to the container name (`auth`, `chat`, `agent`, `billing`) on its port. Other containers can then reach it at, for example, `http://auth:8001`.
- **Service auto scaling** (optional): 1 to 5 tasks, target 70 % average CPU.

Wait until the task is **Running**. Then check its CloudWatch log for the MongoDB and Redis connection messages and *"... running on port 800x"*.

For the **gateway**:

- Same networking and `ecs-sg`.
- **Service Connect: Client side only**, same namespace. The gateway calls the other services, but nothing calls the gateway by name.
- **Load balancing**: the existing ALB, listener HTTP:80, the existing target group on port 8000.

When the target shows **healthy**, open the ALB's DNS name followed by `/api/v1/...` in a browser.

> Service Connect names only resolve between tasks in the same namespace that have Service Connect turned on. A service created without it cannot reach `http://auth:8001`.

## Step 7: HTTPS for the backend

The frontend is served over HTTPS by CloudFront, and the ALB speaks plain HTTP. Browsers block HTTP requests from an HTTPS page (**mixed content**). Instead of buying a domain and certificate, a second CloudFront distribution gives the ALB a free `https://…cloudfront.net` address:

| Setting | Value | Why |
|---|---|---|
| Origin | the ALB | |
| Origin protocol policy | **HTTP only** | The ALB has no certificate |
| Viewer protocol policy | **Redirect HTTP to HTTPS** | |
| Allowed HTTP methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** | The API uses all of them |
| Cache policy | **CachingDisabled** | API answers must never be cached or shared |
| Origin request policy | **AllViewer** | Forwards the `session` cookie, `Origin` and every header |
| Origin response timeout | raise from 30 s to **60 s** | Image, PDF and PPT agents can take longer than 30 s |

**Cookies across sites.** The frontend and backend now have different `cloudfront.net` addresses, so the session cookie is a cross-site cookie. It must be `Secure; SameSite=None`. `COOKIE_OPTIONS` in `server/services/lib/constant.js` does this when **`NODE_ENV=production`**, so the auth task must set it.

After changing code, rebuild and push `auth-service`, then **Update service → Force new deployment**.

## Step 8: Frontend on S3 and CloudFront

1. Set the Vite variables (see the next section), then build:
   ```bash
   cd client && npm ci && npm run build
   ```
2. Create an S3 bucket (block all public access stays **on**) and upload the **contents** of `client/dist`, not the folder itself.
3. Create a CloudFront distribution with the bucket as origin, using **Origin access control** so only CloudFront can read the bucket. Set **Default root object** to `index.html`.
4. Add **custom error responses**: 403 and 404 → `/index.html`, status **200**. React Router handles `/login` in the browser. Without these, refreshing on any page except `/` shows an S3 error.
5. Copy the frontend's `https://…cloudfront.net` address and:
   - Put it in `FRONTEND_URL` in a **new revision** of `gateway-task` (used for CORS), then update `gateway-service` to that revision with **Force new deployment**.
   - Add the domain under **Firebase → Authentication → Settings → Authorized domains**, or Google sign-in is refused.

---

## Where every setting lives

Settings live in **three places**, depending on who reads them and when.

### 1. ECS task definitions: backend runtime settings

Each service reads `process.env` when it starts. On AWS, those values come from the **environment variables** of the container in its task definition. No `.env` file is used. The values match the local `.env.example` files, with these changes:

| Variable | Local value | On AWS | Used by |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | auth (turns on `Secure; SameSite=None` cookies); harmless to set everywhere |
| `PORT` | 8000–8004 | unchanged | all |
| `REDIS_URL` | `redis://:<password>@localhost:6379` | `redis://<elasticache-endpoint>:6379` | gateway, auth, agent |
| `AUTH_SERVICE_URL` | `http://localhost:8001` | `http://auth:8001` | gateway, agent, billing |
| `CHAT_SERVICE_URL` | `http://localhost:8002` | `http://chat:8002` | gateway, agent |
| `AGENT_SERVICE_URL` | `http://localhost:8003` | `http://agent:8003` | gateway |
| `BILLING_SERVICE_URL` | `http://localhost:8004` | `http://billing:8004` | gateway |
| `FRONTEND_URL` | `http://localhost:5173` | `https://<frontend>.cloudfront.net` (no trailing slash) | gateway (CORS) |
| `MONGO_URI` | Atlas or local | Atlas URI; allow the task IPs in Atlas network access | auth, chat, agent, billing |
| `INTERNAL_SERVICE_SECRET` | any | the **same** long random value in all three | auth, agent, billing |
| `QDRANT_URL`, `QDRANT_API_KEY` | | Qdrant Cloud | chat, agent |
| `GROQ_API_KEY`, `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY` | | unchanged | agent |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BUCKET_NAME` | | unchanged (file bucket, not the website bucket) | agent |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | | unchanged | billing |

Changing one of these needs a **new task definition revision**, then **Update service** with that revision. CI does not touch them.

### 2. Vite build variables: frontend settings

Vite copies every `VITE_*` value into the JavaScript bundle **at build time**. They are visible to anyone who opens the site, so they must never be secrets.

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://<backend>.cloudfront.net/api/v1` |
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_RAZORPAY_KEY_ID` | Razorpay **key ID** (never the secret) |

Locally they are in `client/.env`. In CI they are **GitHub repository Variables**, and the workflow passes them to `npm run build`.

### 3. GitHub repository secrets: CI settings

**Settings → Secrets and variables → Actions → Secrets**:

| Secret | Value |
|---|---|
| `AWS_REGION` | `ap-south-1` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | A CI-only IAM user (see below) |
| `ECS_CLUSTER` | Cluster name |
| `GATEWAY_SERVICE`, `AUTH_SERVICE`, `CHAT_SERVICE`, `AGENT_SERVICE`, `BILLING_SERVICE` | ECS **service** names |
| `S3_BUCKET` | Website bucket name |
| `CLOUDFRONT_DISTRIBUTION_ID` | ID of the **frontend** distribution |
| `FIREBASE_SERVICE_ACCOUNT` | The whole contents of `serviceAccountKey.json` |

The CI IAM user needs only: ECR push (`AmazonEC2ContainerRegistryPowerUser`), `ecs:UpdateService` and `ecs:DescribeServices` on the cluster, `s3:ListBucket`, `s3:PutObject` and `s3:DeleteObject` on the website bucket, and `cloudfront:CreateInvalidation`.

---

## CI/CD with GitHub Actions

`.github/workflows/deploy.yml` runs on every push to `main`:

```mermaid
flowchart LR
    P["push to main"] --> L["lint: client + server"]
    L --> S["deploy-server x5 in parallel"]
    S --> C["deploy-client"]
```

| Job | Steps |
|---|---|
| **lint** | `npm ci` and `npm run lint` in `client/` and `server/`. A lint error stops the deploy. |
| **deploy-server** | A matrix runs one job per image. Each job signs in to AWS and ECR (and writes the Firebase key for auth). It builds from `server/`, pushes `:<commit-sha>` and `:latest`, runs `aws ecs update-service --force-new-deployment`, then waits until the service is stable. |
| **deploy-client** | Checks the three `VITE_*` variables are set, builds `client/`, runs `aws s3 sync client/dist s3://$S3_BUCKET --delete`, and invalidates `/*` in CloudFront so users get the new files. |

How it differs from a basic version:

- **Matrix instead of five copied steps.** One job per image, in parallel, with `fail-fast: false`, so one broken service does not stop the others.
- **Two tags.** `:latest` is what the task definitions run. `:<sha>` records exactly which commit is in each image, so a rollback is "retag that sha as latest and force a deployment".
- **Wait for stable.** `aws ecs wait services-stable` makes the job fail if new tasks keep crashing, and the frontend is then not released against a broken backend.
- **`concurrency`** queues a second push instead of running two deploys at once.

## Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| Task stops right after starting | Missing variable, wrong `MONGO_URI`, or a log group that does not exist | Read the task's **Stopped reason** and its CloudWatch log |
| `ERR_MODULE_NOT_FOUND` only in Docker | File name case differs from the import | Match the case exactly |
| Auth task crashes on import of `serviceAccountKey.json` | The image was built without the key | Set the `FIREBASE_SERVICE_ACCOUNT` secret |
| Gateway target always **unhealthy** | Health check path returns 404 | See the [health check note](#step-3-network-firewalls-and-load-balancer) |
| `getaddrinfo ENOTFOUND auth` | Service Connect off, or a different namespace | Turn on Service Connect for both services in one namespace |
| Redis connection timeout | `redis-sg` does not allow `ecs-sg`, or Redis is in another VPC | Fix the security group rule |
| Signed in, but the next request is 401 | Cookie not `Secure; SameSite=None`, or CloudFront not forwarding cookies | `NODE_ENV=production` on auth; origin request policy **AllViewer** |
| Login works in Chrome but not Safari | Safari blocks cross-site cookies between two `cloudfront.net` addresses | Put both on one domain you own (for example `app.` and `api.`) |
| CORS error in the browser | `FRONTEND_URL` is wrong or has a trailing slash | Correct it in a new task revision |
| Google sign-in popup error *unauthorized domain* | Missing Firebase authorized domain | Add the frontend CloudFront domain |
| Page refresh on `/login` shows XML *AccessDenied* | No SPA error responses | Map 403/404 to `/index.html` with status 200 |
| `504` on image or PPT requests | CloudFront's 30 s origin timeout | Raise it to 60 s |
| Old site still showing after deploy | CloudFront cache | The workflow invalidates `/*`; refresh hard |

## What would make it more production-ready

| Improvement | Why |
|---|---|
| **Own domain + ACM certificate on the ALB** | Removes the backend CloudFront hop and the cross-site cookie problem |
| **Secrets Manager / SSM Parameter Store** for API keys, `MONGO_URI` and `INTERNAL_SERVICE_SECRET` | Task definitions currently hold secrets as plain text, visible to anyone who can read ECS |
| **Load the Firebase key from Secrets Manager at runtime** | Keeps the key out of the auth image |
| **IAM task role for S3** in the agent service | Removes long-lived AWS keys from the container |
| **GitHub OIDC** instead of an access key | CI gets short-lived credentials with nothing to leak |
| **Private subnets + NAT gateway** for the tasks | Tasks have no public IP at all (costs about US$35 a month per NAT) |
| **`/health` routes** and container health checks | ECS and the ALB can replace a broken task automatically |
| **Pin the base image** (`node:22-alpine`) and use `npm ci` | Builds are smaller and the same every time |
| **ElastiCache encryption in transit + AUTH token** | Sessions are not readable on the network |
