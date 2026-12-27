import { useState } from "react";
import type { Exercise } from "@/data/exercises";
import { ExerciseVideoPlayer } from "@/components/exercise/ExerciseVideoPlayer";

interface OnlineDemoProps {
  exercise: Exercise;
  videoId: string;
  startWithGuide?: boolean;
}

export function OnlineDemo({ exercise, videoId, startWithGuide = false }: OnlineDemoProps) {
  const [guide, setGuide] = useState(startWithGuide);
  return (
    <div className="space-y-2">
      {guide ? (
        <ExerciseVideoPlayer exercise={exercise} className="rounded-xl" />
      ) : (
        <iframe
          title={exercise.name + " video demonstration"}
          className="aspect-video w-full rounded-xl bg-black"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1&rel=0&autoplay=1&mute=1`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className="rounded-lg border border-blue-400/50 px-3 py-2 text-blue-200 hover:bg-blue-500/20"
          onClick={() => setGuide(value => !value)}>
          {guide ? "Watch video" : "Position guide"}
        </button>
        <a className="text-blue-300 underline" href={`https://www.youtube.com/watch?v=${videoId}`}
          target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      </div>
    </div>
  );
}
