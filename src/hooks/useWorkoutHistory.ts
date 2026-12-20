import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

const sessionSchema = z.object({
  id: z.string(), name: z.string(), startedAt: z.string(), endedAt: z.string(),
  exercises: z.array(z.object({
    id: z.string(), exerciseId: z.string().optional(), exerciseName: z.string(),
    sets: z.array(z.object({
      id: z.string(), setNumber: z.number(), weight: z.number(), reps: z.number(), completed: z.boolean(),
    })),
  })),
});
export type Session = z.infer<typeof sessionSchema>;
type Entry = Session['exercises'][number];
type Change = { session: Session } & (
  | { action: 'delete' }
  | { action: 'rename'; name: string }
  | { action: 'correct'; logId: string; setId: string; weight: number; reps: number }
);

export function readGuestHistory(key: string) {
  return z.array(sessionSchema).parse(JSON.parse(localStorage.getItem(key) ?? '[]'));
}

const legacyGuestKey = 'fitbox:guestWorkoutHistory';

export function hasOlderHistory() {
  try { return localStorage.getItem(legacyGuestKey) !== null; } catch { return false; }
}

export function importOlderHistory(key: string) {
  const current = readGuestHistory(key);
  const old = readGuestHistory(legacyGuestKey);
  const merged = [...current, ...old.filter(item => !current.some(s => s.id === item.id))];
  merged.sort((a,b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  localStorage.setItem(key, JSON.stringify(merged.slice(0, 20)));
  localStorage.removeItem(legacyGuestKey);
}

export function completedOnly(session: Session): Session {
  return { ...session, exercises: session.exercises.map(e => ({
    ...e, sets: e.sets.filter(set => set.completed),
  })).filter(e => e.sets.length) };
}

type HistoryFilter = { from?: Date; until: Date; signal: AbortSignal };

export async function fetchTrainingDates(profileId: string, filter: HistoryFilter) {
  const dates: { startedAt: string }[] = [];
  for (;;) {
    const query = supabase.from('workout_sessions').select('started_at')
      .eq('user_id', profileId).eq('status','completed')
      .lt('started_at', filter.until.toISOString())
      .order('started_at', { ascending: false }).order('id').range(dates.length, dates.length+499);
    if (filter.from) query.gte('started_at', filter.from.toISOString());
    const { data,error } = await query.abortSignal(filter.signal);
    if (error) throw error;
    dates.push(...data.map(row => ({ startedAt: row.started_at })));
    if (data.length < 500) return dates;
  }
}

export async function fetchAccountHistory(profileId: string, filter?: HistoryFilter) {
  const sessions: Session[] = [];
  for (;;) {
    const query = supabase.from('workout_sessions')
      .select('id,name,started_at,ended_at,workout_logs(id,exercise_id,exercise_name,order_index,workout_sets(id,set_number,weight,reps,completed))')
      .eq('user_id', profileId).eq('status', 'completed')
      .order('started_at', { ascending: false }).order('id')
      .range(sessions.length, sessions.length + 99);
    if (filter) {
      query.lt('started_at', filter.until.toISOString()).abortSignal(filter.signal);
      if (filter.from) query.gte('started_at', filter.from.toISOString());
    }
    const { data, error } = await query;
    if (error) throw error;
    for (const row of data) {
      sessions.push(completedOnly({
        id: row.id, name: row.name, startedAt: row.started_at, endedAt: row.ended_at ?? row.started_at,
        exercises: row.workout_logs.sort((a,b) => a.order_index - b.order_index).map(e => ({
          id: e.id, exerciseName: e.exercise_name, exerciseId: e.exercise_id ?? undefined,
          sets: e.workout_sets.sort((a,b) => a.set_number - b.set_number).map(s => ({
            id: s.id, setNumber: s.set_number, weight: s.weight, reps: s.reps, completed: s.completed,
          })),
        })),
      }));
    }
    if (data.length < 100) return sessions;
  }
}

function editGuest(key: string, change: Change) {
  const sessions = readGuestHistory(key);
  const index = sessions.findIndex(s => s.id === change.session.id);
  if (index < 0) throw new Error('This workout no longer exists.');
  const session = sessions[index];
  if (change.action === 'delete') sessions.splice(index, 1);
  else if (change.action === 'rename') session.name = change.name;
  else {
    const set = session.exercises.find(e => e.id === change.logId)?.sets.find(s => s.id === change.setId);
    if (!set) throw new Error('This set no longer exists.');
    set.weight = change.weight;
    set.reps = change.reps;
  }
  localStorage.setItem(key, JSON.stringify(sessions));
}

async function editAccount(profileId: string, change: Change) {
  const request = change.action === 'correct'
    ? supabase.from('workout_sets').update({ weight: change.weight, reps: change.reps })
      .eq('id', change.setId).eq('log_id', change.logId).eq('completed', true)
    : (change.action === 'delete'
      ? supabase.from('workout_sessions').delete()
      : supabase.from('workout_sessions').update({ name: change.name }))
      .eq('id', change.session.id).eq('status', 'completed').eq('user_id', profileId);
  const { error } = await request.select('id').single();
  if (error) throw error;
}

export function useHistoryOwner() {
  const { user, profileId } = useAuth();
  const guestKey = user?.isGuest ? 'fitbox:guestWorkoutHistory:' + user.guestSessionId : null;
  return { guestKey, profileId, queryKey: ['workout-history', guestKey ?? profileId] };
}

export function useWorkoutHistory() {
  const { guestKey, profileId, queryKey } = useHistoryOwner();
  return useQuery({
    queryKey, staleTime: 30000, retry: 1,
    queryFn: () => {
      if (guestKey) return readGuestHistory(guestKey).map(completedOnly);
      if (!profileId) throw new Error('Profile unavailable');
      return fetchAccountHistory(profileId);
    },
  });
}

export function useEditHistory() {
  const client = useQueryClient();
  const { guestKey, profileId, queryKey } = useHistoryOwner();
  return useMutation({
    mutationFn: async (change: Change) => {
      if (guestKey) return editGuest(guestKey, change);
      if (!profileId) throw new Error('Profile unavailable');
      await editAccount(profileId, change);
    },
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
}

export const exerciseKey = (entry: Pick<Entry, 'exerciseId' | 'exerciseName'>) =>
  entry.exerciseId || entry.exerciseName.trim().toLowerCase();

export function previousSets(history: Session[], exercise: Pick<Entry, 'exerciseId' | 'exerciseName'>) {
  return history.flatMap(session => session.exercises
    .filter(e => exerciseKey(e) === exerciseKey(exercise))
    .map(e => ({ session, sets: e.sets })));
}

export function summary(session: Session, older: Session[]) {
  const sets = session.exercises.flatMap(e => e.sets);
  const volume = (item: Session) => item.exercises.flatMap(e => e.sets)
    .reduce((sum, s) => sum + s.weight * s.reps, 0);
  const signature = (item: Session) => JSON.stringify(item.exercises.map(exerciseKey).sort());
  const previous = older.find(item => signature(item) === signature(session));
  const baseline = previous && volume(previous);
  const records = new Set<string>();
  for (const entry of session.exercises) {
    const best = previousSets(older, entry).flatMap(row => row.sets).reduce((max,s) => Math.max(max,s.weight), 0);
    if (entry.sets.some(set => set.weight > best)) records.add(entry.exerciseName);
  }
  return {
    minutes: Math.max(0, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60000)),
    sets: sets.length, reps: sets.reduce((n,s) => n + s.reps, 0),
    volume: volume(session), records: [...records],
    change: baseline ? ((volume(session) / baseline - 1) * 100).toFixed(1) : null,
  };
}
