import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { startOfWeek, format, parseISO, subWeeks } from 'date-fns';
import {
  cacheLocalMatches,
  getLocalMatches,
  getLocalSessionLogs,
  recordLocalSessionLog,
} from '@/lib/mockDatabase';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function calculateStreakFromLogs(sessionDates: string[], today = new Date()): { currentStreak: number; loggedThisWeek: boolean } {
  if (!sessionDates.length) {
    return { currentStreak: 0, loggedThisWeek: false };
  }

  const weeks = new Set(sessionDates.map(dateStr => 
    format(startOfWeek(parseISO(dateStr), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  ));
  
  const thisWeekStr = format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const lastWeekStr = format(startOfWeek(subWeeks(today, 1), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  
  const loggedThisWeek = weeks.has(thisWeekStr);
  
  if (!loggedThisWeek && !weeks.has(lastWeekStr)) {
    return { currentStreak: 0, loggedThisWeek: false };
  }

  let currentStreak = 0;
  let checkDate = loggedThisWeek ? today : subWeeks(today, 1);
  
  while (true) {
    const weekStr = format(startOfWeek(checkDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    if (weeks.has(weekStr)) {
      currentStreak++;
      checkDate = subWeeks(checkDate, 1);
    } else {
      break;
    }
  }

  return { currentStreak, loggedThisWeek };
}

export function useGymBuddyStreak(matchId: string) {
  const { user, authUserId } = useAuth();
  const activeAuthUserId = authUserId || user?.authUserId || user?.id;

  const client = useQueryClient();
  const queryKey = ['gymbuddy-streak', activeAuthUserId, matchId];
  const query = useQuery({
    queryKey,
    enabled: Boolean(matchId && activeAuthUserId),
    queryFn: async () => {
      if (user?.isGuest) {
        return calculateStreakFromLogs(getLocalSessionLogs(matchId).map(log => log.session_date));
      }
      const { data, error } = await supabase.rpc('gymbuddy_streak', { p_match_id: matchId }).single();
      if (error) throw error;
      return { currentStreak: data.current_streak, loggedThisWeek: data.logged_this_week };
    },
  });

  const logSession = async (sessionDate: Date, notes: string) => {
    if (!activeAuthUserId || !matchId || (!user?.isGuest && !UUID_PATTERN.test(matchId))) {
      throw new Error('This GymBuddy match is invalid or unavailable.');
    }
    
    const dateStr = format(sessionDate, 'yyyy-MM-dd');

    if (user?.isGuest) {
      recordLocalSessionLog(matchId, activeAuthUserId, dateStr, notes || undefined);
      const { currentStreak } = calculateStreakFromLogs(
        getLocalSessionLogs(matchId).map((log) => log.session_date),
      );
      cacheLocalMatches(getLocalMatches().map((match) =>
        match.id === matchId
          ? { ...match, shared_streak: currentStreak, last_session_logged: new Date().toISOString() }
          : match,
      ));
      await client.invalidateQueries({ queryKey });
      return;
    }
    
    const { data, error } = await supabase.rpc('log_gymbuddy_session', {
      p_match_id: matchId, p_session_date: dateStr, p_notes: notes || null,
    }).single();
    if (error) throw error;
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, {
      currentStreak: data.current_streak, loggedThisWeek: data.logged_this_week,
    });
    void client.invalidateQueries({ queryKey });
  };

  return {
    streak: query.data?.currentStreak ?? 0, hasLoggedThisWeek: query.data?.loggedThisWeek ?? false,
    loading: query.isLoading, failed: query.isError, logSession, refreshStreak: query.refetch,
  };
}
