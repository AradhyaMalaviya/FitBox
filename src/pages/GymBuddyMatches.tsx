import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { GymBuddyMatch, GymBuddyProfile } from "@/lib/gymBuddyTypes";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GymBuddyNav } from "@/components/gymbuddy/GymBuddyNav";
import { Input } from "@/components/ui/input";
import { trainingLabel } from "@/lib/gymBuddyDiscovery";
import { Loader2, MessageCircle, MapPin, Flame, Dumbbell, Search, UsersRound } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { GymBuddySessionModal } from "@/components/gymbuddy/GymBuddySessionModal";
import {
  cacheLocalMatches,
  cacheLocalProfiles,
  getLocalMatches,
  getLocalMessages,
  getLocalProfiles,
  isOfflineError,
} from "@/lib/mockDatabase";

type MatchWithPartner = GymBuddyMatch & {
  partner: GymBuddyProfile;
  unreadCount: number;
};

export default function GymBuddyMatches() {
  const { user, authUserId } = useAuth();
  const activeAuthUserId = authUserId || user?.authUserId || user?.id;

  const [matches, setMatches] = useState<MatchWithPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionModal, setSessionModal] = useState({ isOpen: false, matchId: "", partnerName: "" });
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const { toast } = useToast();

  const getSavedMatches = useCallback((): MatchWithPartner[] => {
    if (!activeAuthUserId) return [];
    const profiles = new Map(getLocalProfiles().map((profile) => [profile.id, profile]));
    return getLocalMatches().reverse()
      .filter((match) => match.user1_id === activeAuthUserId || match.user2_id === activeAuthUserId)
      .flatMap((match) => {
        const partnerId = match.user1_id === activeAuthUserId ? match.user2_id : match.user1_id;
        const partner = profiles.get(partnerId);
        if (!partner) return [];
        const unreadCount = getLocalMessages(match.id).filter((message) => message.sender_id !== activeAuthUserId && !message.is_read).length;
        return [{ ...match, partner, unreadCount }];
      });
  }, [activeAuthUserId]);

  const loadMatches = useCallback(async () => {
    setFailed(false);
    if (!activeAuthUserId) {
      setLoading(false);
      return;
    }

    if (user?.isGuest) {
      setMatches(getSavedMatches());
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // 1. Fetch matches
      const { data: matchData, error: matchError } = await supabase
        .from('gymbuddy_matches')
        .select('*')
        .or(`user1_id.eq.${activeAuthUserId},user2_id.eq.${activeAuthUserId}`)
        .order('matched_at', { ascending: false });

      if (matchError) throw matchError;

      if (!matchData || matchData.length === 0) {
        setMatches([]);
        return;
      }

      // 2. Extract partner IDs
      const validMatches: GymBuddyMatch[] = matchData.flatMap(match => {
        if (typeof match.user1_id !== 'string' || typeof match.user2_id !== 'string') return [];
        return [{
          ...match,
          user1_id: match.user1_id,
          user2_id: match.user2_id,
          shared_streak: match.shared_streak ?? 0,
          matched_at: match.matched_at ?? undefined,
          last_session_logged: match.last_session_logged ?? undefined,
        }];
      });
      const partnerIds = validMatches.map(m => m.user1_id === activeAuthUserId ? m.user2_id : m.user1_id);

      // 3. Fetch partner profiles
      const { data: profileData, error: profileError } = await supabase
        .from('gymbuddy_profiles')
        .select('*')
        .in('id', partnerIds);

      if (profileError) throw profileError;

      // 4. Fetch unread messages count
      const { data: messageData, error: messageError } = await supabase
        .from('gymbuddy_messages')
        .select('match_id')
        .neq('sender_id', activeAuthUserId)
        .eq('is_read', false);

      if (messageError) throw messageError;

      // 5. Combine data
      const combined = validMatches.map(match => {
        const partnerId = match.user1_id === activeAuthUserId ? match.user2_id : match.user1_id;
        const partner = profileData?.find(p => p.id === partnerId);
        const unreadCount = messageData?.filter(m => m.match_id === match.id).length || 0;
        
        return {
          ...match,
          partner,
          unreadCount
        } as MatchWithPartner;
      }).filter(m => m.partner);

      cacheLocalMatches(validMatches);
      cacheLocalProfiles((profileData || []) as GymBuddyProfile[]);
      setMatches(combined);
    } catch (error: unknown) {
      if (isOfflineError(error)) {
        setMatches(getSavedMatches());
        return;
      }
      setFailed(true);
      toast({
        title: "Error loading matches",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  }, [activeAuthUserId, getSavedMatches, toast, user?.isGuest]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const filtered = matches.filter(({ partner }) =>
    [partner.display_name, partner.gym_location].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="min-h-[90dvh] bg-background">
      <Header />
      <GymBuddyNav />
      <main className="mx-auto max-w-[1160px] px-4 pb-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Your matches</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {user?.isGuest ? "Demo matches, messages and workouts stay on this device." : "Plan a workout in chat or log a session you’ve completed."}
            </p>
          </div>
          {matches.length > 0 && (
            <div className="relative w-full sm:w-72">
              <Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
              <Input type="search" aria-label="Search matches" placeholder="Search by partner or gym"
                className="rounded-xl border-border bg-card pl-9" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
          )}
        </div>
        {loading ? <Loader2 className="mx-auto mt-20 animate-spin text-blue-400" aria-label="Loading matches" /> :
          failed ? <Button variant="outline" onClick={loadMatches}>Retry loading matches</Button> :
          !filtered.length ? (
            <div className="rounded-2xl border bg-card px-5 py-16 text-center">
              <UsersRound size={38} className="mx-auto mb-4 text-blue-400" />
              <h3 className="mb-2 text-xl font-bold">{matches.length ? "No partners found" : "No matches yet"}</h3>
              {!matches.length ? <>
                <p className="mb-5 text-sm text-muted-foreground">
                  {user?.isGuest ? "Choose Connect on a demo profile to try a conversation." : "When you both choose Connect, you’ll see your partner here."}
                </p>
                <Button asChild className="rounded-xl bg-blue-600 text-white hover:bg-blue-500"><Link to="/gymbuddy/discover">Discover partners</Link></Button>
              </> : <Button variant="outline" onClick={() => setQuery("")}>Clear search</Button>}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map(({ id, partner, unreadCount, shared_streak }) => (
                <Card key={id} className="min-w-0 rounded-2xl">
                  <CardContent className="space-y-4 p-5">
                    <Link to={"/gymbuddy/chat/" + id} className="group flex items-center gap-3">
                      <Avatar className="size-14">
                        <AvatarImage src={partner.avatar_url} className="object-cover object-top" />
                        <AvatarFallback>{partner.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-semibold group-hover:text-blue-400">{partner.display_name}</h3>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin size={14} className="shrink-0" /><span className="truncate">{partner.gym_location}</span>
                        </p>
                      </div>
                    </Link>
                    <p className="flex items-center justify-between gap-2 text-sm text-slate-300">
                      <span className="truncate">{trainingLabel(partner.workout_split)}</span>
                      {shared_streak > 0 && <span className="flex shrink-0 items-center gap-1 text-orange-300">
                        <Flame size={16} /> {shared_streak}-week streak
                      </span>}
                    </p>
                    <div className="flex gap-2 border-t pt-4">
                      <Button asChild className="flex-1 rounded-xl bg-blue-600 text-white hover:bg-blue-500">
                        <Link to={"/gymbuddy/chat/" + id}><MessageCircle />Chat {unreadCount > 0 && "(" + unreadCount + ")"}</Link>
                      </Button>
                      <Button variant="outline" className="flex-1 rounded-xl border-border px-2 hover:bg-muted hover:text-white"
                        onClick={() => setSessionModal({ isOpen: true, matchId: id, partnerName: partner.display_name })}>
                        <Dumbbell /> Log session
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
      </main>
      {sessionModal.isOpen && <GymBuddySessionModal {...sessionModal} onClose={() => {
        setSessionModal(prev => ({ ...prev, isOpen: false }));
        loadMatches();
      }} />}
    </div>
  );
}
