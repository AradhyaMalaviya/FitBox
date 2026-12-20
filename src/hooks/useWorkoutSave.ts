import { readGuestHistory, useHistoryOwner } from './useWorkoutHistory';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { ActiveWorkout } from '@/contexts/WorkoutContext';

export const useWorkoutSave = () => {
  const { user, profileId } = useAuth();

  const { guestKey, queryKey } = useHistoryOwner();
  const client = useQueryClient();
  return useMutation({
    onSuccess: () => { void client.invalidateQueries({ queryKey }); },
    mutationFn: async (workout: ActiveWorkout) => {
      const completed = workout.exercises.filter(e => e.sets.some(s => s.completed));
      if (user?.isGuest && guestKey) {
        const guestSession = {
          id: workout.id,
          name: workout.name,
          startedAt: workout.startedAt.toISOString(),
          endedAt: new Date().toISOString(),
          exercises: workout.exercises,
        };
        try {
          const key = guestKey;
          const previous = readGuestHistory(key);
          const latest = [guestSession, ...previous.filter(session => session?.id !== workout.id)];
          localStorage.setItem(key, JSON.stringify(latest.slice(0, 20)));
        } catch {
          throw new Error('Could not save to browser storage. Your workout is still open. Free some space and try again.');
        }
        return {
          sessionId: guestSession.id,
          exerciseCount: completed.length,
          setCount: workout.exercises.reduce((total, exercise) => total + exercise.sets.filter(set => set.completed).length, 0),
          isGuest: true,
        };
      }

      if (!profileId) throw new Error('Your workout profile is unavailable. Try signing in again.');

      const { data, error } = await supabase.rpc('save_completed_workout', {
        p_session_id: workout.id,
        p_profile_id: profileId,
        p_name: workout.name,
        p_started_at: workout.startedAt.toISOString(),
        p_exercises: completed.map(exercise => ({
          exercise_name: exercise.exerciseName,
          exercise_id: exercise.exerciseId ?? null,
          sets: exercise.sets.filter(set => set.completed).map(set => ({
            set_number: set.setNumber,
            weight: set.weight,
            reps: set.reps,
          })),
        })),
      }).single();

      if (error || !data) {
        throw new Error(error?.message || 'Could not save your workout. Please try again.');
      }

      return {
        sessionId: data.session_id,
        exerciseCount: data.exercise_count,
        setCount: data.set_count,
        isGuest: false,
      };
    },
  });
};
