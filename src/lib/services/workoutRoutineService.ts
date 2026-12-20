import { z } from 'zod';
import type { WorkoutTemplate } from '@/data/workoutTemplates';
import { useAuth } from '@/contexts/AuthContext';
import { useMemo } from 'react';

const strings = z.array(z.string());
const exercises = z.array(z.object({
  id: z.string(), name: z.string(), muscleGroup: z.string(), equipment: z.string(),
  sets: z.number(), reps: z.string(), restSeconds: z.number().optional(),
}));
const workouts = z.array(z.object({
  id: z.string(), title: z.string(), description: z.string(),
  category: z.enum(['Strength', 'Hypertrophy', 'Cardio & HIIT', 'Mobility & Recovery', 'Home & Calisthenics']),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  durationMinutes: z.number(), equipment: strings, targetMuscles: strings,
  exercises, tags: strings, estimatedCaloriesBurned: z.number().optional(),
}));
const days = z.array(z.object({
  dayId: z.string(), dayName: z.string(), title: z.string(), isRest: z.boolean(), exercises,
})).length(7);
const library = z.object({
  custom: workouts, favoriteWorkouts: strings, favoriteRoutines: strings,
  split: z.object({
    version: z.literal(2), templateId: z.string().nullable(), name: z.string(),
    days, updatedAt: z.string(),
  }).nullable(),
});
export type Library = z.infer<typeof library>;
const empty: Library = { custom: [], favoriteWorkouts: [], favoriteRoutines: [], split: null };
const legacy = ['fitbox_custom_workouts_v1', 'fitbox_favorite_workouts_v1',
  'fitbox_favorite_routines_v1', 'fitbox_weekly_split_v1'];

export function createLibrary(owner: string | null) {
  const key = 'fitbox:' + owner + ':library:v2';
  function read() {
    if (!owner) throw new Error('No library owner');
    const raw = localStorage.getItem(key);
    return raw === null ? empty : library.parse(JSON.parse(raw));
  }

  function save(change: (current: Library) => Library) {
    try {
      const value = library.parse(change(read()));
      localStorage.setItem(key, JSON.stringify(value));
      return { success: true as const, value };
    } catch {
      return { success: false as const, message: 'Check browser storage and available space, then retry. Existing data was not replaced.' };
    }
  }

  return {
    snapshot() {
      try {
        const current = read();
        const canImport = legacy.some((k, i) => (i !== 3 || !current.split) && localStorage.getItem(k) !== null);
        return { ...current, failed: false, canImport };
      } catch {
        return { ...empty, failed: true, canImport: false };
      }
    },
    saveUserCustomWorkout(item: WorkoutTemplate) {
      return save(data => ({ ...data, custom: [item, ...data.custom.filter(w => w.id !== item.id)] }));
    },
    toggle(field: 'favoriteWorkouts' | 'favoriteRoutines', id: string) {
      return save(data => ({ ...data, [field]: data[field].includes(id)
        ? data[field].filter(v => v !== id) : [...data[field], id] }));
    },
    saveSplit(split: NonNullable<Library['split']>) {
      return save(data => ({ ...data, split }));
    },
    applyCoachDay(original: NonNullable<Library['split']>, index: number, workout: WorkoutTemplate) {
      const result = save(data => {
        if (!data.split || JSON.stringify(data.split) !== JSON.stringify(original) ||
            (new Date().getDay() + 6) % 7 !== index) throw new Error('Stale preview');
        const days = data.split.days.map((day, i) => i === index
          ? { ...day, title: workout.title, exercises: workout.exercises } : day);
        return { ...data, split: { ...data.split, days, updatedAt: new Date().toISOString() } };
      });
      if (result.success) window.dispatchEvent(new Event('fitbox:coach-split'));
      return result;
    },
    importLegacy() {
      // One validated write before retiring any unowned keys. Retrying a partial cleanup is safe.
      let moveSplit = false;
      const result = save(data => {
        moveSplit = !data.split;
        const [custom, favorites, routines, split] = legacy.map(k => localStorage.getItem(k));
        const imported = workouts.parse(JSON.parse(custom ?? '[]'));
        return {
          custom: [...data.custom, ...imported.filter(w => !data.custom.some(v => v.id === w.id))],
          favoriteWorkouts: [...new Set([...data.favoriteWorkouts, ...strings.parse(JSON.parse(favorites ?? '[]'))])],
          favoriteRoutines: [...new Set([...data.favoriteRoutines, ...strings.parse(JSON.parse(routines ?? '[]'))])],
          split: data.split ?? (split ? { version: 2, name: 'Imported plan', templateId: null,
            days: days.parse(JSON.parse(split)), updatedAt: new Date().toISOString() } : null),
        };
      });
      if (result.success) {
        try {
          legacy.forEach((k, index) => {
            if (index !== 3 || moveSplit) localStorage.removeItem(k);
          });
        } catch {
          return { success: false as const, message: 'Imported, but older browser data could not be cleared.' };
        }
      }
      return result;
    },
  };
}

export function useLibrary() {
  const { user, authUserId } = useAuth();
  const owner = user?.isGuest ? 'guest:' + user.guestSessionId : authUserId;
  return useMemo(() => createLibrary(owner), [owner]);
}
