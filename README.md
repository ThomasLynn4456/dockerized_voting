# MTU Freshers’ Welcome Voting

A dockerized voting app for Mandalay Technological University’s Freshers’ Welcome. Students sign in with Telegram to vote for title candidates (Mr/Ms and other titles). Teachers vote through time-limited QR passes. Admins manage candidates, categories, voting deadlines, teacher passes, ballot appearance, the welcome page, the home gallery, and published winners.

## Documentation

| Document | Contents |
| --- | --- |
| [PROJECT.md](PROJECT.md) | Feature map: routes, the frontend/backend files behind each feature, and behavior to preserve. |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Local startup, rebuild commands, frontend checks, and backend test setup. |
| [DEPLOY_EC2.md](DEPLOY_EC2.md) | EC2 deployment, environment/security settings, and rate limits. |
| [AGENTS.md](AGENTS.md) | Working rules for coding agents (live paths, search rules, verification). |
| [frontend/README.md](frontend/README.md) | Frontend app overview. |

Read PROJECT.md before changing a feature: it lists the routes, the owning components/controllers, and cross-cutting behavior (session rules, deadlines, CSRF, caching) that must keep working.

## Architecture

Three services behind one published Nginx port (see [docker-compose.yml](docker-compose.yml)):

```
Browser ──> Nginx (frontend)          only service with a host port
             ├── serves the built React bundle, falls back to index.html for client routes
             ├── /api/            ──> backend:8080   (Spring Boot)
             └── /candidates_images/ ─> backend (uploaded photos)
                        │
                        └──> MySQL 8.4 (private, persisted in the mysql_data volume)
```

- **Frontend** — React 19 + Vite in [frontend/src](frontend/src). Routes live in `App.jsx`: `/` is student sign-in, `/login` is admin sign-in, and the other pages hang off those. All API writes go through `frontend/src/services/apiFetch.js` so they carry session cookies and CSRF tokens.
- **Backend** — Java 21, Spring Boot, Spring Security, Hibernate/JPA in [backend/Gp3](backend/Gp3) (sources under `src/main/java/com/voting/Gp3/`). Authorization, deadline checks, and one-vote-per-title enforcement live here, never in the client.
- **Database** — MySQL 8.4. Hibernate runs with `ddl-auto=update`; SQL files under `src/main/resources/db/migration/` are reference migrations without an active Flyway runner. `candidates_images/` is bind-mounted into the backend for photo storage.
- **Legacy** — the `Voting/` folder is an earlier static prototype that current images do not serve.

## Quick start

Requires Docker and a `.env` next to `docker-compose.yml`:

```sh
cp .env.example .env        # then set local credentials; APP_PORT=3000 works well
docker compose up -d --build
curl -fsS http://localhost:3000/api/test
```

Open `http://localhost:3000/` (students) and `http://localhost:3000/login` (admins). After editing frontend or backend sources, rebuild the affected service — see the command table in [DEVELOPMENT.md](DEVELOPMENT.md).

## Checks

From `frontend/`:

```sh
npm run lint
npm run build
node --test tests/*.test.js
```

Backend tests need a disposable MySQL database; the exact Docker-based commands are in [DEVELOPMENT.md](DEVELOPMENT.md#checks).

## Working on this repo

- Treat `frontend/src/`, `backend/Gp3/src/`, and the root `docker-compose.yml` as the live app. Skip `node_modules/`, `dist/`, `target/`, and `Voting/` in searches.
- Keep the app’s `mysql_data` volume and `candidates_images/` between builds.
- Docker serves a built bundle, so rebuild the affected service to preview source changes, then verify the route at phone and desktop widths.
- Keep credentials, OTPs, and teacher pass tokens out of tool output, docs, and commits; read config names from [.env.example](.env.example).
