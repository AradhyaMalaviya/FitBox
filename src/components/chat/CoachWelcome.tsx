import { CalendarDays, ChevronRight, Compass, Dumbbell, Timer, Zap } from "lucide-react";
import { exercises } from "@/data/exercises";

export function CoachWelcome({ ask, pathname }: { ask: (q:string) => void; pathname:string }) {
  const movement = exercises.find(e => pathname === "/exercise/" + e.id);
  const starters = [
    { icon:Timer, label:"Plan a session", hint:"Choose your time and equipment", prompt:"Plan a session" },
    { icon:Dumbbell, label:movement ? "Learn " + movement.name : "Learn a movement", hint:"Steps, sets and common mistakes", prompt:movement?.name ?? "Check my form" },
    { icon:CalendarDays, label:"Plan my week", hint:"Explore 3 to 6 training days", prompt:"Show routines" },
    { icon:Compass, label:"Explore FitBox", hint:"Tracking, meals and GymBuddy", prompt:"What can FitBox do?" },
  ];
  return <div className="space-y-5 py-2 sm:py-3">
    <div>
      <h3 className="text-[1.4rem] font-semibold leading-tight tracking-tight">What are we working on?</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">Pick a starting point or tell me what you want to train today.</p>
    </div>
    <div className="space-y-2">
      {starters.map(({icon:Icon,label,hint,prompt}) =>
        <button key={label} onClick={() => ask(prompt)} className="group flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[.025] p-3 text-left transition-colors hover:border-blue-400/50 hover:bg-blue-500/10 focus-visible:ring-2 focus-visible:ring-blue-400">
          <span className="grid shrink-0 place-items-center rounded-xl w-10 h-10 bg-blue-500/10 text-blue-300 group-hover:bg-blue-500/20"><Icon size={20}/></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{label}</span>
            <span className="block mt-0.5 text-xs text-slate-400">{hint}</span></span>
          <ChevronRight size={17} className="text-slate-400 group-hover:text-blue-300" />
        </button>)}
    </div>
    <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-400">
      <Zap size={15} className="shrink-0 mt-0.5 text-amber-400"/>
      <span>To log a move, type <strong className="text-slate-200 font-medium">Add bench press 3x10</strong>.</span>
    </p>
  </div>;
}
