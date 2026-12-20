import { catalogCounts, publicPages } from "@/data/projectKnowledge";
import type { ActiveWorkout } from "@/contexts/WorkoutContext";
import { exercises } from "@/data/exercises";
import { privacyReply, sensitiveText } from "../../../supabase/functions/_shared/chatPrivacy";

type Page = keyof typeof publicPages;
const topics: [RegExp, Page][] = [
  [/forgot.*password|recover.*account|reset.*password|password.*reset|change.*password/, "/reset-password"],
  [/gym.?buddy.*(settings|visibility|private|delete)|hide my profile|discoverability/, "/gymbuddy/settings"],
  [/gym.?buddy.*(setup|set up|create|profile)|(?:create|edit).*buddy profile/, "/gymbuddy/setup"],
  [/invit|plan (?:a )?workout together|chat with|shared session|message.*(?:match|partner)|my matches|gym.?buddy.*(?:chat|match|message)/, "/gymbuddy/matches"],
  [/gym.?buddy|(?:training|gym|workout) (?:partner|buddy)|find a partner/, "/gymbuddy/discover"],
  [/sign[ -]?(up|in)|log[ -]?in|register|create (?:an? )?account|join fitbox/, "/auth"],
  [/onboard|allerg|dietary preferences/, "/onboarding"],
  [/muscle map|body diagram|anatomy map|dashboard/, "/dashboard"],
  [/exercise (library|directory|video)|browse exercise/, "/exercises"],
  [/workout (library|templates?)|pre.?built workout/, "/workouts"],
  [/routine library|multi.day|weekly routines?/, "/routines"],
  [/workout generator|split builder/, "/generator"],
  [/generate (?:a |my )?workout/, "/generate-workout"],
  [/workout history|previous workouts|guest history/, "/history"],
  [/save.*workout|finish.*workout|track.*workout|log.*(?:workout|sets)|workout tracker|start.*workout|guest (workout|history)/, "/workout/active"],
  [/nutrition questionnaire|set.*(?:diet|meal|nutrition) goal/, "/nutrition/questionnaire"],
  [/roadmap|nutrition plan|meal plan/, "/nutrition/roadmap"],
  [/nutrition|indian food/, "/nutrition"],
  [/calculator|fitness tools/, "/tools"],
  [/stretches|stretch library/, "/stretches"],
  [/articles?|training guides?/, "/articles"],
];

const aliases: Record<string, Page> = {
  "/active-workout": "/workout/active", "/gymbuddy": "/gymbuddy/discover",
  "/gymbuddy/profile": "/gymbuddy/setup", "/generate": "/generate-workout",
  "/workout-generator": "/generator", "/split-builder": "/generator", "/workout-builder": "/generator",
  "/calculators": "/tools",
};
export function publicPage(pathname: string): Page | undefined {
  if (Object.prototype.hasOwnProperty.call(publicPages, pathname)) return pathname as Page;
  if (pathname.startsWith("/gymbuddy/chat/")) return "/gymbuddy/matches";
  if (/^\/exercises?\//.test(pathname)) return "/exercises";
  if (pathname.startsWith("/articles/")) return "/articles";
  if (pathname.startsWith("/tools/")) return "/tools";
  return aliases[pathname];
}

export function fitboxHelp(input: string, pathname: string, workout: ActiveWorkout | null, guest: boolean, lastReply = "") {
  if (sensitiveText(input)) return privacyReply;
  const q = input.toLowerCase().trim().replace(/[?!.]+$/, "");
  const describe = (page: Page) => {
    if (page === "/reset-password") return (guest ? "Open /auth. " : "Sign out to reach Sign In. ") + publicPages[page];
    return publicPages[page] + "\nOpen " + page;
  };
  if (lastReply.includes("/gymbuddy/") && /^(?:and |then |what about |how (?:do|can) i )/.test(q)) {
    if (/\b(?:message|chat|invite|send|contact|meet)\b/.test(q)) return describe("/gymbuddy/matches");
    if (/\b(?:privacy|hide|visibility|private)\b/.test(q)) return describe("/gymbuddy/settings");
  }
  if (/\b(?:forgot|reset|recover|change)\b.*\bpassword\b|\bpassword (?:recovery|reset)\b/.test(q))
    return describe("/reset-password");
  if (/^(what (page|screen) am i on|where am i|what (can i do|do i do) (here|on this page)|explain this (screen|page))$/.test(q)) {
    const here = publicPage(pathname);
    return here ? describe(here) : "Open /dashboard to choose a muscle or start a workout.";
  }
  if (/^(hi|hello|hey|namaste|help|what (is fitbox|can (?:you|fitbox) do)|tell me about fitbox|how does fitbox work)$/.test(q))
    return "FitBox helps you choose exercises on the muscle map (/dashboard), log sets (/workout/active), plan Indian meals (/nutrition) and find training partners (/gymbuddy/discover). Ask about a feature or use the fitness coach for personal insights.";
  if (/\b(?:my (?:active|current|ongoing) (?:workout|session)|in my workout|my workout (?:summary|progress)|what (?:did i add|have i added)|how many (?:sets|reps|exercises) (?:have i|did i|are left))\b/.test(q)
      && !/\b(?:edit|save|finish|discard|start|delete|remove|change|replace)\b/.test(q)
      && (!/\badd\b/.test(q) || /what did i add/.test(q))) {
    if (!workout) return "There’s no active workout in this session. Open /workout/active to start one.";
    const sets = workout.exercises.flatMap(e => e.sets);
    const done = sets.filter(s => s.completed);
    const lines = workout.exercises.map(e => {
      // Only display known catalog names. Never send local records to a provider.
      const name = exercises.find(x => x.id === e.exerciseId || x.name === e.exerciseName)?.name ?? "Custom exercise";
      return name + " — " + e.sets.map(s => (s.reps || "–") + " reps" + (s.weight ? " at " + s.weight + " kg" : "") + (s.completed ? " ✓" : "")).join(", ");
    });
    const count = workout.exercises.length;
    return [count + (count === 1 ? " exercise" : " exercises") + " · " + done.length + "/" + sets.length + " sets complete · " + done.reduce((n,s) => n+s.reps,0) + " completed reps", ...lines, "Open /workout/active"].join("\n");
  }
  if (/\b(sign out|log out|logout|switch accounts?)\b/.test(q)) return "Open the navigation menu, choose Sign Out, then sign in with the other account at /auth.";
  if (/\b(am i (?:a guest|signed in|logged in)|my account type)\b/.test(q))
    return guest ? "You’re using guest mode. Open /auth to sign in." : "You’re signed in as a member.";
  if (/\b(?:guest mode|as a guest|guest access)\b/.test(q) && !/gym.?buddy|workout|coach/.test(q))
    return "Guests can explore FitBox without an account. Guest workouts and demo messages stay in this browser. Open /auth to sign in for live Cloud Coach and real partner matches.";
  if (/\bworkouts?\b/.test(q) && /\broutines?\b/.test(q) && /compare|difference|vs|versus|which|both/.test(q))
    return "The workout library (/workouts) gives you a single session to start now. The routine library (/routines) organizes workouts across multiple training days.";
  if (/^(?:how many|number of|count).*(?:fitbox|in the (?:app|library|catalog)|are there|do you have)/.test(q)) {
    const requested = Object.entries(catalogCounts).filter(([key]) => q.includes(key));
    if (requested.length) return requested.map(([label,n]) => n + " " + label).join(" · ");
  }
  if (/\b(?:source|code|file|implement|architecture|database|built|framework|algorithm|schema|scoring|function|component|(?:tech|fitbox) stack)\b/.test(q)) {
    if (q.includes("gymbuddy") || q.includes("compatibility") || q.includes("filters"))
      return "GymBuddy search and filtering use src/lib/gymBuddyDiscovery.ts. The controls are in src/components/gymbuddy/GymBuddyFilters.tsx. Scoring is separate in src/lib/compatibilityScore.ts and compares goals, experience, split, time and location.";
    if (/stack|architecture|framework|built/.test(q)) return "FitBox uses React, TypeScript and Vite. Supabase supports accounts, saved workouts and live chat. Cloudflare Pages hosts the website.";
    return null;
  }
  if (/\b(?:cloud coach|local trainer|project assistant|chatbots?)\b/.test(q) && /what|how|where|difference|work|guest/.test(q))
    return "The orange Project Assistant explains FitBox. The blue button opens Cloud Coach and Local Trainer. Sign in for open-ended cloud coaching. Local Trainer uses the exercise library and calculators on your device. Enable Personal insights for private training summaries and plan previews. In either fitness tab, “Add bench 3x10” updates the tracker.";
  if (/\b(?:add|calculate|estimate|reps|form|technique|warm[ -]?up|pain|injury|protein in)\b/.test(q)) return null;
  if (/\b(?:compare|versus|difference|vs)\b/.test(q)) return null;
  if (/^\/[\w/-]+$/.test(q) && publicPage(q)) return describe(publicPage(q)!);
  const topic = topics.find(([pattern]) => pattern.test(q))?.[1];
  if (!topic) return null;
  if (/^(?:where|how (?:do|can|to|does|should)|open|show me (?:the|my)|take me|help|what is|what's|can i|i want to|find (?:a|my))\b/.test(q)
    || /fitbox|gym.?buddy|workout partner|training partner|forgot|password|onboarding|workout tracker|muscle map|workout library|routine library/.test(q))
    return describe(topic);
  return null;
}
