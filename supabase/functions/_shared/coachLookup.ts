import { library } from "./coachLibrary.ts";

type Item = (typeof library)[number];
export type CoachReply = { content: string; topic?: string; path?: string; suggestions?: string[]; schedule?: Record<string,string>; draft?: string };
const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const clean = (s: string) => s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/\b(push|pull|chin|press) ups?\b/g, "$1up")
  .replace(/\b(squat|curl|row|raise|deadlift|pulldown|pushup|pullup|chinup|lunge|dip|plank|shrug|extension|pushdown|crusher|twist|bicep|tricep)s\b/g, "$1")
  .replace(/\b(flies|flyes|flys)\b/g,"fly").replace(/\bdb\b/g,"dumbbell");
const aliases: Record<string, string[]> = {
  "Overhead Barbell Press": ["barbell overhead press", "ohp", "overhead press", "barbell overhead press ohp"],
  "Bench Press": ["barbell bench press", "bench", "flat bench press"],
  "Barbell Back Squat": ["back squat","barbell squat"],
  "Barbell Front Squat": ["front squat"],
  "Barbell Bent Over Row": ["bent over row", "barbell row"],
  "Barbell Hip Thrust": ["hip thrust"],
  "Bicep Curls": ["dumbbell curl", "dumbbell bicep curl"],
  "Romanian Deadlift (RDL)": ["rdl"],
  "Cable Pec Fly": ["cable chest fly","cable fly"],
  "Cable Tricep Pushdown": ["tricep pushdown"],
  "Shoulder Press": ["dumbbell shoulder press"],
  "Incline Dumbbell Press": ["incline dumbbell bench press"],
  "Decline Dumbbell Press": ["decline dumbbell bench press"],
  "Squats": ["bodyweight squat", "air squat"],
  "Push / Pull / Legs (PPL) 6-Day Hypertrophy": ["ppl", "push pull legs"],
};
const index = library.flatMap(item => [...new Set([item.name, item.name.split(" (")[0], ...(aliases[item.name] ?? [])].map(clean))]
  .map(key => ({ key, item }))).sort((a,b) => b.key.length - a.key.length);

// Older workout templates reuse IDs from unrelated exercises. Resolve a known
// name first and keep template-only movements separate from exercise pages.
const movements = new Map(index.filter(({item})=>item.type==="exercise" || item.type==="movement")
  .reverse().map(({key,item})=>[key,item]));
const byPath = new Map(library.filter(item=>item.type==="exercise").map(item=>[item.path,item]));
export function resolveMovement(name?: string, id?: string) {
  const named = typeof name === 'string' ? movements.get(clean(name)) : undefined;
  const byId = byPath.get("/exercise/" + id);
  const item = named && named.name !== byId?.name ? named : byId;
  if (!item) return;
  return {
    id: item.type === "movement" ? "move-" + clean(item.name) : item.path.slice("/exercise/".length),
    name: item.name,
    muscleGroup: item.info.split(" / ")[0],
  };
}

// Match whole phrases, preferring specific variants over their shorter names.
// Only reviewed entries may enter the system prompt.
export function matchesFor(input: string) {
  let remaining = " " + clean(input.slice(0,4000)) + " ";
  const hits: Item[] = [];
  for (const { key, item } of index) {
    if (!remaining.includes(" " + key + " ")) continue;
    remaining = remaining.split(" " + key + " ").join(" ");
    if (!hits.includes(item)) hits.push(item);
    if (hits.length === 3) break;
  }
  return hits;
}

export function suggestNames(input: string) {
  const q = clean(input);
  if (q.length < 2 || q.length > 50) return [];
  const found = index.filter(e => e.key.includes(q)).sort((a,b) =>
    Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)) || a.key.length - b.key.length);
  return [...new Set(found.map(e=>e.item.name))].slice(0,3);
}

const isMove = (item: Item) => item.type === "exercise" || item.type === "movement";
const topicOf = (item: Item) => item.type === "exercise" ? item.path : item.name;

function showPlan(item: Item, day?: string): CoachReply {
  const { name, path, info, steps, dose, type } = item;
  const base = { path, topic: name };
  if (type === "routine" && !day) return {
    ...base, content: "**" + name + "**\n" + info + "\n\n" + steps + "\n\nWhich day would you like to see?",
    suggestions: days,
  };
  const session = day ? dose.split("\n\n").find(x => x.startsWith(day + "\n"))?.split("\n").slice(1) : steps.split("\n");
  const heading = day ? "**" + steps.split("\n").find(s => s.startsWith(day+" - ")) + "**" :
    "**" + name + "**\n" + info + "\nYou’ll need " + dose.toLowerCase() + ".";
  const moves = session?.map(line => line.split(" - ")[0]) ?? [];
  return {
    schedule: Object.fromEntries((session ?? []).map(line => line.split(" - "))),
    ...base, path: day ? path + "&day=" + day : path,
    content: heading + (session ? "\n\n" + session.map((s,i) => (i+1) + ". " + s).join("\n") +
      "\n\nPick a move below for a form tip." : "\nTake the day off lifting. You can check the next training day below."),
    suggestions: [...moves, ...(day ? ["Show week", days[(days.indexOf(day)+1)%7]] : ["Show workouts"])],
  };
}

export function coachLookup(input: string, topic?: string, schedule?: Record<string,string>): CoachReply | undefined {
  const q = clean(input);
  const previous = topic ? library.find(x => topicOf(x) === topic) : undefined;
  const exact = (previous && clean(previous.name) === q ? previous : undefined) ?? index.find(x => x.key === q)?.item;
  if (!exact && /\b(did i|have i|this week|last|skipped|missed|my plan|personal|add|remove|log|replace|swap|my workout|calculate|warm up|warmup|pain|hurt|hurts|injury|injured|dizzy|save|history|progress|record|code|database|how much weight|1rm|without|instead|safe|bad|kg|grams|lbs|injuries|ache|sore|painful)\b/.test(q)) return;
  if (/^(show (me )?(all )?|list |browse )?(workouts|routines|articles)$/.test(q)) {
    const type = q.split(" ").at(-1)!.slice(0,-1);
    return { content: type === "routine" ? "How many days can you train each week? Pick a plan or tell me a number of days." :
      type === "article" ? "Pick a guide for a quick preview." : "Pick a workout to see the exercises, sets and rest times.",
      suggestions: library.filter(x => x.type === type).map(x => x.name), path: "/" + type + "s", topic:type };
  }
  const frequency = (topic === "routine" && /^[1-7]$/.test(q) ? q + " days" : q).match(/\b([1-7]|one|two|three|four|five|six|seven) ?days?\b/);
  if (!exact && frequency && (previous?.type === "routine" || topic === "routine" || /routine|split|plan|week|train|workout/.test(q))) {
    const n = Number(frequency[1]) || "zero one two three four five six seven".split(" ").indexOf(frequency[1]);
    const plan = library.find(x=>x.type==="routine" && x.info.includes(n+" days"));
    if (plan) return showPlan(plan);
    return {content:"FitBox has ready-made plans for 3 to 6 days. Use the split builder to set your own days.", path:"/split-builder", suggestions:["Show routines"]};
  }
  if (/^(check my form|exercise form|form help|teach me an exercise)$/.test(q) && !previous?.path.startsWith("/exercise/")) return {
    content: "Which exercise are you working on? Type its name or pick one below. I can guide you through the steps, but I can’t see your form.",
    suggestions: ["Bench Press","Squats","Romanian Deadlift (RDL)","Push-ups"], path: "/exercises" };
  const hits = matchesFor(q);
  if (!exact && previous?.type === "exercise" && /^(make (it|this) easier|easier( version)?|too hard|i cant do (it|that)|how (do|can) i make (it|this) easier)$/.test(q)) {
    const suggestions: Record<string, string> = {
      "Chest":"Incline Push-Up", "Back":"Seated Cable Rows", "Legs":"Squats",
      "Shoulders":"Machine Shoulder Press", "Arms":"Bicep Curls", "Core":"Dead Bug",
    };
    const alternative = suggestions[previous.info.split(" / ")[0]];
    const easier = previous.name === "Push-ups" || previous.name === "Incline Push-Up" ?
      "Try a wall push-up. Stand close to the wall, place your hands at chest height and keep your body straight as you bend and straighten your elbows." :
      previous.name === "Squats" ? "Stand in front of a sturdy chair. Slowly sit down, then push through your feet to stand. Use your hands for support if you need to." :
      previous.name === "Plank" ? "Try resting your knees on the floor. Keep your shoulders, hips and knees in a line. Start with a short hold." :
      previous.name === "Guillotine Press" ? "Skip this variation while you’re learning. Try a push-up against a sturdy wall." :
      previous.info.includes("Bodyweight") || previous.info.includes("Bar") ?
        "Try a shorter set. If you can’t control the movement, switch to a simpler exercise for the same area." :
        "Reduce the weight and try a few slow reps. Stop the set as soon as you lose control of the movement.";
    return {topic, content:easier+"\n\nYour workout is unchanged.", suggestions:["Show steps", ...(alternative && alternative!==previous.name?[alternative]:[]), "Show workouts"]};
  }
  if (!exact && /\bcant\b/.test(q)) return;
  if (!exact && hits.length > 1) {
    if (hits.length === 2 && hits.every(isMove) && /\b(vs|versus|compare|difference)\b/.test(q)) {
      return { content:hits.map(m=>"**"+m.name+"**\n"+m.info+"\n"+m.steps).join("\n\n"), suggestions:hits.map(m=>m.name) };
    }
    return;
  }
  const day = days.find(d => q.split(" ").includes(d.toLowerCase()));
  const dose = /\b(sets?|reps?|how long|how many)\b/.test(q);
  const tip = /\b(tips?|mistakes?|cues?|avoid)\b/.test(q);
  const gear = /\b(equipment|muscles?|target|work)\b/.test(q);
  const rest = /\brest\b/.test(q);
  const follow = day || /^(and |what about )?(how many (sets?|reps?)( and reps?)?( should i do)?|reps|sets|how long( should i (hold it|rest))?|rest( time)?|form tips?|any tips|common mistakes|what equipment( do i need)?|equipment|what muscles( does (it|this) (work|target))?|show steps|check my form|how do i do (it|this|that|this exercise)|show week|show workout|what should i avoid|how much rest( between sets)?)$/.test(q);
  const item = exact ?? (previous && hits[0]?.name === previous.name ? previous : hits[0]) ?? (follow ? previous : undefined);
  if (!item) return;
  if (!exact && hits.length && !/^(how much rest|how (do i|to|can i|should i) (do |perform |hold )?|show (me )?|teach me |explain |what (is|are|muscles|equipment) |tell me about |what about |how many (sets|reps)|how long|form |tips for |common mistakes |protein in |calories in )/.test(q)
      && !/( form| technique| tips| muscles| steps| reps| sets| workout)$/.test(q)) return;
  const {name, type, info, steps, path, dose: amount} = item;
  const base = { path, topic: topicOf(item) };
  if (type === "routine" || type === "workout") return showPlan(item, type === "routine" ? day : undefined);
  if (type === "food" && !exact) return; // Portion-aware queries go through the nutrition tool.
  if (type === "article" || type === "food") return { ...base, content: "**" + name + "** · " + (type === "food" ? info : amount) + "\n" + steps };
  if (!exact && /\b(why|better|alternative|compare|vs|difference|increase|improve|replace|substitute|eat|protein|calories|every day|daily|often|heavy|lose|gain|build)\b/.test(q)) return;
  const prescribed = schedule && Object.entries(schedule).find(([label]) => matchesFor(label)[0]?.name === item.name)?.[1];
  // Only prefill editable, rep-based commands. The user must still submit the message.
  const prescription = (prescribed || amount).match(/^(\d+) sets? (?:x|of) (\d+)(?:-\d+)? reps(?:,|$)/);
  const draft = type === "exercise" && prescription && name !== "Guillotine Press" ?
    "Add " + name + " " + prescription[1] + "x" + prescription[2] : undefined;
  const full = exact || !(rest || tip || gear || dose);
  const detail = full ? info + "\n\n" + steps + "\n\n**Coach tip**  " + item.tip :
    (rest || dose) && prescribed ? "For this session, do **" + prescribed + "**." :
    rest ? "Rest until you can repeat the movement with good control. For an exact rest time, check the workout you’re following." :
    tip ? item.tip : gear && isMove(item) ? "This works your " + info.split(" / ")[0].toLowerCase() + ". " +
      (info.includes("Bodyweight") ? "It uses your body weight." : "Equipment · " + info.split(" / ")[1]) + "\n\n" + steps.split(/(?<=\.) /)[0] :
    gear ? info : "The FitBox example is **" + amount.replace(" x ", " of ") + "**. Start with less if you’re learning the movement.";
  return { ...base, draft, schedule: prescribed ? schedule : undefined, content: "**" + name + "**\n" + detail,
    suggestions: [dose && !exact ? "Common mistakes" : type === "stretch" ? "How long?" : "How many sets?", full && type==="exercise" ? "Make it easier" : full ? "What equipment?" : "Show steps",
      ...(isMove(item) ? ["Warm up for " + name] : [])].filter(x => clean(x) !== q) };
}
