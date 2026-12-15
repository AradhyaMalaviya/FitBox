/**
 * Client-Side Mock Database Layer for FitBox Prototype.
 * Provides 1:1 structural parity with Postgres/Supabase tables using localStorage.
 */

import type {
  GymBuddyProfile,
  GymBuddyMatch,
  GymBuddySwipe,
  GymBuddyMessage,
  GymBuddyCandidate,
  GymBuddySessionLog,
} from './gymBuddyTypes';
import { calculateCompatibilityScore } from './compatibilityScore';

export interface MockProfile {
  id: string;
  username: string;
  phone?: string;
  displayName: string;
  bio?: string;
  fitnessGoals: string[];
  workoutSplit: string;
  experienceLevel: string;
  preferredTimings: string[];
  gymLocation: string;
  avatarUrl?: string;
  isDiscoverable: boolean;
  profileVisibility: 'public' | 'private';
  gender?: string;
  createdAt: string;
}

export interface MockWorkoutSession {
  id: string;
  user_id: string;
  name: string;
  started_at: string;
  completed_at: string;
  duration_seconds: number;
}

export interface MockWorkoutLog {
  id: string;
  session_id: string;
  exercise_name: string;
  exercise_id: string;
  order_index: number;
}

export interface MockWorkoutSet {
  id: string;
  log_id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
}

export type MockGymBuddyProfile = GymBuddyProfile;

export interface MockSwipe {
  id: string;
  swiper_id: string;
  target_id: string;
  direction: 'left' | 'right';
  created_at: string;
}

export interface MockMatch {
  id: string;
  user1_id: string;
  user2_id: string;
  matched_at: string;
  shared_streak: number;
  last_session_logged?: string;
}

export interface MockMessage {
  id: string;
  match_id: string;
  sender_id: string;
  content: string;
  sent_at: string;
  is_read: boolean;
}

const STORAGE_KEYS = {
  PROFILES: 'fitbox_profiles',
  WORKOUT_SESSIONS: 'fitbox_workout_sessions',
  WORKOUT_LOGS: 'fitbox_workout_logs',
  WORKOUT_SETS: 'fitbox_workout_sets',
  GYMBUDDY_PROFILES: 'fitbox_gymbuddy_profiles',
  GYMBUDDY_SWIPES: 'fitbox_gymbuddy_swipes',
  GYMBUDDY_MATCHES: 'fitbox_gymbuddy_matches',
  GYMBUDDY_MESSAGES: 'fitbox_gymbuddy_messages',
  GYMBUDDY_SESSION_LOGS: 'fitbox_gymbuddy_session_logs',
  CURRENT_SESSION: 'fitbox_current_session',
};

// Seed Fictional GymBuddy Profiles (15-20 profiles)
export const INITIAL_GYMBUDDY_PROFILES: MockGymBuddyProfile[] = [
  {
    id: 'buddy-1',
    display_name: 'Aarav Sharma',
    bio: 'PPL lifter pushing heavy volume at Cult Fit HSR. Looking for a serious leg day partner!',
    fitness_goals: ['muscle_gain', 'strength'],
    workout_split: 'push_pull_legs',
    experience_level: 'intermediate',
    preferred_timings: ['early_morning'],
    gym_location: 'Cult Fit, HSR Layout, Bengaluru',
    gender: 'male',
    age_range_min: 22,
    age_range_max: 28,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-1.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-2',
    display_name: 'Priya Patel',
    bio: 'Athletic functional training & powerlifting. 5 AM club at Gold Gym Koramangala!',
    fitness_goals: ['strength', 'endurance'],
    workout_split: 'upper_lower',
    experience_level: 'advanced',
    preferred_timings: ['early_morning'],
    gym_location: 'Gold Gym, Koramangala, Bengaluru',
    gender: 'female',
    age_range_min: 24,
    age_range_max: 30,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-2.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-3',
    display_name: 'Rohan Verma',
    bio: 'Bro split fan. Arm day every Friday. Let us hit PRs together!',
    fitness_goals: ['muscle_gain'],
    workout_split: 'bro_split',
    experience_level: 'intermediate',
    preferred_timings: ['evening'],
    gym_location: 'Fitness First, Indiranagar, Bengaluru',
    gender: 'male',
    age_range_min: 20,
    age_range_max: 26,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-3.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-4',
    display_name: 'Ananya Iyer',
    bio: 'Full body strength & mobility enthusiast. Always down for post-workout protein smoothie.',
    fitness_goals: ['endurance', 'flexibility'],
    workout_split: 'full_body',
    experience_level: 'beginner',
    preferred_timings: ['flexible'],
    gym_location: 'Snap Fitness, Whitefield, Bengaluru',
    gender: 'female',
    age_range_min: 21,
    age_range_max: 27,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-4.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-5',
    display_name: 'Vikram Singh',
    bio: 'Powerlifter squatting 200kg+. Need a reliable spotter for heavy bench & deadlifts.',
    fitness_goals: ['strength'],
    workout_split: 'push_pull_legs',
    experience_level: 'advanced',
    preferred_timings: ['evening'],
    gym_location: 'Cult Fit, HSR Layout, Bengaluru',
    gender: 'male',
    age_range_min: 25,
    age_range_max: 32,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-5.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-6',
    display_name: 'Sneha Kulkarni',
    bio: 'HIIT & cardio hybrid training. Preparing for a 10K while building lean muscle.',
    fitness_goals: ['endurance', 'fat_loss'],
    workout_split: 'cardio_focused',
    experience_level: 'intermediate',
    preferred_timings: ['early_morning'],
    gym_location: 'Gold Gym, Jayanagar, Bengaluru',
    gender: 'female',
    age_range_min: 23,
    age_range_max: 29,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-6.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-7',
    display_name: 'Kabir Mehta',
    bio: 'Calisthenics & weighted dips addict. Training at Cubbon Park outdoors & local gym.',
    fitness_goals: ['endurance', 'muscle_gain'],
    workout_split: 'athletic',
    experience_level: 'intermediate',
    preferred_timings: ['flexible'],
    gym_location: 'Anytime Fitness, MG Road, Bengaluru',
    gender: 'male',
    age_range_min: 22,
    age_range_max: 27,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-7.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-8',
    display_name: 'Diya Nambiar',
    bio: 'Upper/Lower split focus with emphasis on posterior chain. Let us get disciplined!',
    fitness_goals: ['muscle_gain', 'strength'],
    workout_split: 'upper_lower',
    experience_level: 'intermediate',
    preferred_timings: ['evening'],
    gym_location: 'Cult Fit, Bellandur, Bengaluru',
    gender: 'female',
    age_range_min: 24,
    age_range_max: 30,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-8.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-9',
    display_name: 'Siddharth Rao',
    bio: 'Strict PPL program. Track macros carefully & push progressive overload every session.',
    fitness_goals: ['muscle_gain'],
    workout_split: 'push_pull_legs',
    experience_level: 'intermediate',
    preferred_timings: ['early_morning'],
    gym_location: 'Fitness First, Indiranagar, Bengaluru',
    gender: 'male',
    age_range_min: 23,
    age_range_max: 29,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-9.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-10',
    display_name: 'Rhea Deshmukh',
    bio: 'Full body strength workouts 3x a week. Consistent and focused training sessions.',
    fitness_goals: ['general_fitness', 'strength'],
    workout_split: 'full_body',
    experience_level: 'beginner',
    preferred_timings: ['evening'],
    gym_location: 'Gold Gym, Koramangala, Bengaluru',
    gender: 'female',
    age_range_min: 22,
    age_range_max: 28,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-10.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-11',
    display_name: 'Arjun Das',
    bio: 'Hybrid athlete combining heavy compound lifts with sprint conditioning.',
    fitness_goals: ['endurance', 'general_fitness'],
    workout_split: 'athletic',
    experience_level: 'advanced',
    preferred_timings: ['early_morning'],
    gym_location: 'Cult Fit, HSR Layout, Bengaluru',
    gender: 'male',
    age_range_min: 26,
    age_range_max: 33,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-11.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-12',
    display_name: 'Kavya Reddy',
    bio: 'PPL routine focusing on glute & hamstrings hypertrophy. Looking for workout partner.',
    fitness_goals: ['muscle_gain', 'general_fitness'],
    workout_split: 'push_pull_legs',
    experience_level: 'intermediate',
    preferred_timings: ['evening'],
    gym_location: 'Snap Fitness, Whitefield, Bengaluru',
    gender: 'female',
    age_range_min: 23,
    age_range_max: 29,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-12.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-13',
    display_name: 'Manish Pandey',
    bio: 'Classic 5-day bro split. Biceps, triceps, chest, back, legs. Old school lifting.',
    fitness_goals: ['muscle_gain', 'strength'],
    workout_split: 'bro_split',
    experience_level: 'intermediate',
    preferred_timings: ['early_morning'],
    gym_location: 'Cult Fit, Bellandur, Bengaluru',
    gender: 'male',
    age_range_min: 24,
    age_range_max: 30,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-13.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-14',
    display_name: 'Tara Kapoor',
    bio: 'Cardio & core split. High energy HIIT & endurance training.',
    fitness_goals: ['fat_loss', 'endurance'],
    workout_split: 'cardio_focused',
    experience_level: 'beginner',
    preferred_timings: ['flexible'],
    gym_location: 'Gold Gym, Jayanagar, Bengaluru',
    gender: 'female',
    age_range_min: 20,
    age_range_max: 25,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-14.webp',
    created_at: new Date().toISOString(),
  },
  {
    id: 'buddy-15',
    display_name: 'Nikhil Roy',
    bio: 'Upper/Lower body split focused on progressive overload and form precision.',
    fitness_goals: ['strength', 'muscle_gain'],
    workout_split: 'upper_lower',
    experience_level: 'advanced',
    preferred_timings: ['evening'],
    gym_location: 'Anytime Fitness, MG Road, Bengaluru',
    gender: 'male',
    age_range_min: 27,
    age_range_max: 34,
    is_discoverable: true,
    profile_visibility: 'public',
    avatar_url: '/images/gymbuddy/buddy-15.webp',
    created_at: new Date().toISOString(),
  }
];

export const getStorageItem = <T>(key: string, defaultValue: T): T => {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
  } catch (e) {
    console.error(`Error reading ${key} from localStorage:`, e);
    return defaultValue;
  }
};

export const setStorageItem = <T>(key: string, value: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Error writing ${key} to localStorage:`, e);
  }
};

export const initMockDatabase = () => {
  // Ensure default gymbuddy profiles exist
  const existingProfiles = getStorageItem<MockGymBuddyProfile[]>(STORAGE_KEYS.GYMBUDDY_PROFILES, []);
  if (existingProfiles.length === 0) {
    setStorageItem(STORAGE_KEYS.GYMBUDDY_PROFILES, INITIAL_GYMBUDDY_PROFILES);
  }

  // Ensure default arrays exist
  if (!localStorage.getItem(STORAGE_KEYS.PROFILES)) setStorageItem(STORAGE_KEYS.PROFILES, []);
  if (!localStorage.getItem(STORAGE_KEYS.WORKOUT_SESSIONS)) setStorageItem(STORAGE_KEYS.WORKOUT_SESSIONS, []);
  if (!localStorage.getItem(STORAGE_KEYS.WORKOUT_LOGS)) setStorageItem(STORAGE_KEYS.WORKOUT_LOGS, []);
  if (!localStorage.getItem(STORAGE_KEYS.WORKOUT_SETS)) setStorageItem(STORAGE_KEYS.WORKOUT_SETS, []);
  if (!localStorage.getItem(STORAGE_KEYS.GYMBUDDY_SWIPES)) setStorageItem(STORAGE_KEYS.GYMBUDDY_SWIPES, []);
  if (!localStorage.getItem(STORAGE_KEYS.GYMBUDDY_MATCHES)) setStorageItem(STORAGE_KEYS.GYMBUDDY_MATCHES, []);
  if (!localStorage.getItem(STORAGE_KEYS.GYMBUDDY_MESSAGES)) setStorageItem(STORAGE_KEYS.GYMBUDDY_MESSAGES, []);
  if (!localStorage.getItem(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS)) setStorageItem(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS, []);
};

// Execute initialization
initMockDatabase();


// ──────────────────────────────────────────────────────────────────────────────
// Offline-fallback helper functions used by useGymBuddy.ts & GymBuddyMatches.tsx
// ──────────────────────────────────────────────────────────────────────────────

/** Detect Supabase / network offline errors so callers can fall back to local data. */
export function isOfflineError(err: unknown): boolean {
  if (!err) return false;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('load failed') ||
    lower.includes('project is paused') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504')
  );
}

// ─── Profile helpers ─────────────────────────────────────────────────────────

const demoIds = new Set(INITIAL_GYMBUDDY_PROFILES.map(p => p.id));

/** Get all locally cached GymBuddy profiles. */
export function getLocalProfiles(): GymBuddyProfile[] {
  // Refresh bundled demo profiles even for browsers with an older seed.
  const cached = getStorageItem<GymBuddyProfile[]>(STORAGE_KEYS.GYMBUDDY_PROFILES, []);
  return [...INITIAL_GYMBUDDY_PROFILES, ...cached.filter(p => !demoIds.has(p.id))];
}

/** Get a single GymBuddy profile by ID from local cache. */
export function getLocalProfile(userId: string): GymBuddyProfile | null {
  const profiles = getLocalProfiles();
  return profiles.find((p) => p.id === userId) ?? null;
}

/** Add / update a profile in the local cache. */
export function upsertLocalProfile(profile: GymBuddyProfile): void {
  const profiles = getLocalProfiles();
  const idx = profiles.findIndex((p) => p.id === profile.id);
  if (idx >= 0) {
    profiles[idx] = profile;
  } else {
    profiles.push(profile);
  }
  setStorageItem(STORAGE_KEYS.GYMBUDDY_PROFILES, profiles);
}

/** Get-or-create a minimal default profile for guest / offline use. */
export function ensureLocalProfile(userId: string, displayName: string): GymBuddyProfile {
  const existing = getLocalProfile(userId);
  if (existing) return existing;

  const defaultProfile: GymBuddyProfile = {
    id: userId,
    display_name: displayName,
    bio: '',
    fitness_goals: ['general_fitness'],
    workout_split: 'full_body',
    experience_level: 'beginner',
    preferred_timings: ['flexible'],
    gym_location: '',
    is_discoverable: true,
    profile_visibility: 'public',
    age_range_min: 18,
    age_range_max: 60,
    created_at: new Date().toISOString(),
  };
  upsertLocalProfile(defaultProfile);
  return defaultProfile;
}

/** Remove a cached GymBuddy profile and its local social data. */
export function deleteLocalGymBuddyProfile(userId: string): void {
  localStorage.removeItem("fitbox_gymbuddy_saved_" + userId);
  const profiles = getLocalProfiles().filter((profile) => profile.id !== userId);
  setStorageItem(STORAGE_KEYS.GYMBUDDY_PROFILES, profiles);

  const matches = getLocalMatches();
  const deletedMatchIds = new Set(
    matches.filter((match) => match.user1_id === userId || match.user2_id === userId).map((match) => match.id),
  );
  setStorageItem(
    STORAGE_KEYS.GYMBUDDY_MATCHES,
    matches.filter((match) => !deletedMatchIds.has(match.id)),
  );
  setStorageItem(
    STORAGE_KEYS.GYMBUDDY_SWIPES,
    getLocalSwipes().filter((swipe) => swipe.swiper_id !== userId && swipe.target_id !== userId),
  );
  setStorageItem(
    STORAGE_KEYS.GYMBUDDY_MESSAGES,
    getStorageItem<GymBuddyMessage[]>(STORAGE_KEYS.GYMBUDDY_MESSAGES, [])
      .filter((message) => !deletedMatchIds.has(message.match_id)),
  );
  setStorageItem(
    STORAGE_KEYS.GYMBUDDY_SESSION_LOGS,
    getStorageItem<GymBuddySessionLog[]>(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS, [])
      .filter((log) => !deletedMatchIds.has(log.match_id)),
  );
}

/** Bulk-cache an array of profiles (merge, do not replace). */
export function cacheLocalProfiles(profiles: GymBuddyProfile[]): void {
  const existing = getLocalProfiles();
  const map = new Map(existing.map((p) => [p.id, p]));
  for (const p of profiles) {
    map.set(p.id, p);
  }
  setStorageItem(STORAGE_KEYS.GYMBUDDY_PROFILES, [...map.values()]);
}

// ─── Swipe helpers ───────────────────────────────────────────────────────────

function getLocalSwipes(): GymBuddySwipe[] {
  return getStorageItem<GymBuddySwipe[]>(STORAGE_KEYS.GYMBUDDY_SWIPES, []);
}

/** Record a swipe locally and check for a mutual match. */
export function recordLocalSwipe(
  swiperId: string,
  targetId: string,
  direction: 'right' | 'left',
): { match: boolean; matchId?: string } {
  const swipes = getLocalSwipes();
  const demo = swiperId === 'guest' && demoIds.has(targetId);
  if (swiperId === 'guest' && !demo) throw new Error('This profile is unavailable in the demo.');

  // A concurrent tab may already have recorded the choice.
  const existingSwipe = swipes.find(s => s.swiper_id === swiperId && s.target_id === targetId);
  if (demo && existingSwipe && existingSwipe.direction !== direction) {
    throw new Error("You already chose an action for this profile. Refresh to see your partners.");
  }
  if (!existingSwipe) {
    swipes.push({
      id: `swipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      swiper_id: swiperId,
      target_id: targetId,
      direction,
      created_at: new Date().toISOString(),
    });
    setStorageItem(STORAGE_KEYS.GYMBUDDY_SWIPES, swipes);
  }

  if (direction !== 'right') return { match: false };

  // Check for mutual right-swipe
  const mutual = swipes.find(
    (s) => s.swiper_id === targetId && s.target_id === swiperId && s.direction === 'right',
  );
  if (!demo && !mutual) return { match: false };

  // Create the match
  const matches = getLocalMatches();
  let match = matches.find(
    (m) =>
      (m.user1_id === swiperId && m.user2_id === targetId) ||
      (m.user1_id === targetId && m.user2_id === swiperId),
  );
  if (!match) {
    const user1 = swiperId < targetId ? swiperId : targetId;
    const user2 = swiperId < targetId ? targetId : swiperId;
    match = {
      id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user1_id: user1,
      user2_id: user2,
      matched_at: new Date().toISOString(),
      shared_streak: 0,
    };
    matches.push(match);
    setStorageItem(STORAGE_KEYS.GYMBUDDY_MATCHES, matches);
  }
  return { match: true, matchId: match.id };
}

/** Allow replaying skipped demo cards without touching matches or account data. */
export function restoreDemoSkips() {
  setStorageItem(STORAGE_KEYS.GYMBUDDY_SWIPES, getLocalSwipes().filter(
    s => s.swiper_id !== 'guest' || s.direction !== 'left' || !demoIds.has(s.target_id),
  ));
}

// ─── Candidate helpers ───────────────────────────────────────────────────────

/** Return un-swiped profiles scored by compatibility (for guest / offline). */
export function getLocalCandidates(userId: string, userProfile: GymBuddyProfile): GymBuddyCandidate[] {
  const profiles = getLocalProfiles();
  const swipes = getLocalSwipes();
  const swipedIds = new Set(
    swipes.filter((s) => s.swiper_id === userId).map((s) => s.target_id),
  );

  const candidates = profiles.filter(
    (p) => p.id !== userId && p.id !== 'guest' && demoIds.has(p.id) === (userId === 'guest')
      && p.is_discoverable && p.profile_visibility === 'public' && !swipedIds.has(p.id),
  );

  return candidates
    .map((candidate) => {
      const { score, compatibilityLabel, breakdown } = calculateCompatibilityScore(
        userProfile,
        candidate,
      );
      return {
        ...candidate,
        compatibility_score: score,
        compatibility_label: compatibilityLabel,
        compatibility_breakdown: breakdown,
      } as GymBuddyCandidate;
    })
    .sort((a, b) => (b.compatibility_score || 0) - (a.compatibility_score || 0));
}

// ─── Match helpers ───────────────────────────────────────────────────────────

/** Get all locally cached matches. */
export function getLocalMatches(): GymBuddyMatch[] {
  return getStorageItem<GymBuddyMatch[]>(STORAGE_KEYS.GYMBUDDY_MATCHES, []);
}

/** Bulk-cache matches (merge, do not replace). */
export function cacheLocalMatches(matches: GymBuddyMatch[]): void {
  const existing = getLocalMatches();
  const map = new Map(existing.map((m) => [m.id, m]));
  for (const m of matches) {
    map.set(m.id, m);
  }
  setStorageItem(STORAGE_KEYS.GYMBUDDY_MATCHES, [...map.values()]);
}

/** Read locally saved session logs for a guest match. */
export function getLocalSessionLogs(matchId: string): GymBuddySessionLog[] {
  return getStorageItem<GymBuddySessionLog[]>(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS, [])
    .filter((log) => log.match_id === matchId);
}

/** Save a guest session locally, keeping one log per user, match, and date. */
export function recordLocalSessionLog(
  matchId: string,
  loggedBy: string,
  sessionDate: string,
  notes?: string,
): GymBuddySessionLog {
  const allLogs = getStorageItem<GymBuddySessionLog[]>(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS, []);
  const existing = allLogs.find(
    (log) => log.match_id === matchId && log.logged_by === loggedBy && log.session_date === sessionDate,
  );
  if (existing) return existing;

  const newLog: GymBuddySessionLog = {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    match_id: matchId,
    logged_by: loggedBy,
    session_date: sessionDate,
    notes,
    created_at: new Date().toISOString(),
  };
  allLogs.push(newLog);
  setStorageItem(STORAGE_KEYS.GYMBUDDY_SESSION_LOGS, allLogs);
  return newLog;
}

// ─── Message helpers ─────────────────────────────────────────────────────────

/** Get all messages for a given match. */
export function getLocalMessages(matchId: string): GymBuddyMessage[] {
  const allMessages = getStorageItem<GymBuddyMessage[]>(STORAGE_KEYS.GYMBUDDY_MESSAGES, []);
  return allMessages.filter((m) => m.match_id === matchId);
}

/** Save a new message locally and return it. */
export function recordLocalMessage(
  matchId: string,
  senderId: string,
  content: string
): GymBuddyMessage {
  const allMessages = getStorageItem<GymBuddyMessage[]>(STORAGE_KEYS.GYMBUDDY_MESSAGES, []);
  const newMsg: GymBuddyMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    match_id: matchId,
    sender_id: senderId,
    content,
    sent_at: new Date().toISOString(),
    is_read: false,
  };
  allMessages.push(newMsg);
  setStorageItem(STORAGE_KEYS.GYMBUDDY_MESSAGES, allMessages);
  return newMsg;
}
