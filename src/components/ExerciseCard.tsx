import { Link } from "react-router-dom";
import { ArrowUpRight, Sparkles, Dumbbell } from "lucide-react";
import { ExerciseVideoPlayer } from "@/components/exercise/ExerciseVideoPlayer";
import type { Exercise } from "@/data/exercises";

export interface ExerciseCardProps {
  exercise: Exercise;
  paused?: boolean;
  semanticMatch?: { isTopMatch: boolean; rationale?: string };
}

export function ExerciseCard({ exercise, semanticMatch, paused }: ExerciseCardProps) {
  const { id, name, difficulty, equipment, muscleGroup, duration } = exercise;
  const color = { Beginner:"text-emerald-300", Intermediate:"text-amber-300", Advanced:"text-rose-300" }[difficulty];
  return <article className="group relative flex h-full flex-col rounded-2xl border border-white/10 hover:border-blue-400/60 focus-within:border-blue-400 bg-card motion-safe:transition-colors">
    <div className="overflow-hidden rounded-t-2xl">
      <ExerciseVideoPlayer exercise={exercise} compact paused={paused}/>
    </div>
    <div className="p-4 flex flex-1 flex-col gap-2">
      <div className="flex justify-between items-center text-xs font-medium">
        <span className="text-blue-300">{muscleGroup}</span>
        <span className={color}>{difficulty}</span>
      </div>
      <h3 className="text-lg leading-snug font-semibold tracking-tight">
        <Link className="flex items-start justify-between gap-2 group-hover:text-blue-200 after:absolute after:inset-0 after:rounded-2xl" to={"/exercise/"+id}>
          {name}<ArrowUpRight size={19} className="shrink-0 mt-0.5 text-blue-400"/>
        </Link>
      </h3>
      {semanticMatch && <p className="text-xs text-purple-200"><Sparkles className="inline mr-1" size={13}/>
        {semanticMatch.isTopMatch ? "Best fit" : "Related"} · {semanticMatch.rationale}</p>}
      {exercise.description && <p className="line-clamp-2 text-[13px] leading-5 text-muted-foreground">{exercise.description}</p>}
      <div className="mt-auto pt-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/10 pt-3 text-xs">
          <Dumbbell className="text-blue-300" size={14}/>{equipment}
          <span className="ml-auto text-slate-300">{duration.replace(" x "," × ")}</span>
        </div>
      </div>
    </div>
  </article>;
}
