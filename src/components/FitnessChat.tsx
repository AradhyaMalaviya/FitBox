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
import { Sparkles, Send, X, Loader2, Cpu, Wrench } from "lucide-react";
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
  const [activeTab, setActiveTab] = useState<"cloud" | "local">("cloud");
  const { activeWorkout, startWorkout, addExercise } = useWorkout();

  function changeConsent(checked: boolean) {
    readingRequest.current?.abort();
    generation.current++;
    setReading(false);
    setEnabled(checked);
    if (!checked) {
      setCloudMessages(messages => messages.filter(m => !m.personal));
      setLocalMessages(messages => messages.filter(m => !m.personal));
    }
  }

  function handlePersonal(content: string, tab: "cloud" | "local") {
    if (sensitiveText(content)) return false;
    const intent = coachIntent(content);
    if (!intent) return false;
    const append = tab === "cloud" ? setCloudMessages : setLocalMessages;
    const ticket = ++generation.current;
    append(prev => [...prev, { role: "user", content, personal: true, localOnly: true }]);
    function reply(text: string, result?: Answer) {
      if (generation.current === ticket) append(prev => [...prev,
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

  function handleAppQuestion(text: string, tab: "cloud" | "local") {
    const answer = fitboxHelp(text, pathname, null, !!user?.isGuest, (tab === "cloud" ? cloudMessages : localMessages).at(-1)?.content);
    if (!answer) return false;
    const append = tab === "cloud" ? setCloudMessages : setLocalMessages;
    append(previous => [...previous,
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
    { label: "⚡ Bench 3x10", prompt: "Add bench press 3x10" },
    { label: "🔥 Macros (75kg Cut)", prompt: "Calculate macros for 75kg cutting" },
    { label: "💪 Dumbbell Chest", prompt: "Find chest exercises with dumbbells" },
    { label: "🍛 Soya vs Paneer", prompt: "How much protein in soya chunks and paneer?" },
    { label: "🎯 1RM 80kg x 6", prompt: "What is my 1rm for 80kg 6 reps" },
  ];

  // Cloud Coach Messages
  const [cloudMessages, setCloudMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Ask about training or food, or try 'Add bench 3x10'. An add command updates your workout.",
      localOnly: true,
    },
  ]);
  const [cloudInput, setCloudInput] = useState("");
  const [isCloudLoading, setIsCloudLoading] = useState(false);

  // Local Trainer Messages
  const [localMessages, setLocalMessages] = useState<Message[]>([
    { role: "assistant", content: "I use the FitBox exercise library on this device. Ask about form, warm-ups, exercises or food. Add commands update your workout." },
  ]);
  const [localInput, setLocalInput] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, cloudMessages, localMessages, activeTab]);

  useEffect(() => () => { generation.current++; readingRequest.current?.abort(); pending.current?.abort(); }, []);

  const sendCloudMessage = async (overridePrompt?: string) => {
    const content = (overridePrompt ?? cloudInput).trim();
    if (!content || pending.current || reading) return;
    if (handlePersonal(content, "cloud") || handleAppQuestion(content, "cloud")) {
      setCloudInput("");
      return;
    }
    const next: Message[] = [...cloudMessages, { role: "user", content }];
    const reply = (text: string, extra: Partial<Message> = {}) =>
      setCloudMessages([...next, { role: "assistant", content: text, ...extra }]);
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    setCloudInput("");
    setIsCloudLoading(true);
    let partial = "";
    try {
      const action = routeAgenticQuery(content, { onAddToWorkout: handleAddToWorkout });
      if (action) {
        if (action.toolExecution?.toolName === "add_to_workout") {
          next[next.length - 1].localOnly = true;
          reply(action.explanation, { toolExecution: action.toolExecution, localOnly: true });
          return;
        }
        reply(action.explanation, { toolExecution: action.toolExecution });
        return;
      }
      if (user?.isGuest) {
        reply("Local Trainer (guest mode)\n" + processLocalNLP(content, cloudMessages.filter(m => m.role === "user").at(-1)?.content), { localOnly: true });
        return;
      }
      reply("Thinking...", { isStreaming: true });
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        reply("Please sign in again to use Cloud Coach.", { localOnly: true });
        return;
      }
      const response = await fetch(supabaseUrl + "/functions/v1/fitness-chat", {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json", apikey: supabasePublishableKey, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ messages: recentTurns(next), page: publicPage(pathname) }),
      });
      if (!response.ok || !response.body) {
        const message = response.status === 429 ? "Cloud Coach is busy. Retry in a minute."
          : response.status === 401 ? "Please sign in again to use Cloud Coach."
          : "Cloud Coach is unavailable. Retry shortly or switch to Local Trainer.";
        reply(message, { localOnly: true });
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
      setIsCloudLoading(false);
    }
  };

  // Immediate Local NLP Execution
  const sendLocalMessage = () => {
    if (reading || !localInput.trim()) return;

    const userText = localInput.trim();
    if (handlePersonal(userText, "local") || handleAppQuestion(userText, "local")) {
      setLocalInput("");
      return;
    }
    const action = routeAgenticQuery(userText, { onAddToWorkout: handleAddToWorkout });
    const replyText = action?.explanation ?? processLocalNLP(userText, localMessages.filter(m => m.role === "user").at(-1)?.content);

    setLocalMessages((prev) => [
      ...prev,
      { role: "user", content: userText },
      { role: "assistant", content: replyText, toolExecution: action?.toolExecution },
    ]);
    setLocalInput("");
  };

  return (
    <>
      {/* Floating Toggle Button */}
      {!isOpen && (
        <Button
          onClick={() => setIsOpen(true)}
          aria-label="Open fitness coach"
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
          {/* Header & Tabs */}
          <div className="p-3 bg-muted/60 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-1 bg-background/80 p-1 rounded-xl border border-border/50">
              <button
                onClick={() => setActiveTab("cloud")}
                className={`flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                  activeTab === "cloud" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Cloud Coach
              </button>
              <button
                onClick={() => setActiveTab("local")}
                className={`flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                  activeTab === "local" ? "bg-accent text-accent-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                Local Trainer
              </button>
            </div>
            <Button variant="ghost" size="icon" aria-label="Close fitness coach" className="h-8 w-8" onClick={() => setIsOpen(false)}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          {user?.isGuest && activeTab === "cloud" && (
            <div className="px-3 py-2 bg-muted text-xs">
              Guest mode uses local tools and exercise tips. <Link to="/auth" className="underline text-blue-400">Sign in for live AI</Link>
            </div>
          )}
          {member && <div className="border-b px-3 py-2 text-xs">
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={enabled} disabled={isCloudLoading}
                onChange={e => changeConsent(e.target.checked)} />
              Personal insights
            </label>
            <p className="mt-1 text-muted-foreground">{enabled
              ? "On for this session. Results stay local unless you share a summary."
              : "Use my completed workouts, active session and saved split."}</p>
          </div>}
          {/* Chat Messages */}
          <div className="flex-1 min-h-0 p-3 overflow-y-auto space-y-3">
            {(activeTab === "cloud" ? cloudMessages : localMessages).map((msg, index) => (
              <div key={activeTab + index} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl p-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-none"
                      : "bg-muted text-foreground rounded-bl-none border border-border/50"
                  }`}
                >
                  {enabled && msg.result ? <PersonalResult result={msg.result} cloud={activeTab === "cloud"} /> :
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

          {/* Quick Action Chips for Cloud Coach */}
          {activeTab === "cloud" && (
            <div className="px-3 py-1.5 bg-muted/30 border-t border-border/40 overflow-x-auto flex items-center gap-1.5 scrollbar-none text-[10px]">
              <span className="font-semibold text-muted-foreground shrink-0 flex items-center gap-1">
                <Wrench className="w-3 h-3 text-primary" />
                <span>Try:</span>
              </span>
              {enabled && ["How has my bench press changed over the last month?", "Which exercises have I skipped this week?", "Build a 30-minute version of today's planned workout."].map((prompt,i) =>
                <button key={prompt} disabled={reading || isCloudLoading} onClick={() => sendCloudMessage(prompt)}
                  className="shrink-0 rounded-full border px-2 py-1 text-primary">{["Bench progress", "Missed exercises", "30 min plan"][i]}</button>)}
              {QUICK_ACTIONS.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => sendCloudMessage(action.prompt)}
                  disabled={isCloudLoading}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-background border border-border/70 hover:border-primary/60 hover:bg-primary/10 text-foreground transition-all"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}

          {/* Input Panel */}
          <div className="p-3 border-t border-border bg-card/80">
            {activeTab === "cloud" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendCloudMessage();
                }}
                className="flex items-center gap-2"
              >
                <Input
                  maxLength={4000}
                  value={cloudInput}
                  onChange={(e) => setCloudInput(e.target.value)}
                  placeholder="Ask Coach or type 'Add bench 3x10'"
                  className="text-xs bg-background"
                  disabled={isCloudLoading}
                />
                <Button aria-label="Send message" type="submit" size="icon" disabled={reading || isCloudLoading || !cloudInput.trim()}>
                  {isCloudLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendLocalMessage();
                }}
                className="flex items-center gap-2"
              >
                <Input
                  maxLength={4000}
                  value={localInput}
                  onChange={(e) => setLocalInput(e.target.value)}
                  placeholder="Ask Local Trainer about exercises..."
                  className="text-xs bg-background"
                />
                <Button aria-label="Send message" type="submit" size="icon" disabled={reading || !localInput.trim()}>
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            )}
          </div>
        </Card>
      )}
    </>
  );
};
