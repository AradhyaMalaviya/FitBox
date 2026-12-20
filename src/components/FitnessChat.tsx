import { calendarAnswer, historyWindow, coachIntent, needsHistory, personalAnswer, type Answer } from "@/lib/ai/personalCoach";
import { PersonalResult } from "@/components/chat/PersonalResult";
import { useLibrary } from "@/lib/services/workoutRoutineService";
import { fetchAccountHistory, fetchTrainingDates } from "@/hooks/useWorkoutHistory";
import { ChatText } from "@/components/chat/ChatText";
import { recentTurns, readCoachStream } from "@/lib/ai/chatSupport";
import { processLocalNLP } from "@/lib/ai/trainer";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useLocation } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Sparkles, Send, X, Loader2, Wrench } from "lucide-react";
import { fitboxHelp, publicPage } from "@/lib/ai/fitboxHelp";
import { privacyReply, sensitiveText } from "../../supabase/functions/_shared/chatPrivacy";
import { supabase } from "@/integrations/supabase/client";
import { supabaseUrl, supabasePublishableKey } from "@/lib/env";
import { useWorkout } from "@/contexts/WorkoutContext";
import { routeAgenticQuery } from "@/lib/ai/toolCallingRouter";
import type { ToolCallExecution } from "@/lib/ai/fitnessAgentTools";
import { AgentToolResultCard } from "@/components/chat/AgentToolResultCard";

type Message = {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  localOnly?: boolean;
  personal?: boolean;
  project?: boolean;
  result?: Answer;
  toolExecution?: ToolCallExecution;
};

export const FitnessChat = () => {
  const { user, profileId, authUserId } = useAuth();
  const member = Boolean(user && !user.isGuest && profileId && authUserId);
  const [enabled, setEnabled] = useState(false);
  const [reading, setReading] = useState(false);
  const generation = useRef(0);
  const library = useLibrary();
  const readingRequest = useRef<AbortController | null>(null);
  const { pathname } = useLocation();
  const inGymBuddy = pathname.startsWith("/gymbuddy");
  const [isOpen, setIsOpen] = useState(false);
  const { activeWorkout, startWorkout, addExercise } = useWorkout();

  function changeConsent(checked: boolean) {
    readingRequest.current?.abort();
    generation.current++;
    setReading(false);
    setEnabled(checked);
    if (!checked) {
      setMessages(messages => messages.filter(m => !m.personal));
    }
  }

  function handlePersonal(content: string) {
    if (sensitiveText(content)) return false;
    const intent = coachIntent(content);
    if (!intent) return false;
    const ticket = ++generation.current;
    setMessages(prev => [...prev, { role: "user", content, personal: true, localOnly: true }]);
    function reply(text: string, result?: Answer) {
      if (generation.current === ticket) setMessages(prev => [...prev,
        { role: "assistant", content: text, personal: true, localOnly: true, result }]);
    }
    if (!member || !profileId) {
      reply("Sign in to use Personal insights with your own records.");
      return true;
    }
    if (!enabled) {
      reply("Turn on Personal insights above, then ask again. This allows access to your workouts and saved split for this session.");
      return true;
    }
    if (intent === "active") {
      reply(fitboxHelp(content, pathname, activeWorkout, false) ?? "Open /workout/active for your current session.");
      return true;
    }
    setReading(true);
    const controller = new AbortController();
    readingRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 20000);
    const now = new Date();
    const [from, until, label] = historyWindow(intent, content, now);
    const filter = { from, until, signal: controller.signal };
    void (async () => {
      if (intent === 'count' || intent === 'consistent') {
        const dates = await fetchTrainingDates(profileId, filter);
        const answer = calendarAnswer(intent, dates, label);
        return reply(answer.text, answer);
      }
      const history = needsHistory(intent) ? await fetchAccountHistory(profileId, filter) : [];
      if (generation.current !== ticket) return;
      const saved = ["equipment", "today", "skipped", "replace", "shorten"].includes(intent) ? library.snapshot() : null;
      if (saved?.failed) return reply("Your saved split is unavailable. Check browser storage and retry.");
      const contextId = pathname.match(/^\/exercise\/([^/]+)/)?.[1] ??
        (activeWorkout?.exercises.length === 1 ? activeWorkout.exercises[0].exerciseId : undefined);
      const result = personalAnswer(content, intent, history, saved?.split ?? null, contextId, now);
      reply(result.text, result);
    })().catch(() => reply("Could not read your training data. Check your connection and retry."))
      .finally(() => {
        clearTimeout(timeout);
        if (generation.current === ticket) {
          readingRequest.current = null;
          setReading(false);
        }
      });
    return true;
  }

  function handleAppQuestion(text: string) {
    const answer = fitboxHelp(text, pathname, null, !!user?.isGuest, messages.at(-1)?.content);
    if (!answer) return false;
    setMessages(previous => [...previous,
      { role: "user", content: sensitiveText(text) ? "[Private request hidden]" : text, localOnly: true },
      { role: "assistant", content: answer, localOnly: true },
    ]);
    return true;
  }

  // Autonomous agent action handler for mutating client-side workout tracking state
  const handleAddToWorkout = (
    exerciseName: string,
    exerciseId: string | undefined,
    prescription: { sets: number; reps: number; targetWeightKg: number },
  ) => {
    if (!activeWorkout) {
      startWorkout("AI Coach Session");
    }
    addExercise(exerciseName, exerciseId, {
      sets: prescription.sets,
      reps: prescription.reps,
      weight: prescription.targetWeightKg,
    });
  };

  const QUICK_ACTIONS = [
    { label: "Explore FitBox", prompt: "What can FitBox do?" },
    { label: "⚡ Bench 3x10", prompt: "Add bench press 3x10" },
    { label: "🔥 Macros (75kg Cut)", prompt: "Calculate macros for 75kg cutting" },
    { label: "💪 Dumbbell Chest", prompt: "Find chest exercises with dumbbells" },
    { label: "🍛 Soya vs Paneer", prompt: "How much protein in soya chunks and paneer?" },
    { label: "🎯 1RM 80kg x 6", prompt: "What is my 1rm for 80kg 6 reps" },
  ];

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Ask about an exercise, a meal or how FitBox works. Type 'Add bench 3x10' to update your workout.",
      localOnly: true,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, messages]);

  useEffect(() => () => { generation.current++; readingRequest.current?.abort(); pending.current?.abort(); }, []);

  const sendMessage = async (overridePrompt?: string) => {
    const content = (overridePrompt ?? input).trim();
    if (!content || pending.current || reading) return;
    if (handlePersonal(content) || handleAppQuestion(content)) {
      setInput("");
      return;
    }
    const previous = messages.at(-1);
    const project = /\b(fitbox|gymbuddy|codebase|source code|repository|architecture|supabase|database|framework|implementation|implemented|tech stack|react components?|frontend|backend)\b/i.test(content)
      || (!!previous?.project && /^(and |what about |where |why |how does |can it |which file|explain that)/i.test(content));
    const next: Message[] = [...messages, { role: "user", content, project }];
    const reply = (text: string, extra: Partial<Message> = {}) =>
      setMessages([...next, { role: "assistant", content: text, project, ...extra }]);
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    setInput("");
    setLoading(true);
    let partial = "";
    try {
      const action = !project && routeAgenticQuery(content, { onAddToWorkout: handleAddToWorkout });
      if (action) {
        if (action.toolExecution?.toolName === "add_to_workout") {
          next[next.length - 1].localOnly = true;
          reply(action.explanation, { toolExecution: action.toolExecution, localOnly: true });
          return;
        }
        reply(action.explanation, { toolExecution: action.toolExecution });
        return;
      }
      const localLookup = /\b(warm[ -]?up|how (?:do i|to) (?:perform|do)|form cues|(?:leg|chest|arm|back|shoulder|core) exercises)\b/i.test(content)
        || (previous?.localOnly && !previous.personal && /^what about (dumbbells?|cables?|bodyweight)/i.test(content));
      if (!project && (user?.isGuest || localLookup || !navigator.onLine)) {
        const prior = messages.filter(m => m.role === "user" && !m.personal && !m.project).at(-1)?.content;
        const answer = processLocalNLP(content, prior);
        if (user?.isGuest || !navigator.onLine || !answer.startsWith("I can look up exercises")) {
          next[next.length - 1].localOnly = true;
          reply(answer, { localOnly: true });
          return;
        }
      }
      reply("Thinking...", { isStreaming: true });
      const { data: { session } } = await supabase.auth.getSession();
      if (!session && !project) {
        reply("Please sign in again for cloud coaching.", { localOnly: true });
        return;
      }
      // One visible thread. Each provider receives only its own non-private turns.
      const turns = recentTurns(next.filter(m => !!m.project === project));
      const response = await fetch(supabaseUrl + "/functions/v1/" + (project ? "project-assistant" : "fitness-chat"), {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json", apikey: supabasePublishableKey,
          ...(session ? { Authorization: "Bearer " + session.access_token } : {}) },
        body: JSON.stringify({ messages: turns, page: publicPage(pathname) }),
      });
      if (!response.ok || !response.body) {
        const message = response.status === 429 ? "FitBox Assistant is busy. Retry in a minute."
          : response.status === 401 ? "Please sign in again to use FitBox Assistant."
          : "Online help is unavailable. Retry shortly or ask for a local warm-up.";
        reply(message, { localOnly: true });
        return;
      }
      if (project) {
        const data = await response.json();
        if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("Empty response");
        reply(sensitiveText(data.reply) ? privacyReply : data.reply);
        return;
      }
      const answer = await readCoachStream(response.body, text => {
        partial = sensitiveText(text) ? privacyReply : text;
        reply(partial, { isStreaming: true });
      });
      reply(sensitiveText(answer) ? privacyReply : answer);
    } catch {
      reply((partial ? partial + "\n\nReply interrupted. " : "") + "I couldn't finish that request. Please try again.", { localOnly: true });
    } finally {
      clearTimeout(timer);
      pending.current = null;
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Toggle Button */}
      {!isOpen && (
        <Button
          onClick={() => setIsOpen(true)}
          aria-label="Open FitBox Assistant"
          className={inGymBuddy
            ? "fixed top-2 right-16 sm:right-auto sm:left-48 2xl:left-auto 2xl:right-6 2xl:bottom-6 2xl:top-auto z-50 h-10 w-10 rounded-full bg-primary/15 text-blue-400 hover:bg-primary/30"
            : "fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 rounded-full w-14 h-14 p-0 bg-primary hover:bg-primary/90 shadow-xl border-2 border-primary/50 flex items-center justify-center"}
        >
          <Sparkles className={inGymBuddy ? "text-blue-400" : "w-6 h-6 text-primary-foreground"} />
        </Button>
      )}

      {/* Floating Chat Modal */}
      {isOpen && (
        <Card className="fixed bottom-20 right-4 md:bottom-6 md:right-6 w-[calc(100vw_-_2rem)] max-w-sm h-[min(560px,calc(100dvh_-_6rem))] z-[65] flex flex-col bg-card/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
            <Sparkles className="h-5 w-5 text-primary" />
            <div className="flex-1">
              <h2 className="text-sm font-semibold">FitBox Assistant</h2>
              <p className="text-xs text-muted-foreground">Training, nutrition and app help</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Close FitBox Assistant" onClick={() => setIsOpen(false)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
          {user?.isGuest && <p className="px-3 py-2 text-xs">
            Guest training tips run on this device. <Link to="/auth" className="underline">Sign in for personal insights and cloud coaching.</Link>
          </p>}
          {member && <div className="border-b px-3 py-2 text-xs">
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={enabled} disabled={loading}
                onChange={e => changeConsent(e.target.checked)} />
              Personal insights
            </label>
            <p className="mt-1 text-muted-foreground">{enabled
              ? "On for this session. Results stay local unless you share a summary."
              : "Use my completed workouts, active session and saved split."}</p>
          </div>}
          {/* Chat Messages */}
          <div className="flex-1 min-h-0 p-3 overflow-y-auto space-y-3">
            {messages.map((msg, index) => (
              <div key={index} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl p-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-none"
                      : "bg-muted text-foreground rounded-bl-none border border-border/50"
                  }`}
                >
                  {enabled && msg.result ? <PersonalResult result={msg.result} cloud /> :
                    msg.role === "assistant" ? <ChatText text={msg.content} /> :
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                </div>
                {msg.toolExecution && (
                  <div className="w-full max-w-[94%] mt-1">
                    <AgentToolResultCard execution={msg.toolExecution} />
                  </div>
                )}
              </div>
            ))}
            {reading && <p role="status" className="text-xs">Checking your workouts...</p>}
            <div ref={messagesEndRef} />
          </div>

            <div className="px-3 py-1.5 bg-muted/30 border-t border-border/40 overflow-x-auto flex items-center gap-1.5 scrollbar-none text-[10px]">
              <span className="font-semibold text-muted-foreground shrink-0 flex items-center gap-1">
                <Wrench className="w-3 h-3 text-primary" />
                <span>Try:</span>
              </span>
              {enabled && ["How has my bench press changed over the last month?", "Which exercises have I skipped this week?", "Build a 30-minute version of today's planned workout."].map((prompt,i) =>
                <button key={prompt} disabled={reading || loading} onClick={() => sendMessage(prompt)}
                  className="shrink-0 rounded-full border px-2 py-1 text-primary">{["Bench progress", "Missed exercises", "30 min plan"][i]}</button>)}
              {QUICK_ACTIONS.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => sendMessage(action.prompt)}
                  disabled={loading}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-background border border-border/70 hover:border-primary/60 hover:bg-primary/10 text-foreground transition-all"
                >
                  {action.label}
                </button>
              ))}
            </div>
          <div className="p-3 border-t border-border bg-card/80">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-center gap-2"
              >
                <Input
                  maxLength={4000}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask FitBox or type 'Add bench 3x10'"
                  className="text-xs bg-background"
                  disabled={loading}
                />
                <Button aria-label="Send message" type="submit" size="icon" disabled={reading || loading || !input.trim()}>
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </form>
          </div>
        </Card>
      )}
    </>
  );
};
