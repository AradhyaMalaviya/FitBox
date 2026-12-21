import { resolveMovement } from "../../../supabase/functions/_shared/coachLookup";
import { exercises, type Exercise } from '@/data/exercises';
import type { Session } from '@/hooks/useWorkoutHistory';
import type { WorkoutTemplate } from '@/data/workoutTemplates';
import type { Library } from '@/lib/services/workoutRoutineService';
import { addDays, format, startOfDay, startOfMonth, startOfWeek, subMonths } from 'date-fns';

type Entry = Session['exercises'][number];
type Day = NonNullable<Library['split']>['days'][number];
type Intent = 'progress' | 'skipped' | 'history' | 'replace' | 'shorten' | 'count' |
  'consistent' | 'volume' | 'records' | 'equipment' | 'today' | 'active';

export function coachIntent(input: string): Intent | undefined {
  const q = input.toLowerCase().replace(/’/g, "'");
  if (/\b(add|log|track)\b.*\d+\s*[x×]\s*\d+/.test(q)) return;
  if (/^(where|how (do|can) i|how to)\b.*\b(open|view|find|see|access|delete|edit|save|repeat)\b.*\b(workout history|workouts?|sessions?)\b/.test(q)) return;
  if (/\b(skip(ped)?|miss(ed)?)\b/.test(q) && /exercises?|training|sessions?|workouts?/.test(q)) return 'skipped';
  if (/(replace|swap|substitute|alternative)/.test(q) && /exercise|dumbbell|barbell|bodyweight|cable|instead|my plan/.test(q)) return 'replace';
  if (/(\d+\s*[- ]?min|shorten|condense)/.test(q) && /today|my (plan|workout|session)/.test(q)) return 'shorten';
  if (/consistent.*week|best training week|most (active|training) days/.test(q)) return 'consistent';
  if (/personal (best|record)|my (prs?\b|heaviest)/.test(q)) return 'records';
  if (/volume|tonnage/.test(q) && /my|week|month|lifted|did i/.test(q)) return 'volume';
  if (/equipment/.test(q) && /my (gym|plan|split|workout)|do i have|available|today/.test(q)) return 'equipment';
  if (/today/.test(q) && /planned|workout|training|split|plan|train/.test(q) && !/completed|did i|how many/.test(q)) return 'today';
  if (/how many (workouts|sessions)|workout count|times did i (train|work out)|workouts.*(complete|did i do)/.test(q)
      && !/\b(should|recommend|can i|library|catalog|does fitbox|are there|do you have)\b/.test(q)) return 'count';
  if (/\b(last|recent|previous|past|completed)\b.*\b(workouts?|sessions?)\b|my workout history/.test(q)) return 'history';
  if (/(progress|changed|improved|stronger|compare|how (much )?did i lift)/.test(q) && /\b(my|i|this week|month|last|lift|bench|squat|deadlift)\b/.test(q) && !/my workout (progress|summary)/.test(q)) return 'progress';
  if (/my (active|current|ongoing) (workout|session)|in my workout|my workout (summary|progress)|what (did i add|have i added)|how many (sets|reps|exercises) (have i|did i|are left)/.test(q) && !/\b(add .+ to|edit|save|finish|discard|start|delete|remove)\b/.test(q)) return 'active';
}

export function needsHistory(intent: Intent) {
  return ['progress','skipped','history','count','consistent','volume','records'].includes(intent);
}

export type Answer = {
  text: string;
  // Only constant labels and computed numbers may cross the optional cloud boundary.
  aggregate?: string;
  preview?: { workout: WorkoutTemplate; original?: NonNullable<Library['split']>; dayIndex: number };
};

const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const catalog = (e: Entry) => resolveMovement(e.exerciseName, e.exerciseId ?? undefined);
const plannedId = (e: Day["exercises"][number]) => resolveMovement(e.name,e.id)?.id ?? normalized(e.name);
const key = (e: Entry) => catalog(e)?.id ?? normalized(e.exerciseName);
const date = (d: Date | string) => format(new Date(d), 'MMM d, yyyy');
const monday = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

function target(q: string, id?: string) {
  const input = ' ' + normalized(q) + ' ';
  const named = exercises.filter(e => input.includes(' ' + normalized(e.name) + ' '))
    .sort((a,b) => b.name.length - a.name.length)[0];
  if (named) return named;
  if (/\bbench\b/.test(input)) return exercises.find(e => e.name === 'Bench Press');
  if (/\bdeadlift\b/.test(input)) return exercises.find(e => e.name === 'Deadlifts');
  if (/\bsquat\b/.test(input)) return exercises.find(e => e.name === 'Squats');
  return exercises.find(e => e.id === id);
}

function range(q: string, now: Date): [Date,Date,string] {
  if (/last week/.test(q)) return [addDays(monday(now),-7), monday(now), 'last week'];
  if (/week/.test(q)) return [monday(now), now, 'this week'];
  if (/today/.test(q)) return [startOfDay(now), now, 'today'];
  if (/(over|in|during) the (last|past) month|last 30 days|past month/.test(q))
    return [addDays(startOfDay(now),-29), now, 'in the last 30 days'];
  if (/last month/.test(q)) return [startOfMonth(subMonths(now,1)), startOfMonth(now), 'last month'];
  return [startOfMonth(now), now, 'this month'];
}

export function historyWindow(intent: Intent, input: string, now: Date) {
  const q = input.toLowerCase();
  if (intent === 'skipped') return [monday(now), now, 'this week'] as const;
  if (['consistent','records','history'].includes(intent)) return [undefined, now, 'all time'] as const;
  return range(intent === 'volume' && !/month|today/.test(q) ? q + ' week' : q, now);
}

function getExerciseProgress(history: Session[], exercise: Exercise, label: string): Answer {
  const results = history.flatMap(s => {
    const sets = s.exercises.filter(e => key(e) === exercise.id).flatMap(e => e.sets);
    const best = sets.sort((a,b) => b.weight - a.weight || b.reps - a.reps)[0];
    return best ? [{ ...best, day: date(s.startedAt) }] : [];
  });
  if (!results.length) return { text: 'No completed sets for ' + exercise.name + ' ' + label + '.' };
  const last = results[0], first = results[results.length-1];
  const show = (s: typeof first) => s.day + ' · ' + s.weight + ' kg × ' + s.reps;
  if (results.length === 1) return { text: exercise.name + ' · ' + show(last) + '. Only one session ' + label + ', so there is no change to compare.' };
  const delta = Number((last.weight - first.weight).toFixed(2));
  const change = delta ? (delta > 0 ? '+' : '') + delta + ' kg' : 'Same weight';
  return {
    text: exercise.name + ' · ' + results.length + ' sessions ' + label + '\n' + show(first) + '\n' + show(last) +
      '\n' + change + ' on your heaviest set.' + (last.reps !== first.reps ? ' Reps changed too, so the sets aren’t directly comparable.' : ''),
    aggregate: results.length + ' sessions. First heaviest set ' + first.weight + ' kg × ' + first.reps +
      ' reps. Latest ' + last.weight + ' kg × ' + last.reps + ' reps.',
  };
}

function getPersonalRecords(history: Session[], exercise?: Exercise): Answer {
  const best = new Map<string, { name: string; weight: number; reps: number; day: string }>();
  for (const session of history) for (const entry of session.exercises) {
    if (exercise && key(entry) !== exercise.id) continue;
    for (const set of entry.sets) {
      const old = best.get(key(entry));
      if (!old || set.weight > old.weight || (set.weight === old.weight && set.reps > old.reps))
        best.set(key(entry), { name: catalog(entry)?.name ?? 'Custom exercise', weight: set.weight, reps: set.reps, day: date(session.startedAt) });
    }
  }
  return { text: best.size ? 'Heaviest sets · ties ranked by reps\n' + [...best.values()].map(s =>
    s.name + ' · ' + s.weight + ' kg × ' + s.reps + ' · ' + s.day).join('\n') : 'No recorded sets yet for this request.' };
}

export function findExerciseAlternatives(source: Exercise, equipment: string) {
  const movement = source.name.toLowerCase().match(/press|row|curl|squat|fly|raise|shrug|deadlift|extension|lunge/)?.[0];
  return exercises.filter(e => e.id !== source.id && e.muscleGroup === source.muscleGroup &&
    e.equipment.toLowerCase().includes(equipment) && (!movement || e.name.toLowerCase().includes(movement)))
    .sort((a,b) => Number(b.name.includes(source.name)) - Number(a.name.includes(source.name)));
}

function createWorkoutDraft(day: Day, limit?: number) {
  // Budget five minutes to warm up, 45 seconds of work per set and one minute per transition.
  let seconds = 300;
  const planned: Day['exercises'] = [];
  for (const item of day.exercises) {
    const rest = item.restSeconds ?? 60;
    const cap = limit ? Math.floor((limit * 60 - seconds - 60 + rest) / (45 + rest)) : item.sets;
    const sets = Math.min(item.sets, cap);
    if (sets < 1) continue;
    planned.push({ ...item, sets });
    seconds += 60 + 45 * sets + (sets-1) * rest;
  }
  return { planned, minutes: Math.ceil(seconds / 60) };
}

export function calendarAnswer(intent: 'count' | 'consistent', ordered: { startedAt: string }[], label: string): Answer {
  if (intent === 'count') {
    const count = ordered.length + ' completed workout' + (ordered.length === 1 ? '' : 's') + ' ' + label + '.';
    return { text: count, aggregate: count };
  }
  const weeks = new Map<string,Set<string>>();
  for (const s of ordered) {
    const week = date(monday(new Date(s.startedAt)));
    const days = weeks.get(week) ?? new Set<string>();
    weeks.set(week, days.add(date(s.startedAt)));
  }
  const best = [...weeks].sort((a,b) => b[1].size-a[1].size)[0];
  return { text: best ? 'Week of ' + best[0] + ' · ' + best[1].size + ' distinct training days. Counting Monday through Sunday, with the most recent week winning ties.' : 'No completed workouts yet.' };
}

export function personalAnswer(input: string, intent: Intent, history: Session[], split: Library['split'],
  contextId?: string, now = new Date()): Answer {
  const q = input.toLowerCase();
  const exercise = target(q, intent === 'records' && !q.includes('this exercise') ? undefined : contextId);
  const [start,end,label] = historyWindow(intent,input,now);
  const ordered = history.filter(s => Date.parse(s.startedAt) <= +now).sort((a,b) => Date.parse(b.startedAt)-Date.parse(a.startedAt));
  const period = ordered.filter(s => (!start || Date.parse(s.startedAt) >= +start) && (end === now || Date.parse(s.startedAt) < +end));
  if (intent === 'progress') return exercise ? getExerciseProgress(period, exercise, label)
    : { text: 'Which exercise? Try “How has my bench press changed over the last month?”' };
  if (intent === 'records') return getPersonalRecords(ordered, exercise);
  if (intent === 'count' || intent === 'consistent') return calendarAnswer(intent, period, label);
  if (intent === 'volume') {
    const sets = period.flatMap(s => s.exercises.flatMap(e => e.sets));
    const volume = Number(sets.reduce((sum,s) => sum + s.weight*s.reps,0).toFixed(2));
    const result = volume + ' kg of recorded volume ' + label + ' across ' + sets.length + ' completed sets.';
    return { text: result + ' This uses weight × reps and excludes unrecorded body weight.', aggregate: result };
  }
  if (intent === 'history') {
    const group = /\b(leg|legs|chest|arm|arms|back|core|shoulders?)\b/.exec(q)?.[1].replace(/s$/, '');
    const requested = q.match(/\b(?:last|recent|previous) (\d+|one|two|three|four|five)\b/)?.[1];
    const words = ['zero','one','two','three','four','five'];
    const limit = requested ? Math.min(10, Number(requested) || words.indexOf(requested)) : 3;
    const items = ordered.filter(s => !group || s.exercises.some(e => catalog(e)?.muscleGroup.toLowerCase().replace(/s$/, '') === group)
      || normalized(s.name).split(' ').some(word => word.replace(/s$/, '') === group)).slice(0,limit);
    return { text: items.length ? 'Recent sessions' + (group ? ' including ' + group + ' training' : '') + '\n' +
      items.map(s => {
        const count = s.exercises.reduce((n,e) => n + e.sets.length, 0);
        return date(s.startedAt) + ' · ' + s.name + ' · ' + count + (count === 1 ? ' set' : ' sets');
      }).join('\n') : 'No matching completed workouts.' };
  }

  const index = (now.getDay()+6)%7;
  const today = split?.days[index];
  if (intent === 'skipped') {
    if (!split) return { text: 'Save a weekly split in Split Planner first. I need a schedule to compare with your history.' };
    const missing: string[] = [];
    split.days.slice(0,index+1).forEach((day,i) => {
      if (day.isRest) return;
      const dayKey = date(addDays(monday(now), i));
      const done = new Set(ordered.filter(s => date(s.startedAt) === dayKey).flatMap(s => s.exercises.map(key)));
      const names = day.exercises.filter(e => !done.has(plannedId(e))).map(e => e.name);
      if (names.length) missing.push((i === index ? 'Today, pending' : day.dayName) + ' · ' + names.join(', '));
    });
    return { text: (missing.join('\n') || 'No unlogged exercises through today.') +
      '\nCompared with the current split on each scheduled day. Moved sessions or recent plan edits can affect this list.' };
  }
  if (intent === 'equipment') {
    const gear = new Set(split?.days.flatMap(d => d.isRest ? [] : d.exercises.map(e => e.equipment)));
    return { text: gear.size ? 'Your saved split uses ' + [...gear].join(', ') + '. I can’t verify what is available at your gym.' : 'No equipment list saved. Name the equipment you have for a substitution.' };
  }
  if (intent === 'today') return { text: !today ? 'Save a weekly split first.' : today.isRest ? 'Today is a rest day.' :
    today.title + '\n' + today.exercises.map(e => e.name + ' · ' + e.sets + ' × ' + e.reps).join('\n') };

  let day = today;
  let original = split ?? undefined;
  let note = '';
  let limit: number | undefined;
  if (intent === 'replace') {
    if (!exercise) return { text: 'Open the exercise detail page or name the movement, for example “Replace bench press with dumbbells”.' };
    const gear = q.match(/dumbbell|barbell|bodyweight|cable|machine/)?.[0];
    if (!gear) return { text: 'What equipment should I use instead? Try dumbbells, barbell, cable or bodyweight.' };
    const alt = findExerciseAlternatives(exercise,gear)[0];
    if (!alt) return { text: 'No matching ' + gear + ' movement for ' + exercise.name + ' in the FitBox catalog.' };
    const replacement = { id: alt.id, name: alt.name, muscleGroup: alt.muscleGroup, equipment: alt.equipment };
    note = exercise.name + ' → ' + alt.name + '. Choose a new load for the different equipment.\n';
    if (day && !day.isRest && day.exercises.some(e => plannedId(e) === exercise.id)) {
      day = { ...day, exercises: day.exercises.map(e => plannedId(e) === exercise.id ? { ...e, ...replacement } : e) };
    } else {
      original = undefined;
      day = { dayId: 'alternative', dayName: '', title: alt.name, isRest: false, exercises: [{ ...replacement, sets: 3, reps: '8–10' }] };
    }
  } else {
    limit = Number(q.match(/(\d+)\s*[- ]?min/)?.[1] ?? 30);
    if (limit < 10 || limit > 180) return { text: 'Choose a duration from 10 to 180 minutes.' };
    if (!day || day.isRest) return { text: day ? 'Today is a rest day. Your split is unchanged.' : 'Save a weekly split before shortening today’s workout.' };
    note = 'Target ' + limit + ' min. Includes 5 min warm-up, 45 sec per set, rests and transitions. Exercises kept in plan order.\n';
  }
  const { planned, minutes } = createWorkoutDraft(day,limit);
  if (!planned.length) return { text: 'No exercises fit this draft. Your plan is unchanged.' };
  const workout: WorkoutTemplate = {
    id: 'coach-' + crypto.randomUUID(), title: day.title + (limit ? ' · ' + limit + ' min' : ' · alternative'),
    category: 'Strength', description: 'Personal coach draft', difficulty: 'Intermediate', durationMinutes: minutes,
    equipment: [...new Set(planned.map(e => e.equipment))], targetMuscles: [...new Set(planned.map(e => e.muscleGroup))],
    exercises: planned, tags: ['Custom', 'Coach'],
  };
  return { text: '**Preview · about ' + minutes + ' min**\n' + note + planned.map(e => e.name + ' · ' + e.sets + ' × ' + e.reps).join('\n') +
    '\nNothing saved yet.', preview: { workout, original, dayIndex: index } };
}
