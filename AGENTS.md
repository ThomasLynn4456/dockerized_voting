# Agent guide

This repository is the MTU Freshers’ Welcome voting app. Use [PROJECT.md](PROJECT.md) to locate routes, features, and their owners. Open [DEVELOPMENT.md](DEVELOPMENT.md) for local startup, rebuilds, and tests, and [DEPLOY_EC2.md](DEPLOY_EC2.md) for deployment and security settings.

- Start with `git status --short`. Preserve edits already in the worktree. Use `rg` in the affected source folders and read the relevant sections. Skip `node_modules/`, `dist/`, `target/`, and the legacy `Voting/` site during routine searches.
- Treat `frontend/src/`, `backend/Gp3/src/`, and the root `docker-compose.yml` as the live app. Route `/` is student sign-in. Route `/login` is admin sign-in.
- Reuse `frontend/src/services/apiFetch.js` for API requests so writes include session cookies and CSRF protection. Keep authorization, deadline checks, and vote uniqueness on the server.
- Keep credentials, OTPs, and teacher pass tokens out of tool output, docs, and assistant replies. Read config names from `.env.example`. Use a disposable database for integration tests and simulated Telegram delivery for browser checks.
- Verify the affected workflow. For UI changes, check the served route at phone and desktop widths. Docker serves a built bundle, so rebuild the affected service to preview source changes.
- Update only the relevant project notes when a route, contract, or command changes. Link to the source for details and keep session history out of these files.
