# Workout and GymBuddy verification

Use Node 22 with the app's normal Vite environment variables. From the repository root, run `npm ci` and `npx playwright install chromium` on a new machine.

- `npm run test:behavior` runs the database tests, builds the app and launches the browser tests.
- `npm run test:db` runs the PostgreSQL fixtures alone. They create an in-memory PGlite instance with controlled auth identities, the workout and GymBuddy migrations and a simulated match update failure. PGlite tests sequential transactions.
- `npm run test:browser` builds and tests the release bundle in mobile-sized Chromium. Guest flows use real browser storage. Signed-in tests use synthetic sessions and intercepted Supabase responses. The tests use an isolated browser context and block external HTTP requests.
- `npm run test:all` runs the original four verification suites separately.

## Release checks

Coordinate the frontend rollout with `20261220000000_atomic_gymbuddy_sessions.sql`. The new client needs both database functions. The migration retires direct writes to session logs and direct updates to matches for app roles, so old clients must refresh.

In a disposable staging database, log the same calendar day concurrently from two authenticated members of one match and retry both requests. Expect one row per member, the same session ID on each member's retry, and one shared week. Test a nonmember separately. A failed transaction must leave both logs and match unchanged. The shared clock uses Monday in UTC and retains each selected calendar date.

In a staging browser, complete a workout, open its history on a second device with the same account, edit a set, and confirm the edit after refresh. Check another account cannot see that workout. Library items and weekly plans are local to the account and browser. Older browser data requires explicit import from the workout library or guest history.
