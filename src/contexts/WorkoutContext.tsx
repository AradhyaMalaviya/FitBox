import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';

export interface WorkoutSet {
  id: string;
  setNumber: number;
  weight: number;
  reps: number;
  completed: boolean;
}

export interface ExerciseLog {
  id: string;
  exerciseId?: string;
  exerciseName: string;
  repTarget?: string;
  orderIndex: number;
  sets: WorkoutSet[];
}

export interface ActiveWorkout {
  id: string;
  name: string;
  startedAt: Date;
  exercises: ExerciseLog[];
}

interface ExercisePrescription {
  sets?: number;
  reps?: number | string;
  weight?: number;
}

interface PlannedExercise extends ExercisePrescription {
  previousSets?: Pick<WorkoutSet, "weight" | "reps">[];
  id: string;
  name: string;
}

interface WorkoutContextType {
  activeWorkout: ActiveWorkout | null;
  elapsedSeconds: number;
  startWorkout: (name: string) => void;
  launchPlannedWorkout: (name: string, exercises: PlannedExercise[]) => void;
  endWorkout: (id: string) => void;
  discardWorkout: () => void;
  addExercise: (exerciseName: string, exerciseId?: string, prescription?: ExercisePrescription) => void;
  removeExercise: (exerciseLogId: string) => void;
  addSet: (exerciseLogId: string) => void;
  removeSet: (exerciseLogId: string, setId: string) => void;
  updateSet: (exerciseLogId: string, setId: string, updates: Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'completed'>>) => void;
  getCompletedSetsCount: () => number;
}

const WorkoutContext = createContext<WorkoutContextType | undefined>(undefined);

const generateId = () => Math.random().toString(36).substring(2, 15);

function createExerciseLog(
  exerciseName: string,
  exerciseId: string | undefined,
  orderIndex: number,
  { sets = 1, reps = 0, weight = 0 }: ExercisePrescription = {},
): ExerciseLog {
  const repTarget = typeof reps === 'string' ? reps.trim() : undefined;
  const numericTarget = repTarget?.match(/^(\d+)(?:\s*[-–]\s*\d+)?(?:\s+reps?)?(?:\s*\/\s*(?:arm|leg|side))?$/i);
  const initialReps = typeof reps === 'number' ? reps : Number(numericTarget?.[1] ?? 0);
  const setCount = Number.isFinite(sets) ? Math.min(8, Math.max(1, Math.floor(sets))) : 1;
  return {
    id: generateId(),
    exerciseId,
    exerciseName,
    repTarget,
    orderIndex,
    sets: Array.from({ length: setCount }, (_, index) => ({
      id: generateId(),
      setNumber: index + 1,
      weight: Math.max(weight, 0),
      reps: Math.max(initialReps, 0),
      completed: false,
    })),
  };
}

export const WorkoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const owner = user?.isGuest ? `guest:${user.guestSessionId}` : user?.authUserId ?? 'signed-out';
  return <WorkoutState key={owner} storageKey={`fitbox:activeWorkout:${owner}`}>{children}</WorkoutState>;
};

function WorkoutState({ children, storageKey }: { children: React.ReactNode; storageKey: string }) {
  const navigate = useNavigate();
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkout | null>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      const startedAt = new Date(parsed.startedAt);
      if (!parsed.name || !Array.isArray(parsed.exercises) || !Number.isFinite(startedAt.getTime())) {
        return null;
      }
      return { ...parsed, startedAt, id: parsed.id || crypto.randomUUID() };
    } catch (error) {
      console.warn('Failed to restore workout:', error);
      return null;
    }
  });
  const [plannedWorkout, setPlannedWorkout] = useState<{ name: string; exercises: PlannedExercise[] } | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  // The state initializer restores storage before the persistence effect can run.
  useEffect(() => {
    try {
      if (activeWorkout) {
        localStorage.setItem(storageKey, JSON.stringify(activeWorkout));
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch (error) {
      console.warn('Failed to persist workout:', error);
    }
  }, [activeWorkout, storageKey]);

  // Timer logic
  const isWorkoutActive = !!activeWorkout;
  const workoutStartedAt = activeWorkout?.startedAt;

  useEffect(() => {
    if (isWorkoutActive && workoutStartedAt) {
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - workoutStartedAt.getTime()) / 1000);
        setElapsedSeconds(elapsed);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setElapsedSeconds(0);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isWorkoutActive, workoutStartedAt]);

  const startWorkout = useCallback((name: string) => {
    const workout = {
      id: crypto.randomUUID(),
      name,
      startedAt: new Date(),
      exercises: [],
    };
    setActiveWorkout(current => current ?? workout);
  }, []);

  const openPlannedWorkout = (name: string, exercises: PlannedExercise[]) => {
    setActiveWorkout({
      id: crypto.randomUUID(),
      name,
      startedAt: new Date(),
      exercises: exercises.map((exercise, index) => {
        const log = createExerciseLog(exercise.name, exercise.id, index, exercise);
        if (exercise.previousSets?.length) {
          log.sets = exercise.previousSets.map(({ weight, reps }, i) => ({
            id: generateId(), setNumber: i + 1, completed: false, weight, reps,
          }));
        }
        return log;
      }),
    });
    toast({ title: 'Workout session launched', description: `Loaded "${name}" into the tracker.` });
    navigate('/workout/active');
  };

  const launchPlannedWorkout = (name: string, exercises: PlannedExercise[]) => {
    if (activeWorkout) {
      setPlannedWorkout({ name, exercises });
    } else {
      openPlannedWorkout(name, exercises);
    }
  };

  const endWorkout = useCallback((id: string) => {
    setActiveWorkout(current => current?.id === id ? null : current);
  }, []);

  const discardWorkout = useCallback(() => {
    setActiveWorkout(null);
    setElapsedSeconds(0);
  }, []);

  const addExercise = useCallback((
    exerciseName: string,
    exerciseId?: string,
    prescription: ExercisePrescription = {},
  ) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      const newExercise = createExerciseLog(exerciseName, exerciseId, prev.exercises.length, prescription);
      return {
        ...prev,
        exercises: [...prev.exercises, newExercise],
      };
    });
  }, []);

  const removeExercise = useCallback((exerciseLogId: string) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.filter(e => e.id !== exerciseLogId),
      };
    });
  }, []);

  const addSet = useCallback((exerciseLogId: string) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map(exercise => {
          if (exercise.id !== exerciseLogId) return exercise;
          const lastSet = exercise.sets[exercise.sets.length - 1];
          const newSet: WorkoutSet = {
            id: generateId(),
            setNumber: exercise.sets.length + 1,
            weight: lastSet?.weight ?? 0,
            reps: lastSet?.reps ?? 0,
            completed: false,
          };
          return {
            ...exercise,
            sets: [...exercise.sets, newSet],
          };
        }),
      };
    });
  }, []);

  const removeSet = useCallback((exerciseLogId: string, setId: string) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map(exercise => {
          if (exercise.id !== exerciseLogId) return exercise;
          const filteredSets = exercise.sets.filter(s => s.id !== setId);
          // Renumber sets
          return {
            ...exercise,
            sets: filteredSets.map((s, idx) => ({ ...s, setNumber: idx + 1 })),
          };
        }),
      };
    });
  }, []);

  const updateSet = useCallback((exerciseLogId: string, setId: string, updates: Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'completed'>>) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map(exercise => {
          if (exercise.id !== exerciseLogId) return exercise;
          return {
            ...exercise,
            sets: exercise.sets.map(set => {
              if (set.id !== setId) return set;
              return { ...set, ...updates };
            }),
          };
        }),
      };
    });
  }, []);

  const getCompletedSetsCount = useCallback(() => {
    if (!activeWorkout) return 0;
    return activeWorkout.exercises.reduce((total, exercise) => {
      return total + exercise.sets.filter(s => s.completed).length;
    }, 0);
  }, [activeWorkout]);

  return (
    <WorkoutContext.Provider value={{
      activeWorkout,
      elapsedSeconds,
      startWorkout,
      launchPlannedWorkout,
      endWorkout,
      discardWorkout,
      addExercise,
      removeExercise,
      addSet,
      removeSet,
      updateSet,
      getCompletedSetsCount,
    }}>
      {children}
      <AlertDialog open={plannedWorkout !== null} onOpenChange={open => { if (!open) setPlannedWorkout(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your active workout?</AlertDialogTitle>
            <AlertDialogDescription>
              Starting {plannedWorkout?.name} will discard your current session and any sets you have logged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep current workout</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (plannedWorkout) openPlannedWorkout(plannedWorkout.name, plannedWorkout.exercises);
            }}>
              Replace workout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkoutContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- Intentional co-location of Provider and Hook
export const useWorkout = () => {
  const context = useContext(WorkoutContext);
  if (context === undefined) {
    throw new Error('useWorkout must be used within a WorkoutProvider');
  }
  return context;
};
