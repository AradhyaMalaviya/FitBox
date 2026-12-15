# FitBox

**Plan a workout, track each set, and build meals around the foods you eat.**

FitBox is a fitness and nutrition web app built around how people in India eat and train. Start by choosing a muscle on the interactive anatomy map, find exercises that match your equipment, and log your sets in the same app. Between sessions, you can plan meals with Indian staples, look up a stretch, or find a training partner through GymBuddy.

**[Open FitBox](https://fitbox-cto.pages.dev/)** · [Try your first workout](#try-your-first-workout) · [Explore the features](#what-you-can-do) · [Run locally](#run-locally)

## Choose how to start

[Open the new entry screen](https://fitbox-cto.pages.dev/auth) on your phone or computer. The coach and project assistant appear after you enter FitBox.

- **Continue as Guest** to try the muscle map, log a workout or explore GymBuddy with fictional partners. Enter a display name. You can return to Sign In later.
- **Sign Up** with your email, name, username and password to save workouts to your profile. If FitBox asks you to confirm your email, follow the link in your inbox.
- **Sign In** to return to the page you wanted. If you forgot your password, choose **Forgot password?** and open the latest link in your inbox. If your profile fails to load, choose **Retry**.

## Full walkthrough

Follow a chest-day session from picking a muscle and filtering by equipment to logging 40 kg for 10 reps and saving the workout. The second half covers recovery, Indian meals, the fitness coach, weekly routines, and GymBuddy. The video shows the earlier sign-in and GymBuddy screens.

**1 min 45 sec · 1920 × 1080 · 30 fps**

https://github.com/user-attachments/assets/4121d937-6549-46d5-93b0-3377cabe0b19

[Open the original MP4](artifacts/demo-video/fitbox-walkthrough-1080p.mp4)

## Try your first workout

1. Open the [workout library](https://fitbox-cto.pages.dev/workouts), choose **Continue as Guest**, and enter a display name.
2. Pick a template and select **Start Workout**. FitBox fills in the exercises, sets, and target reps.
3. Enter your weight and reps, mark a set complete, then choose **Finish → Finish & Save**.

Refresh the page during a workout and FitBox restores your session. Each member and guest session has its own unfinished workout on that device. The browser keeps the latest 20 completed guest workouts. On a shared device, remember that this guest history can remain after sign-out.

## Try GymBuddy

Open [Discover](https://fitbox-cto.pages.dev/gymbuddy/discover), search by name or area and filter by goal, experience, time or workout split. Save a profile for later, skip it or choose **Connect**.

**In the guest demo**, Connect opens a sample match. Try a chat, log a shared workout or revisit skipped profiles. The sample partners are fictional and nobody receives your messages.

**With an account**, set up your profile and choose who can find you in Settings. When both people connect, open **Matches** and choose **Plan workout** in chat. Pick a place and a future time, then choose **Add to message**. Review the draft before sending it.

## What you can do

| If you want to… | Use |
| --- | --- |
| Find an exercise for a specific muscle | Select a muscle on the [anatomy map](https://fitbox-cto.pages.dev/dashboard) or browse the [exercise library](https://fitbox-cto.pages.dev/exercises). Filter by equipment and review form cues and videos where available. |
| Plan one session or an entire week | Choose from the [workout library](https://fitbox-cto.pages.dev/workouts) or [multi-day routines](https://fitbox-cto.pages.dev/routines). Use the [workout generator](https://fitbox-cto.pages.dev/generator) to build a session around the muscles and equipment you choose. |
| Keep track of what you lifted | Use the [workout tracker](https://fitbox-cto.pages.dev/workout/active) to log sets, reps, and weight. An active session survives a page reload. |
| Plan meals around familiar foods | Use the [nutrition roadmap](https://fitbox-cto.pages.dev/nutrition/roadmap) to set a goal and diet preference, estimate calories and macros, and compare foods such as dal, paneer, and soya chunks. Choose **I want the plan to avoid my allergens** during onboarding to filter suggestions using your saved allergies. |
| Estimate a lift or plan recovery | Use the [calculators](https://fitbox-cto.pages.dev/tools) for one-rep max, calorie, and macro estimates. Browse [stretches](https://fitbox-cto.pages.dev/stretches) by muscle and read [training and recovery guides](https://fitbox-cto.pages.dev/articles). |
| Find a training partner | Compare goals, workout splits, schedules, and locations in [GymBuddy](https://fitbox-cto.pages.dev/gymbuddy/discover). Members who match can message and log shared sessions. |

The blue **fitness coach** button opens Cloud Coach and Local Trainer. Cloud Coach can find exercises, estimate macros, and add movements to an active workout. Local Trainer handles basic exercise and warm-up questions in the browser. The orange **project assistant** answers questions about how FitBox works and where its code lives.

## Run locally

Use **Node.js 22.16.0**, pinned in [.nvmrc](.nvmrc), plus npm and a Supabase project.

```sh
git clone https://github.com/AradhyaMalaviya/FitBox.git
cd FitBox
npm install
```

In the repository root, copy [.env.example](.env.example) to `.env` using `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` in Bash. Set these values from your Supabase project.

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

Start with `npm run dev` and open the URL printed by Vite. The default is [http://localhost:5173](http://localhost:5173). Both public client values are required for development and production builds.

<details>
<summary>Set up the database and hosted features</summary>

Install the Supabase CLI and run these commands from the repository root. Substitute your project reference and review the dry run before applying migrations.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --dry-run
supabase db push
```

The migrations set up accounts, workout saves and GymBuddy. The December registration fix links one profile to each account. For email links, allow your site's exact `/auth` and `/reset-password` URLs in Supabase. See [requirements.md](requirements.md) for local testing and hosted features.

| Edge Function | What it powers | Configuration in Supabase |
| --- | --- | --- |
| `fitness-chat` | Cloud Coach streaming through the Lovable AI Gateway | Set `LOVABLE_API_KEY` |
| `project-assistant` | Questions about the FitBox codebase through Gemini | Set `GEMINI_API_KEY` |
| `get-trainer-contact` | Authorized lookups of trainer contact details | Uses the Supabase-provided URL, anon key, and service-role key |

```sh
supabase functions deploy fitness-chat
supabase functions deploy project-assistant
supabase functions deploy get-trainer-contact
```

Store provider keys in Supabase Edge Function secrets. Vite includes `VITE_` variables in the browser bundle, so keep provider and service-role keys on the server.

</details>

## How FitBox is built

FitBox is a React and TypeScript single-page app. Vite builds the frontend, React Router handles navigation, and TanStack Query manages server data. Tailwind CSS, shadcn/ui, and Radix UI make up the interface. Supabase provides authentication, PostgreSQL, Realtime, Storage, and Edge Functions.

| Area | Where to start |
| --- | --- |
| Pages and navigation | [Routes](src/App.tsx) · [Page components](src/pages/) |
| Muscle map and exercise data | [Map components](src/components/muscle-map/) · [Exercise catalog](src/data/exercises.ts) · [Search services](src/lib/services/) |
| Workout state and saves | [Workout context](src/contexts/WorkoutContext.tsx) · [Save logic](src/hooks/useWorkoutSave.ts) |
| Nutrition and preferences | [Indian food catalog](src/data/indianFoodDatabase.ts) · [Nutrition preferences](src/lib/nutritionPreferences.ts) · [Allergen filtering](src/lib/foodAllergens.ts) |
| Account access | [Entry screen](src/pages/Auth.tsx) · [Session handling](src/contexts/AuthContext.tsx) · [Recovery](src/pages/ResetPassword.tsx) |
| GymBuddy | [Search and filters](src/lib/gymBuddyDiscovery.ts) · [Compatibility scoring](src/lib/compatibilityScore.ts) · [Partner data](src/hooks/useGymBuddy.ts) |
| Backend | [Database migrations](supabase/migrations/) · [Edge Functions](supabase/functions/) · [Supabase client and types](src/integrations/supabase/) |

For deeper project context, see the [product requirements](FitBox_PRD.md) and [project synopsis](FitBox_Synopsis.md).

<details>
<summary>Development commands and deployment</summary>

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check the source with ESLint. |
| `npm run test:all` | Run the fixes, beta, deeper runtime, and AI tool suites. |
| `npm run build` | Type-check and write the production bundle to `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run build:knowledge` | Refresh the project assistant’s bundled context after documentation or route changes. |
| `npm run upload:exercise-media` | Upload exercise assets to Supabase Storage using a server-side service-role key. |

The live frontend is hosted on Cloudflare Pages as `fitbox`. From an authenticated maintainer checkout on `main`, `npm run deploy:pages` builds and uploads `dist/` through Wrangler. Deploy Supabase migrations and Edge Functions separately. [Cloudflare Pages guide](CLOUDFLARE_PAGES_DEPLOYMENT.md) · [Vercel setup guide](VERCEL_DEPLOYMENT.md)

</details>

## Maintainer and license

FitBox is maintained by **Aaradhya Malaviya**. [GitHub](https://github.com/AradhyaMalaviya) · [LinkedIn](https://www.linkedin.com/in/aaradhyamalaviya/)

Proprietary. Copyright © 2026 Aaradhya Malaviya. All rights reserved.
