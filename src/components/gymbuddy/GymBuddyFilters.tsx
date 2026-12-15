import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { emptyFilters, filterPartners, trainingLabel, type BuddyFilters } from "@/lib/gymBuddyDiscovery";
import type { GymBuddyCandidate } from "@/lib/gymBuddyTypes";
import { cn } from "@/lib/utils";

const groups = [
  { key: "time", title: "When do you train?", values: ["early_morning", "morning", "afternoon", "evening", "night", "flexible"] },
  { key: "goal", title: "Goal", values: ["strength", "muscle_gain", "fat_loss", "endurance", "flexibility", "general_fitness"] },
  { key: "level", title: "Experience", values: ["beginner", "intermediate", "advanced"] },
  { key: "split", title: "Workout split", values: ["push_pull_legs", "full_body", "upper_lower", "bro_split", "athletic", "cardio_focused"] },
] as const;

interface Props {
  filters: BuddyFilters;
  onChange: (value: BuddyFilters) => void;
  candidates: GymBuddyCandidate[];
  query: string;
}

export function GymBuddyFilters({ filters, onChange, candidates, query }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const count = filterPartners(candidates, query, draft).length;
  const active = Object.values(filters).filter(Boolean).length;
  return (
    <Dialog open={open} onOpenChange={value => {
      if (value) setDraft(filters);
      setOpen(value);
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={active ? "Filters, " + active + " applied" : "Filters"}
          title="Filter partners" className={cn("rounded-xl border-border bg-muted/40 px-3 hover:bg-muted hover:text-white",
            active > 0 && "border-blue-400 text-blue-400")}>
          <SlidersHorizontal />{active > 0 && active}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[min(94vw,32rem)] overflow-auto rounded-2xl p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-xl">Filter partners</DialogTitle>
          <DialogDescription>Choose one option per group. Partners with flexible hours fit any time.</DialogDescription>
        </DialogHeader>
        {groups.map(group => (
          <fieldset key={group.key}>
            <legend className="mb-2 text-sm font-semibold">{group.title}</legend>
            <div className="flex flex-wrap gap-2">
              {group.values.map(value => {
                const selected = draft[group.key] === value;
                return (
                  <button key={value} aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, [group.key]: selected ? "" : value })}
                    className={cn("rounded-lg border px-3 py-2 text-sm hover:border-blue-400",
                      selected ? "border-blue-500 bg-blue-500/15 text-blue-300" : "bg-card text-slate-300")}>
                    {trainingLabel(value)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div className="sticky -bottom-5 sm:-bottom-6 flex gap-3 bg-background py-2">
          <Button variant="outline" onClick={() => setDraft(emptyFilters)}>Reset</Button>
          <Button className="flex-1 bg-blue-600 text-white hover:bg-blue-500" onClick={() => {
            onChange(draft);
            setOpen(false);
          }}>
            <span aria-live="polite">Show {count} {count === 1 ? "partner" : "partners"}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
