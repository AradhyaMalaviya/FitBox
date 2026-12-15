import { Bookmark, SearchX, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

interface Props {
  filtered: boolean;
  savedOnly: boolean;
  reset: () => void;
  refresh: () => void;
  guest: boolean;
}

export function GymBuddyEmpty({ filtered, savedOnly, reset, refresh, guest }: Props) {
  const Icon = filtered ? SearchX : savedOnly ? Bookmark : UsersRound;
  return (
    <div className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-[22px] border bg-card px-6 py-12 text-center">
      <Icon className="text-blue-400" size={38} />
      <h2 className="text-xl font-bold">
        {filtered ? "No partners fit these filters" : savedOnly ? "No saved partners yet" : "You’re all caught up"}
      </h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        {filtered ? "Try a different gym, training time or goal." : savedOnly ?
          "Use the bookmark on a profile to save it on this device." : guest ?
          "Revisit skipped demo profiles or open your matches to try a chat." :
          "Check back for new partners or start a conversation with a match."}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={filtered || savedOnly ? reset : refresh} className="rounded-xl bg-blue-600 text-white hover:bg-blue-500">
          {filtered ? "Clear search and filters" : savedOnly ? "Browse all partners" : guest ? "Revisit skipped profiles" : "Check for new partners"}
        </Button>
        {!filtered && !savedOnly && <Button asChild variant="outline"><Link to="/gymbuddy/matches">View matches</Link></Button>}
      </div>
    </div>
  );
}
