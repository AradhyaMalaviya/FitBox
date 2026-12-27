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

const { coachingCues, setups } = jiti("@/data/coachingCues");
const schedule = items => items.map(e => e.name + " - " + e.sets + " sets of " + e.reps +
  (e.restSeconds ? ", rest " + e.restSeconds + " seconds" : "")).join("\n");
const library = [
  ...exercises.map(e => {
    const cue = coachingCues.get(e.id);
    if (!cue) throw new Error("Missing coaching cue for " + e.name);
    return { name:e.name, type:"exercise", path:"/exercise/"+e.id, info:[e.muscleGroup,e.equipment,e.difficulty].join(" / "),
      steps:[setups[e.id], cue.steps].filter(Boolean).join(" "), tip:cue.tip, dose:e.duration };
  }),
  // These variants are used by plans but have no standalone exercise page.
  ...[
    ["Walking Dumbbell Lunges", "Legs / Dumbbells", "Hold the weights at your sides. Step forward, lower your back knee, then push through your front foot and step into the next lunge.", "Leave room to walk and keep each step steady."],
    ["One-Arm Dumbbell Row", "Back / Dumbbells", "Brace one hand on a sturdy bench. Pull the dumbbell toward your hip, then lower it slowly. Switch sides.", "Keep your shoulders level."],
    ["Overhead Dumbbell Tricep Extension", "Arms / Dumbbells", "Hold one light dumbbell securely with both hands above your head. Bend your elbows to lower it behind you, then straighten your arms.", "Keep your upper arms still and your ribs down."],
    ["Kettlebell Swing", "Legs and hips / Kettlebell", "Push your hips back as the bell swings between your thighs. Stand tall to send it forward, then let it swing back as your hips move back.", "Learn the hip movement with a coach first. Keep your arms relaxed."],
  ].map(([name,info,steps,tip]) => {
    const move = WORKOUT_TEMPLATES.flatMap(w => w.exercises).find(e => e.name === name);
    if (!move) throw new Error("Review template movement " + name);
    return {name, type:"movement", path:"/workouts", info, steps, tip, dose:move.sets+" sets of "+move.reps};
  }),
  ...WORKOUT_TEMPLATES.map(w => ({name:w.title,type:"workout",path:"/workouts?plan="+w.id,info:w.difficulty+" / "+w.durationMinutes+" minutes",
    steps:schedule(w.exercises),tip:"Use the first exercise to check how the weight feels before you increase it.", dose:[...new Set([...w.equipment, ...w.exercises.map(e=>e.equipment), ...(w.exercises.some(e=>e.name==="Dips") ? ["Dip bars"] : []), ...(w.exercises.some(e=>/bench press|incline dumbbell/i.test(e.name)) ? ["Bench"] : [])])].filter(e=>e!=="Bodyweight").join(", ") || "No equipment"})),
  ...ROUTINE_PROGRAMS.map(r => ({name:r.title,type:"routine",path:"/routines?plan="+r.id,info:r.level+" / "+r.daysPerWeek+" days a week",
    steps:r.days.map(d=>d.dayName+" - "+(d.isRest?"Rest":d.title)).join("\n"),tip:r.schedule,
    dose:r.days.filter(d=>!d.isRest).map(d=>d.dayName+"\n"+schedule(d.exercises)).join("\n\n")})),
  ...stretches.map(s=>({name:s.name,type:"stretch",path:"/stretches",info:[s.targetArea,s.equipment,s.difficulty].join(" / "),steps:s.instructions.join("\n"),tip:s.tips[0]||s.description,dose:s.holdDuration})),
  ...FITNESS_ARTICLES.map(a=>({name:a.title,type:"article",path:"/articles/"+a.id,info:a.category,steps:a.summary,tip:"",dose:a.readTimeMinutes+" min read"})),
  ...allFoods.map(f=>({name:f.name,type:"food",path:"/nutrition",info:f.serving,steps:f.calories+" kcal, "+f.protein+" g protein, "+f.carbs+" g carbs, "+f.fat+" g fat",tip:"",dose:f.serving})),
];
for (const item of library) if (!item.steps || !item.name || sensitiveText(JSON.stringify(item))) throw new Error("Review "+item.name);
const pages = {
  "/dashboard": "Choose a muscle on the front or back of the body map and narrow exercises by equipment.",
  "/auth": "Use Sign In, Sign Up or Continue as Guest. Sign Up asks for email, full name, username and password. Confirm by email if prompted. Guests can come here to join.",
  "/reset-password": "Choose Forgot password? on Sign In, enter your email and open the latest emailed link. Enter the new password twice on the reset screen. Never paste the link into chat.",
  "/onboarding": "Choose your goal, diet, allergies, meals and training time. The dashboard has Start onboarding.",
  "/exercises": "Filter by muscle, equipment or difficulty. Every exercise has a filmed demo. Watch opens a larger preview with arrows to browse results. YouTube only lists online demos, which also have local position guides. Open an exercise for instructions.",
  "/workouts": "Choose a single workout template and select Start Workout to load exercises, sets and reps.",
  "/routines": "Choose a multi-day routine. Review the schedule and select a training day.",
  "/generate-workout": "Choose your level and body parts to build a workout from the exercise library.",
  "/workout-builder": "Name your workout, add exercises and choose Save to My Workouts to keep a copy on this device.",
  "/split-builder": "Pick a weekly template, select a day and adjust the exercises or mark a rest day. The split is saved in this browser.",
  "/workout-generator": "Choose your muscles, equipment, goal and time to generate a single workout.",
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
const sources = {
  accounts: ["pages/Auth.tsx", "contexts/AuthContext.tsx", "components/ProtectedRoute.tsx"],
  exercises: ["data/exercises.ts", "data/coachingCues.ts", "pages/ExerciseDetail.tsx", "data/stretches.ts"],
  workouts: ["contexts/WorkoutContext.tsx", "hooks/useWorkoutSave.ts", "hooks/useWorkoutHistory.ts"],
  planning: ["data/workoutTemplates.ts", "lib/services/workoutRoutineService.ts", "pages/MuscleWikiGenerator.tsx"],
  nutrition: ["data/indianFoodDatabase.ts", "pages/NutritionQuestionnaire.tsx", "pages/NutritionRoadmap.tsx"],
  calculators: ["pages/MuscleWikiTools.tsx", "lib/muscleWikiCalculators.ts"],
  articles: ["pages/Articles.tsx", "data/fitnessArticles.ts"],
  assistant: ["components/FitnessChat.tsx", "lib/ai/personalCoach.ts", "lib/ai/fitboxHelp.ts", "lib/ai/toolCallingRouter.ts"],
  gymbuddy: ["lib/gymBuddyDiscovery.ts", "lib/compatibilityScore.ts", "hooks/useGymBuddyChat.ts"],
};
for (const files of Object.values(sources)) {
  for (const file of files) await readFile(new URL("src/" + file, root));
}
const guide = [
  "FitBox is a React and TypeScript fitness app for exercise discovery, workout tracking, Indian meal planning and training partners. It uses Supabase and Cloudflare Pages.",
  "FitBox Assistant is a single chat for app and code questions, training and food. Guests get local training tips. Members can use online coaching and enable Personal insights for workout history and split previews. Add bench 3x10 updates the tracker. Changing today's saved split requires confirmation.",
  "Public code pointers: src/App.tsx handles navigation, src/pages/Auth.tsx provides sign-in, src/contexts/WorkoutContext.tsx tracks workouts, src/lib/gymBuddyDiscovery.ts handles search and filtering, src/components/gymbuddy/GymBuddyFilters.tsx provides controls and src/lib/compatibilityScore.ts scores goals (30), experience (20), split (20), time (20), location (10).",
  ...Object.entries(sources).map(([topic, files]) => topic + " files: " + files.map(f=>"src/"+f).join(", ")),
  "The workout builder saves custom workouts locally. Favorites and weekly splits are stored per account or guest in this browser. Personal insights require consent. A plan preview does not change a split until confirmed. The chat cannot see a person or check a video.",
  "Calculator tabs cover one-rep max and plates, daily calorie needs, macros, body fat and workout burn. Give estimates as estimates. The chat supports 1RM 80kg x 6 and 75 kg cutting macros.",
  "Some workout titles simplify the equipment list. Check the movements. Dips and hanging raises need bars, cable crunches need a cable machine and incline presses need a bench.",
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
  "supabase/functions/_shared/coachLibrary.ts": header + "export const library = [\n" + library.map(row => "  "+JSON.stringify(row)+",").join("\n")+"\n];\n",
  "src/data/projectKnowledge.ts": header + "export const publicPages = " + JSON.stringify(pages, null, 2) + " as const;\n"
    + "export const publicSources = " + JSON.stringify(sources, null, 2) + " as const;\n"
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
