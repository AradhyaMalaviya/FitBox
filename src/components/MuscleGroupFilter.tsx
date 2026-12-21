import { exercises } from "@/data/exercises";

const groups = ["All",...new Set(exercises.map(e=>e.muscleGroup))];
export function MuscleGroupFilter({selectedGroup,onGroupSelect}: {
  selectedGroup: string;
  onGroupSelect: (group:string)=>void;
}) {
  return <div role="group" aria-label="Target muscle group" className="flex flex-wrap gap-2">
    {groups.map(group=><button type="button" key={group} aria-pressed={group===selectedGroup} onClick={()=>onGroupSelect(group)}
      className="flex items-center gap-2 rounded-full border border-white/10 bg-card px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-blue-400 aria-pressed:bg-blue-600 aria-pressed:text-white">
      {group}<span className="text-[11px] opacity-80">{group==="All"?exercises.length:exercises.filter(e=>e.muscleGroup===group).length}</span>
    </button>)}
  </div>;
}
