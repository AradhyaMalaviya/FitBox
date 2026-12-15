# FitBox contributor guide

FitBox helps people choose exercises, record workouts, plan Indian meals and meet training partners. Start with the [README](README.md), [product requirements](FitBox_PRD.md) and [synopsis](FitBox_Synopsis.md). The production site is [fitbox-cto.pages.dev](https://fitbox-cto.pages.dev/). GitHub uses the main branch of AradhyaMalaviya/FitBox.

## Start here

Use Node.js 22.16.0 from `.nvmrc` and npm. Run `npm install`, copy `.env.example` to `.env`, supply both public Supabase values and run `npm run dev`. See [requirements.md](requirements.md) for setup. Keep package-lock.json in sync. Keep requirements.txt comments-only.

The app uses React 18, TypeScript, Vite 8, React Router, TanStack Query, Tailwind and Supabase. Use the existing UI components, form validation and shared hooks. Keep the current TypeScript settings. Import shared files with the @/ alias. Read frontend environment settings through src/lib/env.ts.

## Where to work

| Area | Start here | What to preserve |
| --- | --- | --- |
| Navigation | src/App.tsx and src/components/ProtectedRoute.tsx | Lazy pages above the catch-all route and safe return paths after entry |
| Account screens | src/pages/Auth.tsx, LandingPage.tsx, ResetPassword.tsx and src/components/AuthLayout.tsx | One responsive layout, inline errors, visible labels, password controls and guest entry |
| Sessions | src/contexts/AuthContext.tsx and src/lib/authSchemas.ts | Profile retry, recovery checks and protection against late responses after sign-out |
| Training | src/contexts/WorkoutContext.tsx and src/hooks/useWorkoutSave.ts | Restore the correct owner's workout and leave failed saves available to retry |
| Muscle map | src/components/muscle-map and src/components/exercise | Keep video failures inside the player with an inline fallback and error boundary |
| Nutrition | src/pages/Onboarding.tsx, NutritionQuestionnaire.tsx and NutritionRoadmap.tsx | Respect dietary choices, allergy settings and owner-specific preferences |
| GymBuddy | src/pages/GymBuddy*, src/hooks/useGymBuddy*, src/components/gymbuddy | Guest demo, member privacy, discovery, matches, chat and shared logs |
| Assistants | src/components/FitnessChat.tsx and ProjectAssistantChat.tsx | Keep account routes clear and avoid covering GymBuddy actions on small screens |

## Account and data rules

- Supabase Auth manages sessions. Let the route guard wait for a real profile before opening a member page. Never substitute a login ID for a missing workout profile. Keep sign-in errors specific to the reported failure.
- Use the account ID (auth.users.id) for GymBuddy. Use the profile ID (public.profiles.id) for workout saves. The unique index on profiles.auth_user_id supports the new-account trigger. Preserve the migration dated 20261215110000 and all earlier migrations.
- Active workouts use a separate browser key per member or guest session. Do not assign a legacy shared workout to an unknown owner. Completed guest history is browser-local and capped at 20 entries.
- Guests can visit /auth. Keep guest identifiers out of member queries. A password reset needs a recovery session. Keep /auth and /reset-password on the production redirect allowlist.
- Store preferences through the existing Supabase flow and local fallback. Update the preference schema when adding fields. Avoid the development-only onboarding mock.

## GymBuddy

Search and filters live in src/lib/gymBuddyDiscovery.ts. The filter controls live in src/components/gymbuddy/GymBuddyFilters.tsx. Filtering preserves the candidate order. A separate file, src/lib/compatibilityScore.ts, calculates compatibility from goals (30), experience (20), split (20), time (20) and location (10). Browsing and saving a card leave the connection decision to the user.

## Chat behavior

Project Assistant answers app and code questions using the bundled project guide. Members can ask Cloud Coach open-ended questions. Guests get labeled local help in the coach tab. Local Trainer uses the exercise catalog on the device. Both fitness tabs support explicit requests like "Add bench 3x10", food lookups and estimates. The browser handles these actions in src/lib/ai/toolCallingRouter.ts. A generated text reply cannot change a workout. Keep service errors visible and never simulate a cloud reply.

Demo profiles and messages live in src/lib/mockDatabase.ts with local images under public/images/gymbuddy. Keep fictional partners separate from member discovery. A member match needs mutual interest. Prevent duplicate matches and repeated messages when live updates arrive. WorkoutInvite prepares an editable message. Only Send should deliver it.

## Services and generated files

- The fitness-chat function streams coaching through the Lovable gateway. The project-assistant function uses Gemini directly. get-trainer-contact handles authorized contact lookups. Check supabase/config.toml and each function's own authorization checks before changing access.
- Keep provider and service-role keys server-side. Never print secrets or commit local environment files. Add new timestamped migrations without renaming earlier files. Review the linked project and dry run before database changes.
- Keep public feature descriptions in scripts/build-project-knowledge.mjs and shared on-device answers in src/lib/ai/fitboxHelp.ts aligned with the app. Keep internal notes, credentials, private records and raw configuration out of assistant knowledge.
- Run `npm run build:knowledge` after changes to docs, routes, catalogs or features. Include both generated guides in the commit (src/data/projectKnowledge.ts and supabase/functions/_shared/publicGuide.ts). The build checks for stale guides. Publish updates to the two chatbot functions separately from the website. Leave generated build files, node_modules and eslint-report.txt alone.

## Before publishing

1. Run `npm run lint`, `npm run test:all` and `npm run build`. Check the changed screens in a browser at desktop and phone widths.
2. Try guest refresh, sign-in from a protected link, sign-out and account switching. For recovery, use a dedicated test inbox. Check demo filters, a match, an invitation draft and workout restoration. Report any untested live flows.
3. For an approved release, verify the pushed main revision and publish its build to Cloudflare Pages project fitbox. Use `npm run deploy:pages` from a clean checkout. Supabase changes ship separately.
4. Confirm the production deployment revision, compare the live assets with the build and test direct routes on the canonical domain. Keep the full README walkthrough in its own paragraph so GitHub renders the player.
