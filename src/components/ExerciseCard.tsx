import { filmedDemos } from "@/data/filmedDemos";
import { Link } from "react-router-dom";
import { ArrowUpRight, Sparkles, Dumbbell, Expand } from "lucide-react";
import { ExerciseVideoPlayer } from "@/components/exercise/ExerciseVideoPlayer";
import { extraDemonstration } from "@/data/demonstrations";
import type { Exercise } from "@/data/exercises";

export interface ExerciseCardProps {
  exercise: Exercise;
  paused?: boolean;
  onPreview?: () => void;
  semanticMatch?: { isTopMatch: boolean; rationale?: string };
}

export function ExerciseCard({ exercise, semanticMatch, paused, onPreview }: ExerciseCardProps) {
  const { id, name, difficulty, equipment, muscleGroup, duration } = exercise;
  const color = { Beginner:"text-emerald-300", Intermediate:"text-amber-300", Advanced:"text-rose-300" }[difficulty];
  return <article className="group relative flex h-full flex-col rounded-2xl border border-white/10 hover:border-blue-400/60 focus-within:border-blue-400 bg-card motion-safe:transition-colors">
    <div className="relative overflow-hidden rounded-t-2xl">
      {onPreview && filmedDemos[id] ? (
        <button type="button" data-demo={name} onClick={onPreview} aria-label={"Watch " + name}
          className="relative z-10 block w-full aspect-video bg-black">
          <img loading="lazy" alt="" className="h-full w-full object-contain"
            src={`https://i.ytimg.com/vi/${filmedDemos[id]}/mqdefault.jpg`}
            onError={event => {
              if (exercise.poster && event.currentTarget.getAttribute("src") !== exercise.poster) {
                event.currentTarget.src = exercise.poster;
              }
            }} />
          <span className="absolute bottom-2 left-2 flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/90 px-3 h-9 text-xs text-white">
            <Expand size={14}/> Watch · YouTube
          </span>
        </button>
      ) : <ExerciseVideoPlayer exercise={exercise} compact paused={paused}/>}
      {onPreview && !filmedDemos[id] && <button type="button" aria-label={"Preview " + name} onClick={onPreview}
        className="absolute z-10 left-2 bottom-2 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 border border-white/20 px-3 h-9 text-xs font-medium text-white hover:bg-blue-600">
        <Expand size={14}/>{extraDemonstration(id) ? "Watch · 2 demos" : exercise.video ? "Watch" : exercise.end ? "Steps" : "View"}
      </button>}
    </div>
    <div className="p-4 flex flex-1 flex-col gap-2">
      <div className="flex justify-between items-center text-xs font-medium">
        <span className="uppercase text-[11px] tracking-widest text-blue-300">{muscleGroup}</span>
        <span className={color}>● {difficulty}</span>
      </div>
      <h3 className="text-lg leading-snug font-semibold tracking-tight">
        <Link className="flex items-start justify-between gap-2 group-hover:text-blue-200 after:absolute after:inset-0 after:rounded-2xl" to={"/exercise/"+id}>
          {name}<ArrowUpRight size={19} className="shrink-0 mt-0.5 text-blue-400"/>
        </Link>
      </h3>
      {semanticMatch && <p className="text-xs text-purple-200"><Sparkles className="inline mr-1" size={13}/>
        {semanticMatch.isTopMatch ? "Best fit" : "Related"} · {semanticMatch.rationale}</p>}
      {!onPreview && exercise.description && <p className="line-clamp-2 text-[13px] leading-5 text-muted-foreground">{exercise.description}</p>}
      <div className="mt-auto pt-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/10 pt-3 text-xs">
          <Dumbbell className="text-blue-300" size={14}/>{equipment}
          <span className="ml-auto text-slate-300">{duration.replace(" x "," × ")}</span>
        </div>
      </div>
    </div>
  </article>;
}
