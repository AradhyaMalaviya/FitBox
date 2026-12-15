import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Navigate } from "react-router-dom";
import { Bookmark, ChevronLeft, ChevronRight, LayoutList, Loader2, Search, X } from "lucide-react";
import { Header } from "@/components/Header";
import { useGymBuddy } from "@/hooks/useGymBuddy";
import type { GymBuddyCandidate, GymBuddyProfile } from "@/lib/gymBuddyTypes";
import { GymBuddyCard } from "@/components/gymbuddy/GymBuddyCard";
import { GymBuddyEmpty } from "@/components/gymbuddy/GymBuddyEmpty";
import { GymBuddyFilters } from "@/components/gymbuddy/GymBuddyFilters";
import { GymBuddyMatchOverlay } from "@/components/gymbuddy/GymBuddyMatchOverlay";
import { GymBuddyNav } from "@/components/gymbuddy/GymBuddyNav";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { emptyFilters, filterPartners, trainingLabel } from "@/lib/gymBuddyDiscovery";
import { getStorageItem, restoreDemoSkips, setStorageItem } from "@/lib/mockDatabase";
import { cn } from "@/lib/utils";

export default function GymBuddyDiscover() {
  const { profile, loading, error, refreshProfile, getCandidates, swipe } = useGymBuddy();
  if (!loading && !error && !profile) return <Navigate to="/gymbuddy/setup" replace />;

  return (
    <div className="min-h-[90dvh] overflow-x-clip bg-background">
      <Header />
      <GymBuddyNav />
      <main className="mx-auto max-w-[1160px] px-4 pb-6 sm:px-6">
        {loading ? <Loading /> : error || !profile ?
          <Retry onClick={refreshProfile} /> :
          <Discovery key={profile.id} profile={profile} getCandidates={getCandidates} swipe={swipe} />}
      </main>
    </div>
  );
}

function Loading() {
  return <div className="flex h-72 items-center justify-center gap-2" role="status">
    <Loader2 className="animate-spin text-blue-400" /> Loading partners…
  </div>;
}

function Retry({ onClick }: { onClick: () => void }) {
  return <div className="space-y-4 py-24 text-center">
    <p role="alert">We couldn’t load GymBuddy. Check your connection and try again.</p>
    <Button variant="outline" onClick={onClick}>Try again</Button>
  </div>;
}

type DiscoveryProps = Pick<ReturnType<typeof useGymBuddy>, "getCandidates" | "swipe"> & { profile: GymBuddyProfile };

function Discovery({ profile, getCandidates, swipe }: DiscoveryProps) {
  const guest = profile.id === "guest";
  const storageKey = "fitbox_gymbuddy_saved_" + profile.id;
  const [saved, setSaved] = useState<string[]>(() => {
    const ids = getStorageItem<unknown>(storageKey, []);
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  });
  const [savedOnly, setSavedOnly] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [selectedId, setSelectedId] = useState("");
  const [pending, setPending] = useState<"left" | "right" | null>(null);
  const [match, setMatch] = useState<{ partner: GymBuddyCandidate; id?: string }>();
  const { toast } = useToast();
  const navigate = useNavigate();
  const client = useQueryClient();
  const queryKey = ["gymbuddy", "discover", profile.id];
  const { data: candidates = [], isFetching, isError, refetch } = useQuery({
    queryKey, queryFn: getCandidates, gcTime: 0, retry: 1, refetchOnWindowFocus: false, networkMode: "always",
  });

  const shortlist = candidates.filter(p => saved.includes(p.id));
  const pool = savedOnly ? shortlist : candidates;
  const allResults = filterPartners(candidates, query, filters);
  const savedResults = allResults.filter(p => saved.includes(p.id));
  const results = savedOnly ? savedResults : allResults;
  const filtered = !!query.trim() || Object.values(filters).some(Boolean);
  const index = Math.max(0, results.findIndex(p => p.id === selectedId));
  const current = results[index];

  // Previewing a profile never records a decision.
  const browse = (delta: number) => {
    if (!pending && results.length) setSelectedId(results[(index + delta + results.length) % results.length].id);
  };

  useEffect(() => {
    if (!current || listOpen) return;
    const row = document.getElementById("partner-" + current.id);
    const list = row?.parentElement;
    if (!row || !list) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }, [current, listOpen]);

  useEffect(() => {
    if (match || pending || listOpen || !results.length) return;
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector('[role="dialog"]') || (event.target instanceof HTMLElement &&
        event.target.closest('input,textarea,select,[contenteditable]'))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const offset = event.key === "ArrowLeft" ? -1 : 1;
      setSelectedId(results[(index + offset + results.length) % results.length].id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, results, match, pending, listOpen]);

  const save = (ids: string[]) => {
    setSaved(ids);
    setStorageItem(storageKey, ids);
  };

  const choose = async (direction: "left" | "right") => {
    if (pending || !current) return;
    setPending(direction);
    try {
      const outcome = await swipe(current.id, direction);
      client.setQueryData<GymBuddyCandidate[]>(queryKey, previous => previous?.filter(p => p.id !== current.id));
      setSelectedId(results[index + 1]?.id ?? results[0]?.id ?? "");
      if (saved.includes(current.id)) save(saved.filter(id => id !== current.id));
      if (outcome.match) setMatch({ partner: current, id: outcome.matchId });
      else toast({ title: direction === "right" ? "Request sent to " + current.display_name : "Skipped " + current.display_name,
        description: direction === "right" ? "You can chat when they connect back." : undefined, duration: 2300 });
    } catch (err) {
      toast({ title: "Couldn’t confirm your choice", description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setPending(null);
    }
  };

  if (isFetching && !candidates.length) return <Loading />;
  if (isError) return <Retry onClick={() => refetch()} />;

  const reset = () => {
    setSearchOpen(false);
    if (!filtered) setSavedOnly(false);
    setFilters(emptyFilters);
    setQuery("");
  };
  const empty = <GymBuddyEmpty guest={guest} filtered={filtered} savedOnly={savedOnly} reset={reset}
    refresh={() => { if (guest) restoreDemoSkips(); refetch(); }} />;

  return (<>
    {!guest && (!profile.is_discoverable || profile.profile_visibility === "private") && (
      <p className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">
        Your profile is hidden from new partners. <button className="underline" onClick={() => navigate("/gymbuddy/settings")}>Update visibility</button>
      </p>
    )}
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_350px] lg:gap-6">
      <section aria-label="Partner profile" className={cn("min-w-0", listOpen && "hidden lg:block")}>
        {current ? <>
          <GymBuddyCard key={current.id} candidate={current} profile={profile} onSwipe={choose} pending={pending}
            saved={saved.includes(current.id)} onSave={() => {
              if (saved.includes(current.id)) save(saved.filter(id => id !== current.id));
              else save([...saved, current.id]);
            }} />
          <div className="mt-4 flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <Button aria-label="Previous profile" aria-keyshortcuts="ArrowLeft" title="Previous profile (←)" variant="outline" size="icon" disabled={!!pending || results.length < 2}
                onClick={() => browse(-1)} className="rounded-full border-border hover:bg-muted hover:text-white"><ChevronLeft /></Button>
              <span className="whitespace-nowrap text-center text-sm font-medium tabular-nums">{index + 1} <span className="text-muted-foreground">/ {results.length}</span></span>
              <Button aria-label="Next profile" aria-keyshortcuts="ArrowRight" title="Next profile (→)" variant="outline" size="icon" disabled={!!pending || results.length < 2}
                onClick={() => browse(1)} className="rounded-full border-border hover:bg-muted hover:text-white"><ChevronRight /></Button>
            </div>
            <p className="text-right text-xs sm:text-[13px] text-muted-foreground">
              <span className="hidden sm:inline">Swipe left to skip or right to connect. </span>
              {guest ? "Demo partners are fictional." : "Chat after a mutual match."}
            </p>
          </div>
        </> : empty}
      </section>
      <aside aria-label="Browse partners" className="relative order-first min-w-0 lg:order-last">
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:items-stretch lg:flex-col lg:gap-3 lg:absolute lg:inset-0 lg:rounded-[22px] lg:border lg:bg-card lg:p-4">
          <div className={cn("flex items-center gap-1 lg:gap-2", (searchOpen || query) && "w-full")}>
            <Button variant="ghost" size="icon" aria-label="Open search" aria-expanded={searchOpen}
              className={cn("hover:bg-muted hover:text-white lg:hidden", (searchOpen || query) && "hidden")}
              onClick={() => { setSearchOpen(true); requestAnimationFrame(() => document.getElementById("partner-search")?.focus()); }}>
              <Search />
            </Button>
            <div className={cn("relative min-w-0 flex-1", !searchOpen && !query && "hidden lg:block")}>
              <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
              <Input id="partner-search" aria-label="Search partners by name, gym or area" className="rounded-xl border-border bg-background/70 px-9 text-sm"
                placeholder="Search name, gym or area" value={query} onChange={event => setQuery(event.target.value)} />
              {(query || searchOpen) && <button aria-label="Clear search" className="absolute inset-y-0 right-0 px-3" onClick={() => { setQuery(""); setSearchOpen(false); }}><X size={16} /></button>}
            </div>
            <GymBuddyFilters filters={filters} candidates={pool} query={query} onChange={setFilters} />
            <Button variant="outline" aria-label={listOpen ? "Show profile" : "Show partner list"} aria-expanded={listOpen}
              className="rounded-xl border-border px-3 lg:hidden" onClick={() => setListOpen(!listOpen)}>
              {listOpen ? <X /> : <LayoutList />}
            </Button>
          </div>
          <div className={cn("flex flex-1 items-center gap-3 text-[13px] font-semibold lg:order-none lg:flex-none lg:gap-4 lg:border-b lg:px-1 lg:text-sm", !query && !searchOpen && "-order-1")}>
            {[false, true].map(only => (
              <button key={String(only)} aria-pressed={savedOnly === only} onClick={() => setSavedOnly(only)}
                className={cn("flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2 lg:pb-2.5 lg:pt-1", savedOnly === only ? "border-blue-400 text-blue-400" : "border-transparent text-muted-foreground hover:text-white")}>
                {only && <Bookmark className="hidden min-[420px]:block" size={14} />}{only ? "Saved" : "All partners"}
                <span className={cn("rounded-md bg-white/[0.07] px-1.5 text-xs leading-5", !only && "hidden min-[370px]:inline")}>{only ? savedResults.length : allResults.length}</span>
              </button>
            ))}
            {filtered && <button className="ml-auto hidden pb-2 text-xs lg:block font-normal text-blue-400 hover:underline" onClick={reset}>Clear</button>}
          </div>
          <div className={cn("relative w-full min-h-0 space-y-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:#374151_transparent]",
            !listOpen && "hidden lg:block")}>
            {results.map(person => (
              <button id={"partner-" + person.id} key={person.id} aria-current={person.id === current?.id} disabled={!!pending}
                onClick={() => { setSelectedId(person.id); setListOpen(false); }}
                className={cn("flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-blue-400",
                  person.id === current?.id ? "border-blue-500/50 bg-blue-500/10" : "border-transparent hover:bg-muted/80")}>
                <Avatar className="size-12">
                  <AvatarImage src={person.avatar_url} className="object-cover object-top" />
                  <AvatarFallback>{person.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{person.display_name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{trainingLabel(person.workout_split)}</span>
                </span>
                {saved.includes(person.id) && <Bookmark size={14} className="fill-blue-400 text-blue-400" />}
                <span className="text-sm font-semibold tabular-nums text-emerald-300">{person.compatibility_score}%</span>
              </button>
            ))}
            {!current && <div className="hidden pt-12 text-center text-sm text-muted-foreground lg:block">No partners to show</div>}
          </div>
          {listOpen && !current && <div className="w-full lg:hidden">{empty}</div>}
        </div>
      </aside>
      {match && <GymBuddyMatchOverlay currentUser={profile} partner={match.partner}
        onClose={() => setMatch(undefined)}
        onMessage={() => navigate(match.id ? "/gymbuddy/chat/" + match.id : "/gymbuddy/matches")} />}
    </div>
  </>);
}
