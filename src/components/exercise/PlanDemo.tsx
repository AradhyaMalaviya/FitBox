import { exercises } from "@/data/exercises";
import { planDemonstration } from "@/data/demonstrations";
import { ExerciseVideoPlayer } from "./ExerciseVideoPlayer";

export function PlanDemo({ name, muscleGroup }: { name: string; muscleGroup: string }) {
  const media = planDemonstration(name, exercises);
  if (!media.poster) return null;
  return (
    <div className="w-full sm:w-44 shrink-0 rounded-lg overflow-hidden">
      <ExerciseVideoPlayer compact exercise={{ name, muscleGroup, ...media }} />
    </div>
  );
}
