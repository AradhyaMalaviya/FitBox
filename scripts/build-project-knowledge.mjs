// Generate only reviewed, public product information. No repository dump, logs or account data.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import createJiti from "jiti";
const root = new URL("../", import.meta.url);
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("src", root)) } });
const { exercises } = jiti("@/data/exercises");
const { allFoods } = jiti("@/data/indianFoodDatabase");
const { WORKOUT_TEMPLATES, ROUTINE_PROGRAMS } = jiti("@/data/workoutTemplates");
const { FITNESS_ARTICLES } = jiti("@/data/fitnessArticles");
const { stretches } = jiti("@/data/stretches");
const { sensitiveText } = jiti("../supabase/functions/_shared/chatPrivacy.ts");

const pages = {
  "/dashboard": "Choose a muscle on the front or back of the body map and narrow exercises by equipment.",
  "/auth": "Use Sign In, Sign Up or Continue as Guest. Sign Up asks for email, full name, username and password. Confirm by email if prompted. Guests can come here to join.",
  "/reset-password": "Choose Forgot password? on Sign In, enter your email and open the latest emailed link. Enter the new password twice on the reset screen. Never paste the link into chat.",
  "/onboarding": "Choose your goal, diet, allergies, meals and training time. The dashboard has Start onboarding.",
  "/exercises": "Browse exercises by muscle or equipment. Open a movement for its form instructions and available videos.",
  "/workouts": "Choose a single workout template and select Start Workout to load exercises, sets and reps.",
  "/routines": "Choose a multi-day routine. Review the schedule and select a training day.",
  "/generate-workout": "Choose your level and body parts to build a workout from the exercise library.",
  "/generator": "Use the workout generator to plan a training split around your schedule.",
  "/history": "Open Workout history from the dashboard to filter completed sessions by date or exercise. Open a session to correct sets, rename, repeat or delete it.",
  "/workout/active": "Start a workout, add exercises, record weight and reps, mark sets complete, then choose Finish and Finish & Save. An unfinished session stays in this browser for its owner. Guest history keeps up to 20 completed workouts locally. Sign in to save new workouts to your profile.",
  "/nutrition": "Explore meal planning and Indian foods. Use the questionnaire to set goals and the roadmap to review your plan.",
  "/nutrition/questionnaire": "Enter your goals, activity and dietary preferences for a meal plan.",
  "/nutrition/roadmap": "Review calorie and macro estimates, food choices and alternatives. Save allergies in onboarding and opt in to allergen filtering.",
  "/tools": "Use the calculators for one-rep max, calories, macros, body fat and workout calorie burn.",
  "/stretches": "Browse stretches by muscle and review instructions and hold times.",
  "/articles": "Read training, form, recovery and nutrition articles.",
  "/gymbuddy/setup": "Sign in and create your GymBuddy profile with your gym area, goals, experience, split and training times.",
  "/gymbuddy/discover": "Search by name or area. Filter by goal, experience, workout split or time. Save a profile for later, Skip or Connect. Members match when both choose Connect. Guests see fictional partners and local demo matches.",
  "/gymbuddy/matches": "Open a match to chat or log a shared session. In chat choose Plan workout, enter a workout, meeting place and future date and time, then Add to message. Edit the draft and send it yourself. Demo messages stay on your device.",
  "/gymbuddy/settings": "Choose discoverability and profile visibility, then Save Changes. Delete Profile removes the GymBuddy profile while keeping the FitBox account.",
};
const app = await readFile(new URL("src/App.tsx", root), "utf8");
for (const path of Object.keys(pages)) {
  if (!app.includes('path="' + path + '"')) throw new Error("Stale help route " + path);
}
const guide = [
  "FitBox is a React and TypeScript fitness app for exercise discovery, workout tracking, Indian meal planning and training partners. It uses Supabase and Cloudflare Pages.",
  "Project Assistant answers product questions. Cloud Coach offers live AI to signed-in members. Guests get local help. Local Trainer works on the device. In either fitness tab, Add bench 3x10 updates the tracker. Turn on Personal insights in the fitness coach for account history, records, and saved split previews. Only a confirmation can update today's split. The active workout is never replaced or finished by chat.",
  "Public code pointers: src/App.tsx handles navigation, src/pages/Auth.tsx provides sign-in, src/contexts/WorkoutContext.tsx tracks workouts, src/lib/gymBuddyDiscovery.ts handles search and filtering, src/components/gymbuddy/GymBuddyFilters.tsx provides controls and src/lib/compatibilityScore.ts scores goals (30), experience (20), split (20), time (20), location (10).",
  ...Object.entries(pages).map(([route,help]) => route + " " + help),
  "Workouts: " + WORKOUT_TEMPLATES.map(t => t.title).join(", "),
  "Routines: " + ROUTINE_PROGRAMS.map(t => t.title).join(", "),
  "Articles: " + FITNESS_ARTICLES.map(a => a.title).join(", "),
  "Stretches: " + stretches.map(s => s.name).join(", "),
  "Foods: " + allFoods.map(f => f.name).join(", "),
  "Exercises (name, muscle, equipment, difficulty):",
  ...exercises.map(e => [e.name, e.muscleGroup, e.equipment, e.difficulty].join(" | ")),
].join("\n");
if (sensitiveText(guide) || guide.length > 30000) throw new Error("Review the public guide before release");
const header = "// Generated by npm run build:knowledge. Public FitBox content only.\n";
const outputs = {
  "src/data/projectKnowledge.ts": header + "export const publicPages = " + JSON.stringify(pages, null, 2) + " as const;\n"
    + "export const catalogCounts = " + JSON.stringify({exercises: exercises.length, foods: allFoods.length, stretches: stretches.length,
      workouts: WORKOUT_TEMPLATES.length, routines: ROUTINE_PROGRAMS.length, articles: FITNESS_ARTICLES.length}, null, 2) + " as const;\n",
  "supabase/functions/_shared/publicGuide.ts": header + "export const publicGuide = " + JSON.stringify(guide) + ";\n",
};
for (const [path, value] of Object.entries(outputs)) {
  const file = new URL(path, root);
  if (process.argv.includes("--check")) {
    if ((await readFile(file, "utf8")).replaceAll("\r\n","\n") !== value) throw new Error("Run npm run build:knowledge to update " + path);
  } else await writeFile(file, value);
}
console.log("Verified", Object.keys(pages).length, "public help pages and", exercises.length, "exercises.");
