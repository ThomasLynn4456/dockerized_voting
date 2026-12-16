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
| Welcome page editor, `/dashboard` | `components/WelcomeEditor.jsx`, `services/welcomeContent.js` | `WelcomeController`, `ElectionSettingService`, `ImageStorageService` |
| Student home and ballots, `/home`, `/boy`, `/girl` | `pages/Home.jsx`, `pages/StudentBallot.jsx` | `VoterController`, `TitleController`, `CandidateController` |
| Student ballot themes and admin Appearance | `components/StudentBallotView.jsx`, `components/BallotAppearance.jsx`, `utils/ballotAppearance.js` | `AppearanceController`, `ElectionSettingService`, `src/main/resources/ballot-themes.json` |
| Admin, `/login` and `/dashboard` | `pages/Login.jsx`, `utils/loginFeedback.js`, `components/RequireAdmin.jsx`, `pages/Dashboard.jsx` | `AuthController`, `SecurityConfig` |
| Candidates, category totals, deadlines, and results, `/dashboard` and `/result` | `components/CategoryVoteTables.jsx`, `pages/Result.jsx`, `utils/dashboardResults.js`, `utils/votingTime.js` | `CandidateController`, `ImageStorageService`, `TitleController`, `TitleTableService`, `ElectionSettingService` |
| Vote weighting, `/dashboard` | `components/VoteWeightEditor.jsx`, `services/voteWeights.js` | `VoteWeightController`, `ElectionSettingService`, `TitleController` |
| Teacher access, `/dashboard` and `/teacher-vote?token=…` | `components/TeacherAccess.jsx`, `utils/teacherQr.js`, `pages/TeacherVotePage.jsx` | `TeacherTokenController`, `TeacherVoteTokenService`, `TitleController` |

## Behavior to preserve

- Students connect Telegram through `/api/telegram/launch`. `/api/telegram/link/status` reports the connection state. `POST /api/voters/request-otp` uses the Telegram account linked to that browser. The six-box popup sends only the code to `POST /api/voters/verify-otp` in the browser that requested it.
- `GET /api/voters/me` identifies a signed-in student and returns their voted titles. At `/`, returning students see **Continue to ballot**. `/welcome` resumes their session at `/home`. Each Telegram account has one voter record for sign-in. On startup, `VoterSchemaCompatibility` assigns saved Telegram links to voter records and combines voted titles from duplicate records for the same account. Legacy rows and candidate tallies are retained.
- `JSESSIONID` identifies the server session. Successful student OTP verification sets a six-hour inactivity timeout. Administrator sessions use the server default, including when the same browser signs in as an administrator. A backend restart or logout ends the session. MySQL retains the voter’s title history and the candidate tallies. Each student record can submit once per title across sessions.
- Admin sign-in uses `POST /api/auth/login`, with session checks at `GET /api/auth/session`. Teacher passes are generated in batches of 1–100, expire after three hours, and export as PNGs or a ZIP. `POST /api/teacher/verify` starts the teacher session.
- `TitleTableService` manages per-title candidate rows with separate student and teacher vote counts. Both ballots start closed on backend startup, and the admin must explicitly open them from the schedule panel. `TitleController` enforces closure and deadlines and uses transactions and row locks for vote and winner updates. `GET /api/titles/result-leaders` returns published winners for the results page.
- The student home, both ballots, and the admin dashboard refresh `GET /api/titles/voting-time` every 8 seconds while visible and recheck when the page regains focus or connectivity. Successful schedule saves notify other tabs in the same browser immediately. `PUT /api/titles/voting-time` preserves the saved deadline when only changing the open or closed state, and reopening clears a deadline that has already expired. Ballot catalogs, appearance, and welcome content refresh every 30 seconds and on same-browser admin saves.
- Dashboard → Vote weighting requires the signed-in admin to confirm their username or email and password for each save. `GET /api/titles/vote-weights` reads the saved split. Admin-only `PUT /api/titles/vote-weights` verifies the credentials with a per-account rate limit and stores the student share in `election_settings.student_vote_weight`. The starting split is 60% students and 40% teachers. Winner publication validates against the saved split. Published results use their recorded weights.
- Dashboard → Appearance previews the ballot themes and navbar colors from `ballot-themes.json`. Navbar colors includes the page background from each ballot palette as a separate preset. `GET /api/titles/appearance` returns the published IDs and palettes with `Cache-Control: no-store`. Admin-only `PUT /api/titles/appearance` publishes a ballot theme and accepts an optional `navbarColorId` to publish both together. Admin-only `PUT /api/titles/appearance/navbar` publishes a navbar color independently. Hibernate adds the nullable settings columns on startup. The ballot defaults to Sky Blue + Sunflower, and the navbar defaults to matching the published ballot theme’s main action color.
- Dashboard → Appearance → Ballot header edits the shared student ballot title, layout, font, title size, and logo. Admin-only multipart `PUT /api/titles/appearance/header` saves the header in the election settings and streams the raster logo to the existing image directory. This endpoint has no configured logo size cap. The public appearance response includes the published header. The status badge below the title continues to use the live voting schedule.
- Candidate photo and gallery uploads use a raster image allowlist. `ImageStorageService` checks file headers when saving and serving photos. SVGs are excluded from candidate uploads and image responses.
- Dashboard → Welcome page publishes the sign-in introduction and photo. Public `GET /api/welcome` returns the current content without caching. Admin-only multipart `PUT /api/welcome` saves the intro and optional photo in the election settings and existing image storage. A blank intro hides the text. Restoring the default photo uses the bundled campus image. Hibernate creates the nullable settings columns on startup.
- Browser API writes use session CSRF tokens from `GET /api/auth/csrf`. Rate limits return HTTP 429 with `Retry-After`. The limiter runs per backend instance, and the admin login shows a countdown. Settings are documented in [DEPLOY_EC2.md](DEPLOY_EC2.md#request-security).
- Hibernate uses `ddl-auto=update`, with extra startup schema handling in the Java code. SQL files under `src/main/resources/db/migration/` are reference migrations without an active Flyway runner.

For commands and verification, see [DEVELOPMENT.md](DEVELOPMENT.md).
