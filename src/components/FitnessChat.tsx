import { calendarAnswer, historyWindow, coachIntent, needsHistory, personalAnswer, type Answer } from "@/lib/ai/personalCoach";
import { PersonalResult } from "@/components/chat/PersonalResult";
import { useLibrary } from "@/lib/services/workoutRoutineService";
import { fetchAccountHistory, fetchTrainingDates } from "@/hooks/useWorkoutHistory";
import { ChatText } from "@/components/chat/ChatText";
import { recentTurns, readCoachStream, destination } from "@/lib/ai/chatSupport";
import { processLocalNLP } from "@/lib/ai/trainer";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useLocation } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { suggestNames, resolveMovement } from "../../supabase/functions/_shared/coachLookup";
import * as Dialog from "@radix-ui/react-dialog";
import { CoachWelcome } from "@/components/chat/CoachWelcome";
import { guideConversation, type GuidedReply } from "@/lib/ai/coachConversation";
import { Sparkles, Send, X, ArrowDown, ArrowUpRight, Maximize2, Minimize2, Square, Plus } from "lucide-react";
import { fitboxHelp, publicPage } from "@/lib/ai/fitboxHelp";
import { privacyReply, sensitiveText } from "../../supabase/functions/_shared/chatPrivacy";
import { supabase } from "@/integrations/supabase/client";
import { supabaseUrl, supabasePublishableKey } from "@/lib/env";
import { useWorkout } from "@/contexts/WorkoutContext";
import { routeAgenticQuery } from "@/lib/ai/toolCallingRouter";
import type { ToolCallExecution } from "@/lib/ai/fitnessAgentTools";
import { AgentToolResultCard } from "@/components/chat/AgentToolResultCard";

type Message = GuidedReply & {
  role: "user" | "assistant";
  retry?: string;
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
        (activeWorkout?.exercises.length === 1 ? resolveMovement(activeWorkout.exercises[0].exerciseName,activeWorkout.exercises[0].exerciseId)?.id : undefined);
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
    const answer = fitboxHelp(text, pathname, null, !!user?.isGuest, messages.at(-1)?.path ?? messages.at(-1)?.content);
    if (!answer) return false;
    setMessages(previous => [...previous,
      { role: "user", content: sensitiveText(text) ? "[Private request hidden]" : text, localOnly: true },
      { role: "assistant", suggestions: answer.includes("/gymbuddy/discover") ? ["How do I message them?", "How do I hide my profile?"] : undefined, content: answer.replace(/\nOpen \/[a-z/-]+$/, ""), localOnly: true,
        path: publicPage(answer.match(/\nOpen (\/[a-z/-]+)$/)?.[1] ?? "") },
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

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const busy = reading || loading;
  const [expanded, setExpanded] = useState(false);
  const [away, setAway] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const follow = useRef(true);

  function stop() {
    generation.current++;
    readingRequest.current?.abort();
    pending.current?.abort();
    pending.current = null;
    if (reading) setMessages(rows => [...rows,{ role:"assistant", localOnly:true, personal:true, content:"Stopped checking your workouts.", retry:rows.at(-1)?.content }]);
    setReading(false);
    setLoading(false);
    setMessages(rows => rows.map(row => row.isStreaming ? {
      role: "assistant", localOnly: true, retry: rows.at(-2)?.content, project:row.project,
      content: row.content === "Thinking..." ? "Reply stopped." : row.content + "\n\nReply stopped."
    } : row));
  }

  function close() {
    setIsOpen(false);
    setConfirmClear(false);
  }
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!isOpen || !viewport) return;
    function resize() {
      panel.current?.style.setProperty("--chat-height", viewport!.height + "px");
      panel.current?.style.setProperty("--chat-top", viewport!.offsetTop + "px");
    }
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [isOpen]);

  // Keep the beginning of a long answer visible. Never pull the reader down mid-scroll.
  useEffect(() => {
    const el = feed.current;
    if (!isOpen || !follow.current || !el || !messages.length) return;
    const row = el.lastElementChild as HTMLElement | null;
    el.scrollTop = row ? Math.min(el.scrollHeight - el.clientHeight, row.offsetTop - 12) : el.scrollHeight;
  }, [isOpen, messages, expanded, reading]);
  useEffect(() => {
    if (!isOpen || !field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = field.current.scrollHeight + "px";
  }, [input, isOpen, expanded]);

  useEffect(() => () => { generation.current++; readingRequest.current?.abort(); pending.current?.abort(); }, []);

  const sendMessage = async (overridePrompt?: string) => {
    const content = (overridePrompt ?? input).trim();
    if (!content || pending.current || reading) return;
    follow.current = true;
    setAway(false);
    if (!overridePrompt) setInput("");
    setConfirmClear(false);
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus();
    const latest = messages.at(-1);
    const topic = latest?.topic ?? (pathname.startsWith("/exercise/") ? pathname : undefined);
    const lookup = guideConversation(content, topic, latest?.plan, latest?.schedule);
    if (lookup) {
      setMessages(rows => [...rows, {role:"user", content:sensitiveText(content) ? "[Private request hidden]" : content, localOnly:true}, {role:"assistant", ...lookup, localOnly:true}]);
      return;
    }
    if (handlePersonal(content) || handleAppQuestion(content)) {
      return;
    }
    const previous = latest;
    const project = /\b(fitbox|gymbuddy|codebase|source code|repository|architecture|supabase|database|framework|implementation|implemented|tech stack|react components?|frontend|backend|this project|this app|app features)\b/i.test(content)
      || (!!previous?.project && /^(and |what about |where |why |how does |can it |which file|explain that)/i.test(content));
    const retrying = previous?.retry === content && messages.at(-2)?.content === content;
    const history = retrying ? messages.slice(0,-2) : messages;
    const next: Message[] = [...history, { role: "user", content, project }];
    const reply = (text: string, extra: Partial<Message> = {}) =>
      pending.current === controller && setMessages([...next, { role: "assistant", content: text, project, ...extra }]);
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    setLoading(true);
    let partial = "";
    try {
      const action = !project && routeAgenticQuery(content, { onAddToWorkout: handleAddToWorkout });
      if (action) {
        next[next.length - 1].localOnly = true;
        const added = action.toolExecution?.toolName === "add_to_workout" && action.toolExecution.result.exercise;
        reply(action.explanation, { toolExecution: action.toolExecution, localOnly: true,
          ...(added ? {topic:"/exercise/"+added.id, suggestions:["Show steps","How do I save my workout?"]} : {}) });
        return;
      }
      const localLookup = /\b(warm[ -]?up|how (?:do i|to) (?:perform|do)|form cues|(?:leg|chest|arm|back|shoulder|core) exercises)\b/i.test(content)
        || (previous?.localOnly && !previous.personal && /^what about (dumbbells?|cables?|bodyweight)/i.test(content));
      if (!project && (user?.isGuest || localLookup || !navigator.onLine)) {
        const prior = messages.filter(m => m.role === "user" && !m.personal && !m.project).at(-1)?.content;
        const answer = processLocalNLP(content, prior);
        if (user?.isGuest || !navigator.onLine || !answer.startsWith("I can look up exercises")) {
          next[next.length - 1].localOnly = true;
          reply(answer, { localOnly: true, suggestions:answer.startsWith("I can look up") ? ["Plan a session","Check my form","What can FitBox do?"] : undefined });
          return;
        }
      }
      reply("Thinking...", { isStreaming: true });
      const { data: { session } } = await supabase.auth.getSession();
      if (controller.signal.aborted || pending.current !== controller) throw new Error("Request stopped");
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
        reply(message, { localOnly: true, retry: content });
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
      reply((partial ? partial + "\n\nReply interrupted. " : "") + "I couldn't finish that request. Please try again.", { localOnly: true, retry: content });
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  };

  const [confirmClear, setConfirmClear] = useState(false);
  const names = !busy && !sensitiveText(input) ? suggestNames(input) : [];
  const shortcuts = enabled
    ? [["Bench progress","How has my bench press changed over the last month?"],["Missed exercises","Which exercises have I skipped this week?"],["30 min plan","Build a 30-minute version of today's planned workout."]]
    : [["Workouts","Show workouts"],["Form","Check my form"],["Warm-up","How do I warm up for legs?"],["Food","How much protein in soya chunks and paneer?"],["Help","What can I do here?"]];

  return (
    <Dialog.Root open={isOpen} onOpenChange={value => { setIsOpen(value); setConfirmClear(false); }}>
      <Dialog.Trigger asChild>
        <Button aria-label="Open FitBox Assistant" title="Ask FitBox"
          className={inGymBuddy || /^\/(exercises?|generator|workout-generator|workout-builder|split-builder|workouts|routines)(\/|$)/.test(pathname)
            ? "fixed top-2 right-16 sm:right-auto sm:left-48 2xl:left-auto 2xl:right-6 2xl:bottom-6 2xl:top-auto z-50 h-10 w-10 rounded-full bg-primary/15 text-blue-400 hover:bg-primary/30"
            : "fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 rounded-full w-14 h-14 p-0 bg-blue-500 text-white hover:bg-blue-600 shadow-xl border border-blue-300/40"}>
          <Sparkles className="w-6 h-6" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[64] bg-black/35 motion-safe:animate-in motion-safe:fade-in"/>
        <Dialog.Content ref={panel} aria-describedby={undefined}
          onOpenAutoFocus={event => {
            event.preventDefault();
            if (window.matchMedia("(pointer: fine)").matches) field.current?.focus();
            else panel.current?.focus();
          }}
          className={"fixed inset-x-0 top-[var(--chat-top,0px)] h-[var(--chat-height,100dvh)] sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[calc(100vw-2.5rem)] z-[65] flex flex-col bg-card border border-white/10 shadow-2xl sm:rounded-3xl overflow-hidden focus:outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-200 motion-reduce:transition-none " +
            (expanded ? "sm:max-w-2xl sm:h-[calc(100dvh-2.5rem)]" : "sm:max-w-[440px] sm:h-[min(720px,calc(100dvh-2.5rem))]")}>
          <header className="flex shrink-0 items-center gap-1 bg-gradient-to-r from-blue-500/15 via-blue-500/5 to-card border-b pl-4 pr-2 py-3 pt-[max(.75rem,env(safe-area-inset-top))]">
            <span className="rounded-xl bg-blue-500 text-white p-2.5 mr-2"><Sparkles size={19}/></span>
            <div className="flex-1">
              <Dialog.Title className="text-sm font-semibold">FitBox Assistant</Dialog.Title>
              <p className="text-xs text-slate-400">{member ? "Training and app help" : "Guest · On-device coaching"}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="New chat" title="New chat" disabled={!messages.length && !input}
              onClick={() => setConfirmClear(v=>!v)}><Plus size={19}/></Button>
            <Button className="hidden sm:inline-flex" variant="ghost" size="icon" aria-label={expanded ? "Collapse chat" : "Expand chat"}
              onClick={() => setExpanded(v => !v)}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</Button>
            <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close FitBox Assistant"><X size={19}/></Button></Dialog.Close>
          </header>
          {confirmClear && <div className="flex items-center gap-2 p-2 pl-4 border-b bg-muted text-xs">
            <span className="flex-1">Clear this conversation and draft?</span>
            <Button size="sm" variant="ghost" onClick={()=>setConfirmClear(false)}>Cancel</Button>
            <Button size="sm" onClick={()=>{stop(); setMessages([]); setInput(""); setAway(false); setConfirmClear(false); follow.current=true; field.current?.focus();}}>Clear chat</Button>
          </div>}
          {user?.isGuest && <p className="px-3 py-2 text-xs text-slate-300 border-b">
            App help can go online. <Link to="/auth" onClick={close} className="text-blue-300 underline underline-offset-2">Sign in for insights.</Link>
          </p>}
          {member && <div className="border-b px-4 py-2 text-xs">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-blue-500" checked={enabled} disabled={loading} onChange={e => changeConsent(e.target.checked)} />
              Personal insights
            </label>
            <p className="mt-1 text-muted-foreground">{enabled
              ? "On for this session. Results stay local unless you share a summary."
              : "Use my workout history, active session and saved split."}</p>
          </div>}
          <div className="relative flex-1 min-h-0">
            <div ref={feed} role="log" aria-label="Conversation" aria-busy={busy}
              onClick={e=>{ if ((e.target as Element).closest("a")) close(); }}
              onScroll={({currentTarget: el}) => {
                follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
                setAway(!follow.current);
              }}
              className="h-full px-4 py-4 sm:px-5 overflow-y-auto overscroll-contain space-y-4">
              {!messages.length && <CoachWelcome ask={sendMessage} pathname={pathname}/>}
              {messages.map((msg, index) => (
                <div key={index + "-" + Boolean(msg.personal)} className={"flex flex-col gap-2 " + (msg.role === "user" ? "items-end" : "items-start")}>
                  <div className={"max-w-full rounded-2xl text-sm leading-relaxed [overflow-wrap:anywhere] " +
                    (msg.role === "user" ? "bg-blue-600 text-white px-3.5 py-2.5 rounded-br-sm" : "w-full")}>
                    {msg.role==="assistant" && !msg.result && <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-blue-300"><Sparkles size={13}/>{msg.personal ? "Personal insights" : msg.project ? "FitBox help" : msg.localOnly ? "On this device" : "Online coach"}</p>}
                    {enabled && msg.result ? <PersonalResult result={msg.result} cloud /> :
                      msg.isStreaming && msg.content === "Thinking..." ? <span className="motion-safe:animate-pulse">Thinking…</span> :
                      msg.role === "assistant" ? <ChatText text={msg.content} /> :
                      <p className="whitespace-pre-wrap">{msg.content}</p>}
                    {msg.path && <Link to={msg.path} className="inline-flex items-center gap-1 text-blue-300 hover:underline font-medium mt-2 py-1">
                      {destination(msg.path)}<ArrowUpRight size={14}/></Link>}
                  </div>
                  {msg.draft && index===messages.length-1 && !input && <button className="flex items-center gap-1.5 text-sm font-medium text-blue-300 hover:underline py-1"
                    onClick={() => { setInput(msg.draft!); field.current?.focus(); }}>
                    <Plus size={15}/>Draft workout entry
                  </button>}
                  {msg.toolExecution && <div className="w-full"><AgentToolResultCard execution={msg.toolExecution} /></div>}
                  {msg.retry && index === messages.length - 1 && <button className="underline text-sm" onClick={() => sendMessage(msg.retry)}>Try again</button>}
                  {msg.suggestions && index === messages.length - 1 && <div className="flex flex-wrap gap-2">
                    {msg.suggestions.map(prompt => <button key={prompt} onClick={() => sendMessage(prompt)}
                      className="rounded-xl border border-blue-400/30 bg-blue-400/5 text-blue-200 px-3 py-2 text-left text-[13px] leading-5 font-medium hover:bg-blue-400/15 transition-colors">{prompt}</button>)}
                  </div>}
                </div>
              ))}
              {reading && <p role="status" className="text-sm">Checking your workouts…</p>}
            </div>
            {away && <Button size="icon" aria-label="Jump to latest" className="absolute bottom-2 right-4 rounded-full shadow-lg"
              onClick={() => { if(feed.current) feed.current.scrollTop = feed.current.scrollHeight; }}><ArrowDown size={16}/></Button>}
          </div>
          <div className="shrink-0 border-t pb-[max(.75rem,env(safe-area-inset-bottom))]">
            <div className="flex gap-1.5 overflow-x-auto px-3 pt-2 [scrollbar-width:thin]">
              {(names.length ? names.map(name=>[name,name]) : shortcuts)
                .map(([label,prompt]) => <button key={label} disabled={busy} className="shrink-0 rounded-full bg-muted px-2 min-[370px]:px-3 py-2 text-xs hover:bg-primary/15" onClick={() => {
                  if(names.length) setInput("");
                  sendMessage(prompt);
                }}>{label}</button>)}
            </div>
            <form onSubmit={e => {e.preventDefault(); sendMessage();}}
              className="flex items-end gap-2 mx-3 mt-2 p-1.5 bg-background border border-white/15 rounded-2xl focus-within:ring-2 ring-blue-400/60">
              <textarea ref={field} rows={1} maxLength={4000} value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendMessage(); } }}
                aria-label="Message FitBox" placeholder="Ask FitBox…" className="resize-none bg-transparent min-w-0 flex-1 max-h-[min(7rem,20dvh)] p-2 outline-none text-base sm:text-sm"/>
              {busy ? <Button key="stop" type="button" size="icon" aria-label="Stop reply" onClick={stop}><Square size={15}/></Button> :
                <Button key="send" aria-label="Send message" type="submit" size="icon" className="rounded-xl bg-blue-500 text-white" disabled={!input.trim()}><Send size={17}/></Button>}
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
