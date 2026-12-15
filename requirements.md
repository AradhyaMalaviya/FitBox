# Running FitBox

## To use the app

Open [FitBox](https://fitbox-cto.pages.dev/) in a modern browser. Use **Continue as Guest** to explore with a display name. To save workouts to an account or contact real GymBuddy members, register with an email address you can access.

Allow browser storage to keep your session and unfinished workout after a refresh. Clearing browser data can remove guest history, demo chats and local drafts. Account access, cloud coaching and live partner messages need an internet connection.

## To run a local copy

Use Node.js **22.16.0** from [.nvmrc](.nvmrc), npm and a Supabase project. The app uses React 18, TypeScript and Vite 8. [package.json](package.json) lists the packages and [package-lock.json](package-lock.json) records their exact versions. Python and pip are unnecessary.

1. From the project folder, run `npm install`.
2. Copy [.env.example](.env.example) to `.env`. Leave any existing local settings intact.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using the same Supabase project. Both are required at build time.
4. Run `npm run dev` and open the address printed in the terminal, normally [localhost:5173](http://localhost:5173).
5. Choose Sign Up, Sign In or Continue as Guest. If you already have a session, use a private window to see the entry screen.

A local frontend can write to a live database. Use a separate test project for experiments.

## What each feature needs

| Feature | Setup |
| --- | --- |
| Accounts | Enable email and password access. Apply migrations in order so registration creates one linked profile. |
| Email links | Allow the site's exact /auth and /reset-password addresses in Supabase. For development, add the corresponding localhost URLs to your test project. |
| Workouts and nutrition | Apply the workout save and preference migrations. Keep browser storage available for local drafts and guest history. |
| GymBuddy | Use member profiles and live updates for real matches and messages. Guest mode uses the included sample photos and local demo data. |
| Exercise videos | Configure the exercise-media bucket. The optional upload script needs SUPABASE_SERVICE_ROLE_KEY in a trusted shell. |
| Cloud Coach | Deploy fitness-chat with LOVABLE_API_KEY. Local Trainer handles basic questions in the browser. |
| Project assistant | Deploy project-assistant with GEMINI_API_KEY and refresh the bundled project guide when documentation changes. |
| Trainer contact | Deploy get-trainer-contact with its Supabase server settings and access checks. |

Only the two public frontend settings belong in the browser. Keep private keys out of source control and all VITE_ variables.

## Checking and publishing

Run `npm run build:knowledge` when documents, routes or configuration change. Then run `npm run lint`, `npm run test:all` and `npm run build`. Use `npm run preview` to try the production build locally.

The live site uses Cloudflare Pages project **fitbox**. Its production callbacks are [sign-in](https://fitbox-cto.pages.dev/auth) and [password reset](https://fitbox-cto.pages.dev/reset-password). A reset link must come from a recovery email. Directly visiting that page should explain that a valid link is needed.

Maintainers need Wrangler access for Pages and Supabase CLI access for database or function changes. Review `supabase db push --dry-run` and `supabase config diff` before applying changes. The redirect list also contains earlier deployments. Review it before reusing this configuration for another project.

See [README setup](README.md#run-locally) for the commands and [AGENTS.md](AGENTS.md) for the release checklist.
