import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { addDays, format } from "date-fns";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trainingLabel } from "@/lib/gymBuddyDiscovery";
import type { GymBuddyProfile } from "@/lib/gymBuddyTypes";

const startTimes = { early_morning: "06:30", morning: "09:00", afternoon: "14:00", evening: "18:00", night: "20:00", flexible: "17:00" };

export function WorkoutInvite({ partner, onDraft }: { partner: GymBuddyProfile; onDraft: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog open={open} onOpenChange={value => { setOpen(value); setError(""); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-full border-blue-400/40 bg-blue-500/10 px-3 text-blue-300 hover:bg-blue-500/20 hover:text-blue-200">
          <CalendarPlus /> Plan workout
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[min(94vw,26rem)] overflow-auto rounded-2xl bg-card">
        <DialogHeader>
          <DialogTitle>Plan a workout</DialogTitle>
          <DialogDescription>Draft an invitation for {partner.display_name}. You can edit it in chat before sending.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4 text-sm [color-scheme:dark]" onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const date = new Date(form.get("day") + "T" + form.get("time"));
          const where = String(form.get("place")).trim();
          const workout = String(form.get("workout")).trim();
          if (!workout || !where) return setError("Add a workout and a meeting place.");
          if (!(date.getTime() > Date.now())) return setError("Choose a time in the future.");
          onDraft("How about training together? " + workout + " at " + where + " on " + format(date, "EEE, MMM d, yyyy 'at' h:mm a") + " works for me. Are you free?");
          setOpen(false);
        }}>
          <label className="block">Workout<Input className="mt-1" required name="workout" maxLength={80} defaultValue={trainingLabel(partner.workout_split)} /></label>
          <label className="block">Meeting place<Input className="mt-1" required name="place" maxLength={120} defaultValue={partner.gym_location} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0">Day<Input className="mt-1" required type="date" name="day" min={format(new Date(), "yyyy-MM-dd")} defaultValue={format(addDays(new Date(), 1), "yyyy-MM-dd")} /></label>
            <label className="min-w-0">Time<Input className="mt-1" required type="time" name="time" defaultValue={startTimes[partner.preferred_timings?.[0]] || "18:00"} /></label>
          </div>
          {error && <p role="alert" className="text-rose-300">{error}</p>}
          <Button className="w-full rounded-xl bg-blue-600 text-white hover:bg-blue-500">Add to message</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
