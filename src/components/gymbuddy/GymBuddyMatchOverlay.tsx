import { useEffect } from "react";
import { MessageCircle, UsersRound } from "lucide-react";
import confetti from "canvas-confetti";
import type { GymBuddyProfile } from "@/lib/gymBuddyTypes";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Props {
  currentUser: GymBuddyProfile;
  partner: GymBuddyProfile;
  onClose: () => void;
  onMessage: () => void;
}

export function GymBuddyMatchOverlay({ currentUser, partner, onClose, onMessage }: Props) {
  const demo = currentUser.id === "guest";
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate?.(30);
    confetti({ particleCount: 80, spread: 95, origin: { y: 0.55 }, zIndex: 100, colors: ["#34d399", "#60a5fa", "#fbbf24"] });
  }, []);

  return (
    <Dialog open onOpenChange={value => { if (!value) onClose(); }}>
      <DialogContent className="max-w-[min(92vw,25rem)] rounded-2xl bg-card p-7">
        <div className="flex items-center justify-center pt-3">
          {[currentUser, partner].map((p, index) => (
            <div key={p.id} className="flex items-center">
              {index === 1 && <UsersRound className="relative z-10 -mx-2 size-10 rounded-full bg-blue-600 p-2" />}
              <Avatar className="size-24 border-2 border-blue-400">
                <AvatarImage src={p.avatar_url} className="object-cover" />
                <AvatarFallback className="text-xl">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
            </div>
          ))}
        </div>
        <DialogHeader className="sm:text-center">
          <DialogTitle className="text-3xl">{demo ? "Demo match!" : "It’s a match!"}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {demo ? "Try a practice chat with " + partner.display_name + ". Messages stay on this device." :
              "You and " + partner.display_name + " both want to train together."}
          </DialogDescription>
        </DialogHeader>
        <Button className="h-12 rounded-xl bg-blue-600 text-white hover:bg-blue-500" onClick={onMessage}>
          <MessageCircle /> Start chatting
        </Button>
        <button className="py-1 text-sm text-muted-foreground hover:text-white" onClick={onClose}>Keep browsing</button>
      </DialogContent>
    </Dialog>
  );
}
