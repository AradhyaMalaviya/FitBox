import { useLayoutEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { MuscleGroupFilter } from "@/components/MuscleGroupFilter";
import { ExerciseCard } from "@/components/ExerciseCard";
import { exercises } from "@/data/exercises";
import { getExerciseGroupFromDiagramId } from "@/lib/muscleMapping";
import { searchExercisesGuided } from "@/lib/services/semanticSearchService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Compass,
} from "lucide-react";

const EQUIPMENT_OPTIONS = ["All", ...Array.from(new Set(exercises.map(e=>e.equipment))).sort()];

const DIFFICULTY_OPTIONS = ["All", "Beginner", "Intermediate", "Advanced"];

type SortOption = "relevance" | "name-asc" | "name-desc" | "diff-asc" | "diff-desc";

const Exercises = () => {
  const navigate = useNavigate();
  const { muscleId } = useParams<{ muscleId?: string }>();
  const [urlParams, setSearchParams] = useSearchParams();
  // Keep controlled inputs synchronous while the router commits its transition.
  const routeFilters = useMemo(() => {
    const params = new URLSearchParams(urlParams);
    if (muscleId && !params.has("muscle")) params.set("muscle", muscleId);
    return params;
  }, [muscleId, urlParams]);
  const [searchParams, setDraft] = useState(routeFilters);
  useLayoutEffect(() => {
    if (urlParams.toString() === new URLSearchParams(window.location.search).toString()) {
      setDraft(routeFilters);
    }
  }, [routeFilters, urlParams]);

  // Keep the URL authoritative, including when the same route receives a new filter.
  const option = (values: string[], value?: string | null) =>
    values.find(item => item.toLowerCase() === value?.trim().toLowerCase());
  const muscle = (value?: string | null) => option(exercises.map(e => e.muscleGroup), value)
    ?? getExerciseGroupFromDiagramId(value ?? "");
  const selectedMuscleGroup = muscle(searchParams.get("muscle")) || "All";
  const selectedEquipment = option(EQUIPMENT_OPTIONS, searchParams.get("equipment")) || "All";
  const selectedDifficulty = option(DIFFICULTY_OPTIONS, searchParams.get("difficulty")) || "All";
  const searchTerm = searchParams.get("q") ?? "";
  const isSemanticMode = searchParams.get("guided") === "1";
  const ranked = isSemanticMode && !!searchTerm.trim();
  const sortBy = (option(["name-asc", "name-desc", "diff-asc", "diff-desc"], searchParams.get("sort"))
    ?? (ranked ? "relevance" : "name-asc")) as SortOption;
  function change(key: string, value: string) {
    const params = new URLSearchParams(searchParams);
    if (!value || (key !== "q" && value === "All") || (key === "sort" && value === "relevance")) params.delete(key);
    else params.set(key, value);
    setDraft(params);
    if (key === "muscle") navigate({pathname:"/exercises", search:params.toString()}, {replace:true});
    else {
      const query = new URLSearchParams(params);
      if (muscleId && query.get("muscle") === muscleId) query.delete("muscle");
      setSearchParams(query, {replace:true});
    }
  }
  const setSelectedMuscleGroup = (v:string) => change("muscle",v);
  const setSelectedEquipment = (v:string) => change("equipment",v);
  const setSelectedDifficulty = (v:string) => change("difficulty",v);
  const setSearchTerm = (v:string) => change("q",v);
  const setSortBy = (v:string) => change("sort",v);
  const setIsSemanticMode = (v:boolean) => change("guided",v?"1":"");
  const paused = searchParams.get("paused") === "1";

  // Search the catalog with explicit exercise synonyms and movement constraints.
  const semanticResults = useMemo(() => {
    if (!isSemanticMode || !searchTerm.trim()) return null;
    return searchExercisesGuided(searchTerm, {
      filterMuscle: selectedMuscleGroup,
      filterEquipment: selectedEquipment,
      filterDifficulty: selectedDifficulty,
      limit: exercises.length,
    });
  }, [isSemanticMode, searchTerm, selectedMuscleGroup, selectedEquipment, selectedDifficulty]);

  // Label the top results without presenting ranking scores as confidence percentages.
  const semanticScoresMap = useMemo(() => {
    if (!semanticResults) return new Map<string, { isTopMatch: boolean; rationale?: string }>();
    const map = new Map<string, { isTopMatch: boolean; rationale?: string }>();
    semanticResults.forEach((result, index) => {
      map.set(result.exercise.id, {
        isTopMatch: index === 0,
        rationale: result.rationale,
      });
    });
    return map;
  }, [semanticResults]);

  const resetFilters = () => {
    setDraft(new URLSearchParams(paused ? "paused=1" : ""));
    navigate(paused ? "/exercises?paused=1" : "/exercises", {replace:true});
  };

  const hasActiveFilters =
    selectedMuscleGroup !== "All" ||
    selectedEquipment !== "All" ||
    selectedDifficulty !== "All" ||
    searchTerm.trim().length > 0 ||
    isSemanticMode ||
    sortBy !== "name-asc";

  const filteredExercises = useMemo(() => {
    // Keep an unmatched guided query empty instead of silently changing search modes.
    const filtered = semanticResults ? semanticResults.map(result => result.exercise) : exercises.filter((exercise) => {
      // Muscle Group Filter
      const matchesGroup =
        selectedMuscleGroup === "All" ||
        exercise.muscleGroup.toLowerCase() === selectedMuscleGroup.toLowerCase();

      // Equipment Filter
      const matchesEquipment =
        selectedEquipment === "All" ||
        exercise.equipment === selectedEquipment;

      // Difficulty Filter
      const matchesDifficulty =
        selectedDifficulty === "All" || exercise.difficulty === selectedDifficulty;

      // Search Filter
      const q = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !q ||
        exercise.name.toLowerCase().includes(q) ||
        exercise.name.toLowerCase().replace(/[\s-]/g,"").includes(q.replace(/[\s-]/g,"") || q) ||
        exercise.muscleGroup.toLowerCase().includes(q) ||
        exercise.equipment.toLowerCase().includes(q) ||
        (exercise.description && exercise.description.toLowerCase().includes(q));

      return matchesGroup && matchesEquipment && matchesDifficulty && matchesSearch;
    });

    const difficultyWeight: Record<string, number> = {
      Beginner: 1,
      Intermediate: 2,
      Advanced: 3,
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === "name-asc") return a.name.localeCompare(b.name);
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "diff-asc") return (difficultyWeight[a.difficulty] || 0) - (difficultyWeight[b.difficulty] || 0);
      if (sortBy === "diff-desc") return (difficultyWeight[b.difficulty] || 0) - (difficultyWeight[a.difficulty] || 0);
      return 0;
    });
  }, [selectedMuscleGroup, selectedEquipment, selectedDifficulty, searchTerm, sortBy, semanticResults]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <header className="border-b border-white/10 bg-gradient-to-br from-blue-500/10 via-card to-background px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto">
          <nav className="flex gap-x-5 gap-y-2 flex-wrap text-sm text-slate-300 mb-5">
            <Link to="/dashboard" className="inline-flex items-center gap-1 hover:text-blue-300"><ArrowLeft size={16}/>Dashboard</Link>
            <Link to="/dashboard" className="inline-flex gap-1 items-center sm:ml-auto hover:text-blue-300"><Compass size={16}/>Muscle map</Link>
            <Link to="/generator" className="hover:text-blue-300">Workout generator</Link>
            <Link to="/stretches" className="hover:text-blue-300">Stretches</Link>
          </nav>
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Exercise Directory</h1>
            <button type="button" aria-pressed={paused} className="text-sm font-medium text-blue-300 hover:underline"
              onClick={()=>change("paused", paused ? "" : "1")}>{paused ? "Resume previews" : "Pause previews"}</button>
          </div>
          <p className="text-sm text-muted-foreground mt-2">Watch a rep or step through the positions. Open an exercise for setup and form tips.</p>
          {/* Search Bar */}
          <div className="mt-4 max-w-3xl space-y-2.5">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                aria-label="Search exercises" type="search"
                placeholder={
                  isSemanticMode
                    ? "Describe a goal"
                    : "Search exercises"
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full px-4 py-3 pl-12 rounded-xl bg-background border transition-all text-foreground placeholder:text-muted-foreground text-sm outline-none ${
                  isSemanticMode
                    ? "border-purple-500/60 focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 pr-28 sm:pr-36"
                    : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20 pr-28 sm:pr-36"
                }`}
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="hidden sm:inline px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={isSemanticMode ? "default" : "outline"}
                  onClick={() => setIsSemanticMode(!isSemanticMode)}
                  className={`text-xs h-8 px-2.5 gap-1.5 rounded-lg transition-all ${
                    isSemanticMode
                      ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-sm border-0"
                      : "text-muted-foreground hover:text-foreground hover:border-purple-500/40"
                  }`}
                  aria-pressed={isSemanticMode} title="Toggle guided exercise search"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isSemanticMode ? "text-amber-300 motion-safe:animate-pulse" : "text-primary"}`} />
                  <span className="font-semibold">{isSemanticMode ? "Guided ON" : "Guided"}</span>
                </Button>
              </div>
            </div>

            {/* Semantic Mode Helper & Quick Queries */}
            {isSemanticMode && (
              <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/30 text-xs space-y-2 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-purple-300">
                    <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                    Guided catalog search using exercise terms and supported movement constraints
                  </span>
                  <Badge variant="outline" className="text-[10px] border-purple-500/40 text-purple-300">
                    Search ranking
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-muted-foreground text-[11px]">Try queries:</span>
                  {[
                    "chest exercise that doesn't hurt front delts",
                    "knee friendly quad builder",
                    "lat stretch focused pull",
                    "explosive glute hypertrophy",
                    "calisthenics core stability",
                  ].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => setSearchTerm(example)}
                      className="px-2 py-0.5 rounded-md bg-purple-900/30 hover:bg-purple-900/50 text-purple-200 border border-purple-700/40 text-[11px] transition-colors"
                    >
                      "{example}"
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Directory & Filtering Section */}
      <section className="pt-5 pb-28 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto space-y-4">
          <MuscleGroupFilter selectedGroup={selectedMuscleGroup} onGroupSelect={setSelectedMuscleGroup}/>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {[
              {label:"Equipment",value:selectedEquipment,change:setSelectedEquipment,options:EQUIPMENT_OPTIONS},
              {label:"Difficulty",value:selectedDifficulty,change:setSelectedDifficulty,options:DIFFICULTY_OPTIONS}
            ].map(f=><select key={f.label} aria-label={f.label} value={f.value} onChange={e=>f.change(e.target.value)}
              className="bg-card rounded-lg border border-white/15 p-2 min-w-0 max-w-full">
              {f.options.map(opt=><option value={opt} key={opt}>{opt==="All"?f.label:opt}</option>)}
            </select>)}
            <select value={sortBy} aria-label="Sort exercises" onChange={e=>setSortBy(e.target.value as SortOption)}
              className="rounded-lg bg-card border border-white/15 p-2">
              {ranked && <option value="relevance">Best match</option>}
              <option value="name-asc">Name (A–Z)</option>
              <option value="name-desc">Name (Z–A)</option>
              <option value="diff-asc">Difficulty (Easy first)</option>
              <option value="diff-desc">Difficulty (Hard first)</option>
            </select>
            {hasActiveFilters && <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-blue-300"><RotateCcw size={14}/>Reset</button>}
            <span role="status" className="ml-auto text-muted-foreground">{filteredExercises.length} of {exercises.length} exercises</span>
          </div>
          {/* Exercise Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pt-2">
            {filteredExercises.map((exercise) => (
              <div key={exercise.id}>
                <ExerciseCard
                  exercise={exercise} paused={paused}
                  semanticMatch={isSemanticMode ? semanticScoresMap.get(exercise.id) : undefined}
                />
              </div>
            ))}
          </div>

          {/* Empty State */}
          {filteredExercises.length === 0 && (
            <div className="text-center py-16 bg-card/40 rounded-2xl border border-border/40">
              <div className="text-6xl mb-3">🏋️‍♀️</div>
              <h3 className="text-xl font-bold text-foreground mb-1">No matching exercises found</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
                No exercises match your current combination of muscle group, equipment, and difficulty filters.
              </p>
              <Button onClick={resetFilters} variant="outline" className="gap-2">
                <RotateCcw className="w-4 h-4" />
                Clear All Filters
              </Button>
            </div>
          )}
          <a href="/demos/credits.txt" target="_blank" rel="noreferrer" className="inline-block text-xs text-muted-foreground underline">Media credits and licenses</a>
        </div>
      </section>
    </div>
  );
};

export default Exercises;
