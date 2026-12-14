# Deploy to AWS EC2

This project runs as three Docker services: the React frontend (Nginx), Spring Boot backend, and MySQL. Only the frontend is exposed publicly; it forwards `/api` and `/candidates_images` requests internally.

## 1. Prepare the EC2 instance

Use Ubuntu 22.04 or newer. In the EC2 security group, allow inbound TCP **22** from your own IP and **80** from the internet. Do not open 3306 or 8080.

SSH to the server, then install Docker:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER
exit
```

Reconnect for the Docker group change to apply.

## 2. Upload and configure

Clone your repository (or copy the project to the server) and enter it:

```bash
git clone YOUR_REPOSITORY_URL voting
cd voting
cp .env.example .env
nano .env
```

Set unique, long values for `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and `DEFAULT_ADMIN_PASSWORD`. Add the Telegram token only if the application needs Telegram OTP.

## 3. Build and start

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f
```

Open `http://YOUR_EC2_PUBLIC_IP` in a browser. The first build can take several minutes.

## Updating the deployment

```bash
git pull
docker compose up -d --build
```

The `mysql_data` Docker volume retains the database, and the `candidates_images/` folder beside `docker-compose.yml` retains uploaded images. Both survive rebuilds and restarts. Do not run `docker compose down -v` unless you intentionally want to erase the database.

## HTTPS and a domain

For a real public voting site, put a TLS reverse proxy such as Caddy, Nginx, or an AWS Application Load Balancer in front of this stack. After HTTPS works, set `SESSION_COOKIE_SECURE=true` in `.env` and restart with `docker compose up -d`.

## Request security

Student sign-in uses a phone number and a Telegram OTP. Username and major are no longer accepted as student profile fields or returned by student session APIs. On startup, existing databases have the retired columns made nullable so phone-only registrations work; legacy values and voting history are preserved, and fresh databases omit these columns.

API writes require a session CSRF token, including login, OTP verification, teacher access, and voting. The bundled frontend obtains it automatically. Other clients must first GET `/api/auth/csrf`, retain its session cookie, and send the returned `token` in the returned `headerName` on POST, PUT, PATCH, and DELETE. Expired sessions return HTTP 403 with code `INVALID_CSRF_TOKEN`; obtain a fresh token before retrying. Authorization failures must not be retried automatically.

Default fixed-window limits apply independently:

| Requests | Limit | Environment setting |
| --- | --- | --- |
| All API traffic, per client IP | 600/minute | `RATE_LIMIT_API_PER_MINUTE` |
| Admin login, per IP | 10/minute | `RATE_LIMIT_LOGIN_PER_MINUTE` |
| Admin login, per account (email and name share a counter) | 5/15 minutes | `RATE_LIMIT_LOGIN_ACCOUNT_PER_15_MINUTES` |
| OTP requests, per IP | 30/minute | `RATE_LIMIT_OTP_REQUEST_PER_MINUTE` |
| OTP requests, per linked Telegram chat | 3/5 minutes | `RATE_LIMIT_OTP_CHAT_PER_5_MINUTES` |
| OTP verification, per IP | 120/minute | `RATE_LIMIT_OTP_VERIFY_PER_MINUTE` |
| OTP verification, per phone | 5/5 minutes | `RATE_LIMIT_OTP_PHONE_PER_5_MINUTES` |
| Telegram link or launch, per IP | 20/minute | `RATE_LIMIT_TELEGRAM_LINK_PER_MINUTE` |
| Teacher token verification, per IP | 20/minute | `RATE_LIMIT_TEACHER_VERIFY_PER_MINUTE` |

Limits return HTTP 429, a JSON message, and a `Retry-After` header in seconds. Successful login or OTP verification resets that account's attempt counter. OTP resends also retain the one-minute phone cooldown. OTP delivery requires the Telegram chat linked to the current browser session; existing phone records cannot be rebound to a different chat through the public OTP endpoint. The Telegram link expires after five minutes; reconnect if it expires.

The admin login page displays the server's retry time as a countdown and disables submission until it expires. That countdown survives refreshes in the same browser tab. The server continues enforcing account and IP limits independently of browser storage or page controls.

Counters live in backend memory, reset when it restarts, and are not shared between replicas. Use a shared limiter or gateway before scaling to multiple backend instances. Expired entries are removed every minute; `RATE_LIMIT_MAX_KEYS` defaults to 50000, and new keys are rejected with 429 when the store is full. Clients on the same public IP share IP quotas, so tune the limits for the voting venue's network.

The backend ignores forwarded headers when run directly. Compose enables Tomcat's native trusted-proxy handling; Nginx overwrites client-supplied forwarding addresses with its peer address. Keep backend port 8080 private. If adding an outer proxy, configure a trusted proxy chain before relying on forwarded IPs; otherwise clients will share that proxy's IP quota.

Never put live secrets in `.env.example` or commit `.env`. Revoke any bot token or password previously exposed in source or chat, even after removing it from files. Telegram OTP proves access to a linked Telegram account; the phone number is self-reported and is not independently verified by SMS.
