import { useState } from "react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Bookmark, ChartNoAxesColumnIncreasing, ChevronRight, Clock3, Dumbbell, Loader2, MapPin, Target, UserRoundPlus, X } from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { trainingLabel } from "@/lib/gymBuddyDiscovery";
import type { GymBuddyCandidate, GymBuddyProfile } from "@/lib/gymBuddyTypes";
import { cn } from "@/lib/utils";

interface GymBuddyCardProps {
  candidate: GymBuddyCandidate;
  profile: GymBuddyProfile;
  saved: boolean;
  pending: "left" | "right" | null;
  onSave: () => void;
  onSwipe: (direction: "left" | "right") => void;
}

function trainingFacts(person: GymBuddyProfile) {
  return [
    { key: "experience", label: "Experience", icon: ChartNoAxesColumnIncreasing, value: trainingLabel(person.experience_level) },
    { key: "split", label: "Workout split", icon: Dumbbell, value: trainingLabel(person.workout_split) },
    { key: "timing", label: "Training time", icon: Clock3, value: person.preferred_timings?.map(trainingLabel).join(", ") },
    { key: "goals", label: "Goals", icon: Target, value: person.fitness_goals?.map(trainingLabel).join(", ") },
  ] as const;
}

function Compatibility({ candidate, profile }: Pick<GymBuddyCardProps, "candidate" | "profile">) {
  const breakdown = candidate.compatibility_breakdown;
  const score = candidate.compatibility_score ?? 0;
  const mine = [...trainingFacts(profile), { label: "Gym", value: profile.gym_location }];
  const theirs = [...trainingFacts(candidate), { label: "Gym", value: candidate.gym_location, key: "location" as const }];
  const data = theirs.map(({ key, label }) => ({ label: key === "split" ? "Split" : key === "timing" ? "Time" : label, value: breakdown?.[key] }));

  return (
    <Dialog>
      <DialogTrigger className="group flex items-center gap-3 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring">
        <span className="relative grid size-11 sm:size-14 shrink-0 place-items-center rounded-full text-sm font-bold text-emerald-300">
          <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 -rotate-90 fill-none stroke-current" strokeWidth="2.8">
            <circle cx="20" cy="20" r="18" opacity=".14" />
            <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray={score + ' 100'} strokeLinecap="round" />
          </svg>
          {score}%
        </span>
        <span>
          <span className="block font-semibold">Compatibility</span>
          <span className="flex items-center gap-1 text-[13px] text-blue-400 group-hover:underline">
            Compare profiles <ChevronRight size={14} />
          </span>
        </span>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[min(94vw,34rem)] overflow-y-auto rounded-2xl p-5">
        <DialogHeader>
          <DialogTitle className="text-xl">{score}% compatible</DialogTitle>
          <DialogDescription>Goals count for 30 points, experience, split and timing for 20 each, and gym location for 10.</DialogDescription>
        </DialogHeader>
        {breakdown && (
          <div className="h-44 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data} outerRadius="67%">
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <PolarAngleAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <Radar dataKey="value" stroke="#60a5fa" fill="#3b82f6" fillOpacity={0.4} isAnimationActive={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}
        <table className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
          <thead><tr><th className="w-1/4" /><th className="pb-2">You</th><th className="pb-2 text-blue-400">{candidate.display_name}</th></tr></thead>
          <tbody>
            {theirs.map(({ key, label, value }, i) => (
              <tr key={key} className="border-t">
                <th className="py-2 pr-1 text-xs font-medium text-muted-foreground">{label}</th>
                <td className="py-2 pr-2">{mine[i].value || "Not specified"}</td>
                <td className={cn("py-2", breakdown?.[key] === 100 && "text-emerald-300")}>{value || "Not specified"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}

export function GymBuddyCard({ candidate, profile, saved, pending, onSave, onSwipe }: GymBuddyCardProps) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-150, 150], [-4, 4]);
  const skipOpacity = useTransform(x, [-85, -10], [1, 0]);
  const connectOpacity = useTransform(x, [10, 85], [0, 1]);
  const [dragging, setDragging] = useState(false);

  return (
    <motion.article
      aria-label={candidate.display_name}
      className="relative grid overflow-hidden rounded-[22px] border bg-card shadow-xl sm:grid-cols-[46%_1fr] sm:min-h-[500px] lg:min-h-[522px]"
      style={{ x, rotate: reduced ? 0 : rotate }}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      drag={pending ? false : "x"} dragMomentum={false}
      dragConstraints={{ left: 0, right: 0 }} dragElastic={0.55}
      onDragStart={() => setDragging(true)}
      onDragEnd={(_, { offset }) => {
        setDragging(false);
        if (Math.abs(offset.x) > 95 && Math.abs(offset.x) > Math.abs(offset.y)) {
          onSwipe(offset.x > 0 ? "right" : "left");
        }
      }}
    >
      <div className="relative h-[clamp(10.5rem,25dvh,17rem)] sm:h-auto select-none cursor-grab active:cursor-grabbing">
        <Avatar className="absolute inset-0 h-full w-full rounded-none">
          <AvatarImage src={candidate.avatar_url} alt="" draggable={false} className="object-cover object-[50%_5%] sm:object-center" />
          <AvatarFallback className="rounded-none bg-gradient-to-br from-blue-600/60 via-indigo-500/20 to-card text-7xl font-bold text-blue-100">
            {candidate.display_name.split(" ").slice(0, 2).map(part => part[0]).join("").toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/5 to-transparent" />
        <button type="button" aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save profile"}
          title={saved ? "Remove from saved" : "Save for later on this device"}
          onPointerDown={event => event.stopPropagation()} onClick={onSave} disabled={!!pending}
          className={cn("absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/20 shadow backdrop-blur-md transition hover:scale-105",
            saved ? "bg-blue-600 text-white" : "bg-black/50 text-white hover:bg-black/70")}>
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 text-white [overflow-wrap:anywhere]">
          <h2 aria-live="polite" className="text-[26px] sm:text-[32px] font-bold leading-tight tracking-tight">{candidate.display_name}</h2>
          {candidate.gym_location && (
            <p className="mt-1.5 flex items-start gap-1.5 text-[13px] sm:text-sm text-white/90">
              <MapPin className="mt-0.5 shrink-0" size={16} />{candidate.gym_location}
            </p>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-3 p-3.5 sm:gap-5 sm:p-6 xl:p-7">
        <div onPointerDown={event => event.stopPropagation()}>
          <Compatibility candidate={candidate} profile={profile} />
        </div>
        {candidate.bio && <p className="text-[13px] sm:text-[15px] sm:leading-6 text-slate-300 [overflow-wrap:anywhere]">{candidate.bio}</p>}
        <dl className="grid grid-cols-2 sm:grid-cols-1 gap-x-2 gap-y-3 sm:gap-y-4 border-t border-white/10 pt-3 sm:pt-5">
          {trainingFacts(candidate).map(({ icon: Icon, key, label, value }) => (
            <div key={key} className="grid grid-cols-[auto_1fr] items-center gap-x-2 sm:gap-x-3">
              <dt className="contents">
                <span className="row-span-2 grid size-8 sm:size-10 place-items-center rounded-xl bg-blue-500/10 text-blue-400"><Icon size={18} /></span>
                <span className="text-xs text-muted-foreground">{label}</span>
              </dt>
              <dd className="text-[13px] sm:text-[15px] font-medium [overflow-wrap:anywhere]">{value || "Not specified"}</dd>
            </div>
          ))}
        </dl>
        <div className="grid grid-cols-[2fr_3fr] gap-3 sm:pt-2" onPointerDown={event => event.stopPropagation()}>
          <Button variant="outline" disabled={!!pending} onClick={() => onSwipe("left")}
            className="h-12 rounded-xl border-border bg-muted/40 text-[15px] hover:border-rose-400/50 hover:bg-rose-400/10 hover:text-rose-300">
            {pending === "left" ? <Loader2 className="animate-spin" /> : <X />} Skip
          </Button>
          <Button disabled={!!pending} onClick={() => onSwipe("right")}
            className="h-12 rounded-xl bg-blue-600 text-[15px] font-semibold text-white hover:bg-blue-500 active:scale-[.98]">
            {pending === "right" ? <Loader2 className="animate-spin" /> : <UserRoundPlus />} Connect
          </Button>
        </div>
      </div>
      {dragging && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-3xl font-bold">
          <motion.span style={{ opacity: skipOpacity }} className="absolute rounded-xl bg-rose-600 p-4 text-white">Skip</motion.span>
          <motion.span style={{ opacity: connectOpacity }} className="absolute rounded-xl bg-blue-600 p-4 text-white">Connect</motion.span>
        </div>
      )}
    </motion.article>
  );
}
