# FitBox

FitBox takes you from choosing an exercise to logging the last set. Pick a muscle on the anatomy map, start a workout with its sets and reps already filled in, and record what you lifted. Between sessions, you can plan meals around Indian staples or find a training partner through GymBuddy.

**[Open FitBox](https://fitbox-cto.pages.dev/)** · [Watch the walkthrough (3m 04s)](artifacts/demo-video/complete-project-end-to-end-demonstration.mp4) · [Run locally](#run-locally) · [Explore the code](#explore-the-code)

[![Animated preview of the FitBox walkthrough. Select the preview to open the full video.](artifacts/demo-video/demo-preview.gif)](artifacts/demo-video/complete-project-end-to-end-demonstration.mp4)

## Try your first workout

1. Open the workout library, choose **Continue as Guest**, and enter a display name. [Workout library](https://fitbox-cto.pages.dev/workouts)
2. Open a template and select **Start Workout**. The tracker opens with the exercises, sets, and target reps from that template.
3. Enter your weight and reps, mark at least one set complete, then finish the session and select **Finish & Save**.

Guest mode keeps the latest 20 saved workouts in that browser. Sign in to save completed workouts to your FitBox profile or use GymBuddy with other members.

## Explore FitBox

| Area | What you can do |
| --- | --- |
| [Muscle map](https://fitbox-cto.pages.dev/dashboard) and [exercise library](https://fitbox-cto.pages.dev/exercises) | Select a muscle to find movements that train it. Filter by equipment, open the exercise instructions, and watch a demo where available. |
| [Workouts](https://fitbox-cto.pages.dev/workouts) and [routines](https://fitbox-cto.pages.dev/routines) | Pick a single session or follow a multi-day program. The tracker keeps your active workout between page reloads. |
| [Nutrition roadmap](https://fitbox-cto.pages.dev/nutrition/roadmap) | Set a goal and diet preference, review calorie and macro targets, and explore meals built around foods such as dal, paneer, and soya chunks. During onboarding, select **I want the plan to avoid my allergens** to filter suggestions using your saved allergies. |
| [Training calculators](https://fitbox-cto.pages.dev/tools) | Estimate a one-rep max, daily calorie needs, macro targets, body fat, or the energy used in a workout. |
| [GymBuddy](https://fitbox-cto.pages.dev/gymbuddy/discover) | Compare training goals, experience, workout splits, schedules, and location. Mutual matches can message and log shared sessions. |
| [Stretches](https://fitbox-cto.pages.dev/stretches) and [articles](https://fitbox-cto.pages.dev/articles) | Look up a stretch for the muscles you trained or read about training and recovery. |

The **fitness coach** can help find an exercise, estimate macros, or add a movement to your active workout. The **project assistant** answers questions about FitBox itself, including where a feature lives in the code.

## Run locally

Use Node.js **22.16.0** (pinned in [.nvmrc](.nvmrc)), npm, and a Supabase project. For an existing checkout, start with `npm install` in the directory containing `package.json`.

```sh
git clone https://github.com/AradhyaMalaviya/FitBox.git
cd FitBox
npm install
```

Copy [.env.example](.env.example) to `.env` in the repository root. In PowerShell, use `Copy-Item .env.example .env`. In Bash, use `cp .env.example .env`. Fill in your project's two public client values.

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

Start the app with `npm run dev`. Vite opens `http://localhost:5173` by default and prints the address it uses if that port is occupied. Both client values are required for development and production builds.

### Set up a new Supabase project

With the Supabase CLI installed, run the following from the repository root. Replace `YOUR_PROJECT_REF` with the reference for your own project. Review the pending migrations in the dry run before applying them.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --dry-run
supabase db push
```

The migrations create the database tables, access policies, and functions for features such as workout saves and GymBuddy. For the hosted assistants and trainer contact, configure the function environment and deploy the corresponding Edge Functions.

| Edge Function | Purpose | Server-side configuration |
| --- | --- | --- |
| `fitness-chat` | Streams fitness coaching through the Lovable AI Gateway | Set `LOVABLE_API_KEY` |
| `project-assistant` | Answers repository questions through the Gemini API | Set `GEMINI_API_KEY` |
| `get-trainer-contact` | Looks up trainer contact details for authorized requests | Uses the Supabase-provided URL, anon key, and service-role key |

```sh
supabase functions deploy fitness-chat
supabase functions deploy project-assistant
supabase functions deploy get-trainer-contact
```

Set provider keys in your Supabase project's Edge Function secrets. Vite embeds `VITE_` variables in the browser bundle. Keep provider and service-role keys on the server.

## Explore the code

FitBox is a React and TypeScript single-page app built with Vite. React Router handles navigation, TanStack Query manages server data, and Tailwind CSS and Radix UI power the interface. Supabase provides authentication, PostgreSQL, Realtime, Storage, and Edge Functions.

| If you're working on… | Start here |
| --- | --- |
| A screen or navigation | [Route definitions](src/App.tsx) · [Page components](src/pages/) |
| Workout tracking and persistence | [Active workout state](src/contexts/WorkoutContext.tsx) · [Save logic](src/hooks/useWorkoutSave.ts) |
| Exercise discovery or meal suggestions | [Built-in catalogs](src/data/) · [Search services](src/lib/services/) · [Allergen matching](src/lib/foodAllergens.ts) |
| GymBuddy matching | [Compatibility scoring](src/lib/compatibilityScore.ts) · [GymBuddy data access](src/hooks/useGymBuddy.ts) |
| Backend behavior | [Database migrations](supabase/migrations/) · [Edge Functions](supabase/functions/) · [Supabase client and types](src/integrations/supabase/) |

### Development commands

| Command | What it does |
| --- | --- |
| `npm run lint` | Checks the source with ESLint. |
| `npm run test:all` | Runs all four suites covering fixes, beta workflows, deeper runtime checks, and AI tools. |
| `npm run build` | Type-checks the app and writes the production bundle to `dist/`. |
| `npm run preview` | Serves the production bundle locally after a build. |
| `npm run build:knowledge` | Refreshes the project assistant's bundled context after documentation or route changes. |
| `npm run upload:exercise-media` | Uploads exercise assets to Supabase Storage using a server-side service-role key. |

## Deployment

The live app runs on Cloudflare Pages under the project name `fitbox`. From an authenticated maintainer checkout on `main`, `npm run deploy:pages` builds the frontend and uploads `dist/` with Wrangler. Database migrations and Edge Functions are deployed separately to Supabase. [Cloudflare Pages guide](CLOUDFLARE_PAGES_DEPLOYMENT.md) · [Vercel setup guide](VERCEL_DEPLOYMENT.md)

## Maintainer and license

FitBox is maintained by **Aaradhya Malaviya**. [GitHub](https://github.com/AradhyaMalaviya) · [LinkedIn](https://www.linkedin.com/in/aaradhyamalaviya/)

Proprietary. Copyright © 2026 Aaradhya Malaviya. All rights reserved.
