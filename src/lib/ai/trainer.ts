import { exercises } from "@/data/exercises";

const groups = [
  ["Chest", /\b(chest|pecs?|pectorals?)\b/],
  ["Back", /\b(back|lats?|traps?)\b/],
  ["Legs", /\b(legs?|quads?|hamstrings?|glutes?|calf|calves|lower body)\b/],
  ["Arms", /\b(arms?|biceps?|triceps?|forearms?)\b/],
  ["Shoulders", /\b(shoulders?|delts?)\b/],
  ["Core", /\b(core|abs?|abdominals?)\b/],
] as const;

const specific = [
  [/\bbiceps?\b/, /curl/i], [/\btriceps?\b/, /tricep|skull crusher|close.grip/i],
  [/\bforearms?\b/, /wrist|farmer|reverse barbell/i], [/\b(calves|calf)\b/, /calf/i],
  [/\bglutes?\b/, /hip thrust|lunges|squat/i], [/\bhamstrings?\b/, /romanian|leg curl/i],
  [/\bquads?\b/, /squat|leg extension|leg press/i], [/\btraps?\b/, /shrug/i],
  [/\blats?\b/, /pulldown|pull.up|row/i],
] as const;

export function exerciseFilters(q: string) {
  const muscle = groups.find(([, pattern]) => pattern.test(q))?.[0];
  const difficulty = q.match(/\b(beginner|intermediate|advanced)\b/)?.[1];
  const equipment = /\b(body ?weight|no equipment|without equipment|no weights?)\b/.test(q) ? "bodyweight"
    : q.match(/\b(dumbbell|barbell|cable|machine|bench)s?\b/)?.[1];
  return { muscle, equipment, difficulty, focus: specific.find(([pattern]) => pattern.test(q))?.[1] };
}

export function normalizeMovement(text: string) {
  return text.toLowerCase().replace(/[-_]/g, " ").replace(/\b(push|pull|chin)ups?\b/g, "$1 up")
    .replace(/\b(squat|deadlift|curl|plank|lunge|row|dip|raise|push up|pull up|chin up)s\b/g, "$1")
    .replace(/\s+/g, " ").trim();
}

export function processLocalNLP(input: string, previous = ""): string {
  const q = input.toLowerCase().trim();
  if (/\b(pain|injury|injured|hurts?|dizzy)\b/.test(q)) return "I can explain exercises, but I can’t assess symptoms. Stop the painful movement and ask a qualified clinician for advice.";
  const filters = exerciseFilters(q);
  const followUp = /^(what about|and |only |with |without |make |just |for |how about)|\b(those|that|them|instead)\b/.test(q);
  const prior = followUp ? exerciseFilters(previous.toLowerCase()) : undefined;
  const muscle = filters.muscle || prior?.muscle;
  const normalized = " " + normalizeMovement(q.replace(/[?!.]/g, "")) + " ";
  const exercise = exercises.map(item => {
    const full = normalizeMovement(item.name);
    const base = normalizeMovement(item.name.split(" (")[0]);
    const match = normalized.includes(" " + full + " ") ? full :
      normalized.includes(" " + base + " ") ? base : "";
    return { item, length: match.length, exact: match === full };
  }).filter(e => e.length).sort((a,b) => b.length - a.length || Number(b.exact) - Number(a.exact))[0]?.item;
  const target = exercise?.muscleGroup || muscle;
  if (/\b(warm[ -]?ups?|prep|stretch(?:es|ing)?)\b/.test(q)) {
    const moves = target === "Legs" ? "March in place, then try gentle leg swings, hip circles and unweighted squats."
      : target === "Core" ? "Start with gentle torso turns and alternate slow dead bugs on each side."
      : target ? "Try small arm circles, shoulder blade squeezes and easy wall push-ups."
      : "March in place, circle your shoulders and hips, then try a few comfortable bodyweight squats.";
    return (target || "Full body") + " · dynamic warm-up\n" + moves + "\nKeep the range comfortable. Practice your first exercise with an easy set before adding load.";
  }
  if (exercise && !/\b(exercises|alternatives|instead)\b/.test(q)) {
    const steps = exercise.instructions?.map((step,i) => (i+1) + ". " + step).join("\n");
    return exercise.name + " · " + exercise.equipment + "\n" + (steps || exercise.description || "Open the exercise library for more details.");
  }
  if (/\b(push day|pull day)\b/.test(q)) {
    return "Push days focus on chest, shoulders and triceps, for example push-ups and shoulder presses. Pull days focus on back and biceps, for example rows and curls.";
  }
  if (target || filters.equipment) {
    const focus = filters.focus || (!filters.muscle && prior?.focus);
    const matches = exercises.filter(e =>
      (!target || e.muscleGroup === target) && (!focus || focus.test(e.name)) &&
      (!filters.equipment || e.equipment.toLowerCase().includes(filters.equipment)) &&
      (!filters.difficulty || e.difficulty.toLowerCase() === filters.difficulty));
    if (!matches.length) return "I couldn’t find an exact match in the exercise library. Try a different level or equipment.";
    return (target || "Exercise library") + " options\n" + matches.slice(0,4).map(e => "• " + e.name + " — " + e.difficulty + ", " + e.equipment).join("\n") + "\nAsk about a movement by name for form cues.";
  }
  return "I can look up exercises and explain form or warm-ups on this device. Try “beginner leg exercises”, “how to do push-ups” or “chest with dumbbells”.";
}
