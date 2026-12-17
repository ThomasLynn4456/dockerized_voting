# Local development

Run Compose commands from the repository root. For a new setup, copy `.env.example` to `.env`, set local credentials, and use `APP_PORT=3000` for the URLs below. Keep any existing `.env` settings. `TELEGRAM_BOT_TOKEN` is required for real Telegram delivery.

```sh
docker compose up -d --build
docker compose ps
curl -fsS http://localhost:3000/api/test
```

Open `http://localhost:3000/` for student sign-in and `http://localhost:3000/login` for admin. Use the configured `APP_PORT` if it differs. For a phone on the same Wi-Fi, use the computer's current LAN address and that port.

| Task | Command |
| --- | --- |
| Start existing images | `docker compose up -d` |
| Apply frontend source changes | `docker compose up -d --build --no-deps frontend` |
| Apply backend source changes and reconnect the proxy | `docker compose up -d --build --force-recreate backend frontend` |
| Restart the same app images | `docker compose restart backend frontend` |
| Stop the stack | `docker compose stop` |
| Inspect recent startup logs | `docker compose logs --tail=80 backend frontend` |

A restart reuses the built image. If the browser shows an older layout, check the address, rebuild the frontend, then verify the served page. A standalone Vite dev server also uses port 3000 and expects a backend reachable at `localhost:8080`. Compose keeps the backend port private.

## Checks

From `frontend/`, run:

```sh
npm ci
npm run lint
npm run build
node --test tests/*.test.js
```

After a UI rebuild, check the affected route and a read-only API such as `/api/titles/voting-time`. For student sign-in, simulate the Telegram connection and code delivery. Check the code popup and the returning student’s voted titles. Use temporary data for vote or token tests.

The Docker backend includes ImageMagick (`convert`) for responsive home gallery photos, including HEIC. Install ImageMagick with HEIC support when running the backend directly outside Docker. Derivatives are generated lazily in `candidates_images/.home-thumbnails/`; no database migration is needed for exhibition rooms.

Backend tests use MySQL, including the tests for concurrency and legacy schema upgrades. With Java 21 available, run `./mvnw -B test` from `backend/Gp3/` with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` pointing to a disposable test database. For Docker-only setups, run from the root:

```sh
docker build --target test -f backend/Gp3/Dockerfile -t voting-backend-test .
docker run --rm -d --name voting-test-db -e MYSQL_DATABASE=voting_test -e MYSQL_ROOT_PASSWORD=local-test-only mysql:8.4
docker logs voting-test-db
```

Once MySQL is ready on port 3306, run the suite and stop the test database:

```sh
docker run --rm --network container:voting-test-db \
  -e 'DB_URL=jdbc:mysql://127.0.0.1:3306/voting_test?useSSL=false&allowPublicKeyRetrieval=true' \
  -e DB_USERNAME=root -e DB_PASSWORD=local-test-only \
  voting-backend-test ./mvnw -B test
docker stop voting-test-db
```

Keep the app's `mysql_data` volume and `candidates_images/` between builds. Use [DEPLOY_EC2.md](DEPLOY_EC2.md) for public deployment and configuration details.
