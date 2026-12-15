import { useState, useRef, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useGymBuddyChat } from "@/hooks/useGymBuddyChat";
import { Header } from "@/components/Header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { WorkoutInvite } from "@/components/gymbuddy/WorkoutInvite";
import { trainingLabel } from "@/lib/gymBuddyDiscovery";
import { Loader2, Send, ArrowLeft, Check, CheckCheck, Flame, Dumbbell } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { WorkoutStreak } from "@/components/gymbuddy/WorkoutStreak";
import { GymBuddySessionModal } from "@/components/gymbuddy/GymBuddySessionModal";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

export default function GymBuddyChat() {
  const { matchId } = useParams<{ matchId: string }>();
  return <Conversation key={matchId} matchId={matchId || ""} />;
}

function Conversation({ matchId }: { matchId: string }) {
  const { user, authUserId } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { messages, loading, error, partner, sendMessage } = useGymBuddyChat(matchId);
  const activeAuthUserId = authUserId || user?.authUserId || user?.id;
  
  const [inputValue, setInputValue] = useState("");
  const [sending, setSending] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<{id: number, emoji: string}[]>([]);
  const reduced = useReducedMotion();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const addDraft = (draft: string) => {
    setInputValue(value => value.trim() ? value.trimEnd() + " " + draft : draft);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const QUICK_REACTIONS = ["🔥", "💪", "👑", "⚡"];

  useEffect(() => {
    const list = messagesEndRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, loading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || sending) return;

    try {
      setSending(true);
      await sendMessage(inputValue);
      setInputValue("");
    } catch (err: unknown) {
      toast({
        title: "Failed to send message",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive"
      });
    } finally {
      setSending(false);
    }
  };

  const handleQuickReaction = async (emoji: string) => {
    // Show local floating animation
    const id = Date.now() + Math.random();
    if (!reduced) setFloatingEmojis(prev => [...prev, { id, emoji }]);
    setTimeout(() => {
      setFloatingEmojis(prev => prev.filter(e => e.id !== id));
    }, 2000);

    // Send as message
    try {
      await sendMessage(emoji);
    } catch (e) {
      toast({ title: "Couldn’t send reaction", description: "Please try again.", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (error || !partner) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-xl font-semibold">Chat unavailable</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {error || 'This GymBuddy match could not be found or you no longer have access to it.'}
          </p>
          <Button variant="outline" onClick={() => navigate('/gymbuddy/matches', { replace: true })}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to matches
          </Button>
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex h-[calc(100dvh_-_3.5rem_-_env(safe-area-inset-bottom,0px))] flex-col overflow-hidden bg-background md:h-dvh">
      <Header />
      
      {/* Chat Header */}
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 border-b bg-card px-3 py-3 sm:mt-4 sm:gap-3 sm:rounded-t-2xl sm:p-4">
        <Button aria-label="Back to matches" variant="ghost" size="icon" onClick={() => navigate('/gymbuddy/matches')} className="shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Avatar className="h-10 w-10">
          <AvatarImage src={partner.avatar_url} className="object-cover object-top" />
          <AvatarFallback className="bg-primary/10 text-primary">
            {partner.display_name?.substring(0,2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col flex-1 min-w-0">
          <h2 className="text-sm font-semibold truncate">{partner.display_name}</h2>
          <p className="text-xs text-muted-foreground truncate">{partner.gym_location}</p>
        </div>
        
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="shrink-0 rounded-full border-border bg-muted/40 px-3 text-orange-300 hover:bg-muted hover:text-orange-200">
              <Flame /> Streak
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(92vw,380px)] overflow-y-auto">
            <SheetHeader className="mb-6">
              <SheetTitle>Training with {partner.display_name}</SheetTitle>
              <SheetDescription>Log your sessions to track consecutive weeks of training.</SheetDescription>
            </SheetHeader>
            <div className="space-y-6">
              <div>
                <WorkoutStreak key={String(sessionModalOpen)} matchId={matchId} />
                <Button 
                  className="w-full mt-3" 
                  variant="outline"
                  onClick={() => setSessionModalOpen(true)}
                >
                  Log Session
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {user?.isGuest && <p className="py-2 text-center text-xs text-amber-300">Demo chat · Messages stay on this device.</p>}
      {sessionModalOpen && <GymBuddySessionModal
        isOpen onClose={() => setSessionModalOpen(false)} matchId={matchId} partnerName={partner.display_name}
      />}

      {/* Floating Emojis Overlay */}
      <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
        <AnimatePresence>
          {floatingEmojis.map((item) => (
            <motion.div
              key={item.id}
              initial={{ y: "80vh", x: "50%", opacity: 1, scale: 0.5 }}
              animate={{ 
                y: "20vh", 
                x: `calc(50% + ${(Math.random() - 0.5) * 100}px)`,
                opacity: 0,
                scale: 2 
              }}
              transition={{ duration: 1.5, ease: "easeOut" }}
              className="absolute text-5xl"
            >
              {item.emoji}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Messages Area */}
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 overflow-y-auto bg-muted/20 p-4" role="log" aria-label="Messages">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-3 py-3 text-center">
            <Avatar className="size-20">
              <AvatarImage src={partner.avatar_url} className="object-cover object-top" />
              <AvatarFallback>{partner.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <h2 className="text-xl font-bold">Say hi to {partner.display_name.split(" ")[0]}</h2>
            <p className="mb-2 text-sm text-muted-foreground">Pick a starter to edit or draft your own.</p>
            {["Hey! What are you training this week?", "Your split is " + trainingLabel(partner.workout_split).toLowerCase() + ", right? Want to train together?",
              "Which days usually work best for you?"].map(text => (
              <button key={text} disabled={sending} onClick={() => addDraft(text)}
                className="rounded-xl border border-blue-400/25 bg-blue-500/5 px-4 py-2.5 text-sm text-blue-300 hover:bg-blue-500/15">
                {text}
              </button>
            ))}
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender_id === activeAuthUserId;
            const showTime = index === 0 || 
              new Date(msg.sent_at!).getTime() - new Date(messages[index - 1].sent_at!).getTime() > 5 * 60 * 1000;
              
            const isEmojiOnly = QUICK_REACTIONS.includes(msg.content);

            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                {showTime && (
                  <span className="text-[10px] text-muted-foreground mb-1 mx-2">
                    {format(new Date(msg.sent_at!), 'MMM d, h:mm a')}
                  </span>
                )}
                <div className={`flex items-end gap-2 max-w-[80%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                  {!isMe && (
                    <Avatar className="h-6 w-6 shrink-0 mb-1">
                      <AvatarImage src={partner.avatar_url} className="object-cover object-top" />
                      <AvatarFallback className="text-[8px]">{partner.display_name.substring(0,2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                  )}
                  <div 
                    className={`${isEmojiOnly ? 'text-4xl bg-transparent shadow-none' : 'rounded-2xl px-4 py-2 text-sm shadow-sm whitespace-pre-wrap [overflow-wrap:anywhere]'} ${
                      !isEmojiOnly && isMe 
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : !isEmojiOnly ? 'bg-card text-card-foreground border rounded-bl-sm' : ''
                    }`}
                  >
                    {msg.content}
                    {isMe && !user?.isGuest && !isEmojiOnly && (
                      <span className="ml-2 inline-flex items-center align-middle opacity-70">
                        {msg.is_read ? <CheckCheck className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} className="h-1" />
      </div>

      <div className="mx-auto w-full max-w-3xl space-y-3 border-t bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
          <div className="flex gap-2">
            <WorkoutInvite partner={partner} onDraft={addDraft} />
            <Button variant="outline" className="rounded-full border-border px-3 hover:bg-muted hover:text-white" onClick={() => setSessionModalOpen(true)}>
              <Dumbbell /> Log session
            </Button>
          </div>
          <div className="flex gap-1">
            {QUICK_REACTIONS.map(emoji => (
              <button key={emoji} onClick={() => handleQuickReaction(emoji)} aria-label={"Send " + emoji}
                className="size-9 text-xl motion-safe:hover:scale-110">{emoji}</button>
            ))}
          </div>
        </div>
        <form onSubmit={handleSend} className="flex items-end gap-2">
          <Textarea ref={inputRef} value={inputValue} rows={Math.min(4, Math.ceil(inputValue.length / 36) || 1)}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            aria-label="Message" placeholder={"Message " + partner.display_name.split(" ")[0] + "…"}
            className="min-h-11 flex-1 resize-none rounded-2xl border-border bg-background p-3" disabled={sending} />
          <Button type="submit" size="icon" aria-label="Send message" disabled={!inputValue.trim() || sending}
            className="size-11 shrink-0 rounded-full bg-blue-600 text-white hover:bg-blue-500">
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </form>
      </div>
    </div>
  );
}
