import { exercises } from "@/data/exercises";
import { stretches } from "@/data/stretches";
import { coachLookup, matchesFor, type CoachReply } from "../../../supabase/functions/_shared/coachLookup";
import { sensitiveText, privacyReply } from "../../../supabase/functions/_shared/chatPrivacy";
import { exerciseFilters, processLocalNLP } from "./trainer";

const options = {
  "No equipment": {
    "Full body": [7, 1, 18, 49, 16],
    "Legs": [7], "Chest": [1], "Back": [49], "Core": [18,16,96,95],
    "Upper body": [1,49,16],
  },
  Dumbbells: {
    "Full body": [73, 5, 13, 18, 10],
    "Legs": [73,9,7], "Chest": [26,1,3], "Back": [5,53,88], "Core": [18,16,96,95],
    "Upper body": [5,13,10,14,12],
  },
  Gym: {
    "Full body": [66, 6, 1, 18, 90],
    "Legs": [66,68,71,69], "Chest": [19,1,20], "Back": [6,51,53,52], "Core": [18,16,96,95],
    "Upper body": [51,19,90,10,77],
  },
};
type Plan = { gear?: keyof typeof options; minutes?: number; focus?: keyof typeof options.Gym };
export type GuidedReply = CoachReply & { plan?: Plan };

function quickPlan(q: string, prior?: Plan): GuidedReply | undefined {
  const minutes = q.match(/\b(\d{1,3})[ -]?(?:mins?|minutes?)\b/);
  const gear = /\b(no equipment|body ?weight|without (any )?(equipment|weights)|no weights)\b/.test(q) ? "No equipment"
    : /\bdumbbells?\b/.test(q) ? "Dumbbells" : /\bgym\b/.test(q) ? "Gym" : undefined;
  const focus = /\b(full[ -]body|whole body)\b/.test(q) ? "Full body" :
    /\bupper[ -]body\b/.test(q) ? "Upper body" : exerciseFilters(q).muscle;
  const starting = (!!minutes && !!gear && !prior && !/\b(rest|run|running|walk|walking|cycling|sleep|eat)\b/.test(q)) || /^(plan a session|quick workout|build a session|give me a workout|workout plan|can you (make|give|build) me a workout( plan)?|suggest a workout|i want to work out|plan a workout|i want to start working out|i am a beginner|im a beginner|i[’\x27]m a beginner)$/.test(q) ||
    (/\b(workout|session|work out|training plan)\b/.test(q) && (gear || minutes || focus || /beginner|at home|suggest|recommend/.test(q)));
  if (!starting && !(prior && (gear || minutes || focus || /^\d{1,2}$/.test(q)))) return;
  if (/\b(my|saved|planned|current|log|track|add|remove|swap|replace|instead of|history|last|weekly|days?|week|split|how|why|form|equipment do|exercises?|stretches|warm[ -]?up|calculator|fitbox|advanced|hiit|cardio|barbell|bands?|kettlebells?|avoid|except|injuries|no bench|without a bench)\b/.test(q)) return;
  if (focus === "Shoulders" || focus === "Arms" || /\b(biceps?|triceps?|hamstrings?|glutes?|calves|quads?|lats?)\b/.test(q)) return;
  const plan: Plan = {
    gear: gear ?? (starting ? undefined : prior?.gear),
    minutes: minutes ? Number(minutes[1]) : /^\d+$/.test(q) ? Number(q) : starting ? undefined : prior?.minutes,
    focus: focus ?? (starting ? undefined : prior?.focus),
  };
  if (!plan.gear) return {plan, content:"What do you have to train with?", suggestions:Object.keys(options)};
  if (plan.minutes === undefined || plan.minutes < 10 || plan.minutes > 60) return {
    plan, content:"How long do you have? Pick a time or type 10 to 60 minutes.", suggestions:["10 minutes","20 minutes","30 minutes"]};
  if (!plan.focus && !starting) return {
    plan, content:"What do you want to train?", suggestions:Object.keys(options[plan.gear])};
  const target = plan.focus ?? "Full body";
  const moves = options[plan.gear][target].slice(0,plan.minutes < 15 ? 2 : plan.minutes < 25 ? 3 : 5)
    .map(id=>exercises.find(e=>e.id===String(id))!);
  const rounds = plan.minutes < 15 ? 1 : plan.minutes < 30 ? 2 : 3;
  const amounts = moves.map(e =>
    (["16","96"].includes(e.id) ? "15 seconds" + (e.id==="96" ? " per side" : "") :
      ["18","9","5","95"].includes(e.id) ? "6 per side" : "8 reps"));
  const list = moves.map((e,i) => (i+1)+". **"+e.name+"** · "+amounts[i]);
  const schedule = Object.fromEntries(moves.map((e,i) => [e.name, rounds + (rounds===1?" set":" sets") + " of "+amounts[i]+", rest about a minute"]));
  const needsBench = moves.some(e=>["5","26","3"].includes(e.id));
  return {
    plan, schedule, path:"/workout-builder",
    content:"**"+target+" · up to "+plan.minutes+" minutes**\n"+
      (needsBench ? "Use a sturdy bench for the dumbbell work. " : "") +
      "Warm up with 5 minutes of easy marching and arm circles.\n\n"+
      list.join("\n")+"\n\nTry "+rounds+(rounds===1?" round":" rounds")+
      ". Rest about a minute between sets, longer if needed. Stop when time is up or your form starts to slip."+
      (moves.length===1 ? "\n\nThat’s the only matching move in this short plan. Try full body for more variety." : "")+
      "\n\nWhich move should we go over?",
    suggestions:[...moves.map(e=>e.name), ...(moves.length===1?["Full body"]:[]), "Show workouts"],
  };
}

export function guideConversation(input: string, topic?: string, prior?: Plan, schedule?: CoachReply["schedule"]): GuidedReply | undefined {
  if (sensitiveText(input)) return {content:privacyReply};
  const q = input.trim().toLowerCase().replace(/[?!.]+$/, "");
  if (/\b(chest (pain|pressure|hurts?|tightness)|pain in (my |the )?chest|can['’]?t breathe|difficulty breathing)\b/.test(q))
    return {content:"Stop exercising. If you’re struggling to breathe, or chest pain is sudden and persistent, spreads, or comes with sweating, nausea or breathlessness, call local emergency services now. Get medical advice even if the pain passes."};
  if (/\b(pains?|painful|injur(y|ies|ed)|hurts?|dizzy|dizziness|aching|aches?|numbness|faint(ed|ing)?)\b/.test(q))
    return {content:"Stop the exercise for now. I can’t tell what’s causing those symptoms in chat. Ask a qualified clinician for advice before trying it again."};
  if (/^(i want to|help me|i need to|my goal is to) (build muscle|gain muscle|get stronger|build strength|start lifting)$/.test(q))
    return {content:"Let’s start with a session you can repeat. Choose a few moves you can control, then log the weight and reps. Once those reps feel steady, try one more next time.\n\nWould you like a single session or a weekly plan?",suggestions:["Plan a session","Show routines"]};
  const direct = coachLookup(input,topic,schedule);
  if (direct) return direct;
  if (/^(hi|hey|hello|help|namaste|what can you do|what can fitbox do|what is fitbox|tell me about fitbox|how does fitbox work)$/.test(q))
    return {content:"I can help you choose exercises, plan a workout, log sets, check foods or find a gym partner in FitBox.\n\nWhat would you like to try?",
      suggestions:["How do I use the muscle map?","How do I log a workout?","How do I find a gym partner?","How do I plan meals in FitBox?","Show articles","What is the FitBox tech stack?"]};
  if (/^(thanks|thank you|great|cool|nice|ok|okay)( coach)?$/.test(q))
    return {content:"You’re welcome. Want to go over another move or plan your next workout?", suggestions:["Check my form","Plan a session"]};
  if (/^(what (are|is) (a )?(set|rep|sets|reps|sets and reps)|what does \d+\s*[x×]\s*\d+ mean)$/.test(q)) {
    const [,sets="3",reps="10"] = q.match(/(\d+)\s*[x×]\s*(\d+)/) ?? [];
    return {content:"A rep is one complete movement. A set is a group of reps.\n\n**"+sets+" × "+reps+"** means "+sets+" sets of "+reps+" reps. Rest between sets.", suggestions:["Check my form","How do I log a workout?"]};
  }
  if (/^(how (do|can|should) i (get stronger|progress|build muscle|increase (my )?weights?)|what is progressive overload|how much weight should i (use|lift))$/.test(q))
    return {content:"Start with a weight you can control for the whole set. Write down your reps and weight. When every rep feels steady, try one more rep next time or a small increase in weight. Change one thing at a time.",suggestions:["How do I log a workout?","Show routines"]};
  if (/^(show |suggest |find |give me )?(some )?(\w+ )?stretches( for (my )?\w+)?$/.test(q)) {
    const muscle = exerciseFilters(q).muscle;
    const choices = stretches.filter(s=>!muscle || s.muscleGroup===muscle || s.targetArea.toLowerCase().includes(muscle.toLowerCase()));
    return {content:"Pick a stretch to see the steps and how long it takes.", path:"/stretches", suggestions:choices.slice(0,6).map(s=>s.name)};
  }
  if (/^(how (do|can|should) i )?warm[ -]?up\b/.test(q)) {
    const move = matchesFor(q).find(e=>e.type==="exercise" || e.type==="movement");
    const target = move?.info.split(" / ")[0];
    return {content:processLocalNLP(target ? "warm up for "+target : input), topic:move?.path, schedule,
      suggestions:move ? [move.name,"Show workouts"] : ["Check my form","Plan a session"]};
  }
  return quickPlan(q,prior);
}
