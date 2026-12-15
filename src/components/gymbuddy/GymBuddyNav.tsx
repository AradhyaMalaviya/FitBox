import { ArrowLeft, CircleUserRound, Compass, Info, Settings2, UsersRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pages = [
  { path: "/gymbuddy/discover", label: "Discover", icon: Compass },
  { path: "/gymbuddy/matches", label: "Matches", icon: UsersRound },
  { path: "/gymbuddy/setup", label: "Profile", icon: CircleUserRound },
  { path: "/gymbuddy/settings", label: "Settings", icon: Settings2 },
];

export function GymBuddyNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const active = pathname === "/gymbuddy" ? "/gymbuddy/discover" :
    pathname === "/gymbuddy/profile" ? "/gymbuddy/setup" : pathname;

  return (
    <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 md:py-7">
      <div className="flex items-center gap-3">
        <Link to="/dashboard" aria-label="Back to dashboard" title="Back to dashboard" className="rounded-full p-2 -ml-2 text-muted-foreground hover:bg-muted hover:text-white">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight leading-none">Gym<span className="text-blue-400">Buddy</span></h1>
        {user?.isGuest && (
          <Popover>
            <PopoverTrigger className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-400/20">
              Guest demo <Info size={13} />
            </PopoverTrigger>
            <PopoverContent className="text-sm space-y-3">
              <p>These partners are fictional. Connect to try a match, chat and log workouts on this device. Nobody receives your messages.</p>
              <Link to="/gymbuddy/setup" className="block text-blue-400 hover:underline">Meet real partners with an account</Link>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <nav aria-label="GymBuddy" className="flex w-full items-center justify-between gap-0.5 rounded-xl bg-card p-1 border min-[850px]:w-auto">
        {pages.map(({ path, label, icon: Icon }) => (
          <Link key={path} to={path} aria-current={path === active ? "page" : undefined}
            className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg px-1 py-2.5 text-xs font-semibold transition-colors sm:px-4 sm:text-sm",
              path === active ? "bg-blue-500/15 text-blue-400" : "text-muted-foreground hover:bg-muted hover:text-white")}>
            <Icon className="hidden min-[380px]:block" size={16} />{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
