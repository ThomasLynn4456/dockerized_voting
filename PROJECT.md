# MTU Freshers’ Welcome Voting

Students sign in with Telegram to vote for title candidates. Teachers use QR passes for their ballot. Admins manage candidates, categories, voting deadlines, teacher passes, and published winners.

## Repository map

| Path | Purpose |
| --- | --- |
| [frontend/src](frontend/src) | React 19 and Vite. Routes live in `App.jsx`, page styles beside each page, and feature pieces in `components/`. |
| [backend/Gp3](backend/Gp3) | Java 21, Spring Boot, Spring Security, Hibernate/JPA, and JDBC. Code is under `src/main/java/com/voting/Gp3/`. |
| [docker-compose.yml](docker-compose.yml) | Starts Nginx, the backend, and MySQL 8.4. Only Nginx publishes a host port. |
| [frontend/nginx.conf](frontend/nginx.conf) | Serves the React build, falls back to `index.html` for client routes, and proxies `/api/` and `/candidates_images/`. |
| [candidates_images](candidates_images) | Images mounted into the backend. MySQL state is stored in the `mysql_data` volume. |
| [Voting](Voting) | Earlier static prototype. The current Docker images do not serve it. |

## Find a feature

Frontend filenames below are relative to `frontend/src/`. Java classes are in `com.voting.Gp3`.

| Feature | Frontend | Backend |
| --- | --- | --- |
| Student sign-in, `/` and `/welcome` | `pages/Welcome.jsx`, `pages/Welcome.css`, `components/StudentOtpDialog.jsx`, `utils/studentSession.js` | `TelegramController`, `TelegramOtpService`, `VoterController` |
| Student home and ballots, `/home`, `/boy`, `/girl` | `pages/Home.jsx`, `pages/StudentBallot.jsx` | `VoterController`, `TitleController`, `CandidateController` |
| Admin, `/login` and `/dashboard` | `pages/Login.jsx`, `utils/loginFeedback.js`, `components/RequireAdmin.jsx`, `pages/Dashboard.jsx` | `AuthController`, `SecurityConfig` |
| Candidates, category totals, deadlines, and results, `/dashboard` and `/result` | `components/CategoryVoteTables.jsx`, `pages/Result.jsx`, `utils/dashboardResults.js`, `utils/votingTime.js` | `CandidateController`, `ImageStorageService`, `TitleController`, `TitleTableService`, `ElectionSettingService` |
| Teacher access, `/dashboard` and `/teacher-vote?token=…` | `components/TeacherAccess.jsx`, `utils/teacherQr.js`, `pages/TeacherVotePage.jsx` | `TeacherTokenController`, `TeacherVoteTokenService`, `TitleController` |

## Behavior to preserve

- Students enter a valid Myanmar mobile number before connecting Telegram. `/api/telegram/link/status` reports the chat linked to the browser session. The server checks that link on `POST /api/voters/request-otp`. After a successful send, the six-box popup submits the code to `POST /api/voters/verify-otp`. Telegram verifies account access. The phone number is self-reported.
- `GET /api/voters/me` identifies a signed-in student. At `/`, returning students see **Continue to ballot**. `/welcome` resumes their session at `/home`. Both entry routes share the phone-only form. `VoterSchemaCompatibility` keeps retired username and major columns nullable on older databases.
- `JSESSIONID` identifies the server session and expires after 30 minutes of inactivity by default. A backend restart or logout ends the session. MySQL retains the voter’s title history and the candidate tallies. Each student record can submit once per title across sessions.
- Admin sign-in uses `POST /api/auth/login`, with session checks at `GET /api/auth/session`. Teacher passes are generated in batches of 1–100, expire after three hours, and export as PNGs or a ZIP. `POST /api/teacher/verify` starts the teacher session.
- `TitleTableService` manages per-title candidate rows with separate student and teacher vote counts. Both ballots start closed on backend startup, and the admin must explicitly open them from the schedule panel. `TitleController` enforces closure and deadlines and uses transactions and row locks for vote and winner updates. `GET /api/titles/result-leaders` returns published winners for the results page.
- Candidate photo and gallery uploads use a raster image allowlist. `ImageStorageService` checks file headers when saving and serving photos. SVGs are excluded from candidate uploads and image responses.
- Browser API writes use session CSRF tokens from `GET /api/auth/csrf`. Rate limits return HTTP 429 with `Retry-After`. The limiter runs per backend instance, and the admin login shows a countdown. Settings are documented in [DEPLOY_EC2.md](DEPLOY_EC2.md#request-security).
- Hibernate uses `ddl-auto=update`, with extra startup schema handling in the Java code. SQL files under `src/main/resources/db/migration/` are reference migrations without an active Flyway runner.

For commands and verification, see [DEVELOPMENT.md](DEVELOPMENT.md).
