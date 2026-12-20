import { ChatText } from "@/components/chat/ChatText";
import { useLocation } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { recentTurns } from "@/lib/ai/chatSupport";
import { Send, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import { fitboxHelp, publicPage } from "@/lib/ai/fitboxHelp";
import { privacyReply, sensitiveText } from "../../supabase/functions/_shared/chatPrivacy";
import { useAuth } from "@/contexts/AuthContext";
import { coachIntent } from "@/lib/ai/personalCoach";

type Message = { role: "user" | "assistant"; content: string; localOnly?: boolean };

const WELCOME_MESSAGE =
  "Ask me how to use FitBox, what this page does or how to find your workouts. Keep passwords and contact details out of chat.";

export const ProjectAssistantChat = () => {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const inGymBuddy = pathname.startsWith("/gymbuddy");
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: WELCOME_MESSAGE }]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const CHAT_URL = `${supabaseUrl}/functions/v1/project-assistant`;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || pending.current) return;
    const question = input.trim();
    const local = !sensitiveText(question) && coachIntent(question)
      ? "I only explain FitBox. For your own records, open the fitness coach and turn on Personal insights."
      : fitboxHelp(question, pathname, null, !!user?.isGuest, messages.at(-1)?.content);
    if (local) {
      setInput("");
      setMessages(prev => [...prev,
        { role: "user", content: sensitiveText(question) ? "[Private request hidden]" : question, localOnly: true },
        { role: "assistant", content: local, localOnly: true },
      ]);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 35000);

    const userMsg: Message = { role: "user", content: input.trim() };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setIsLoading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: supabasePublishableKey,
      };

      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const resp = await fetch(CHAT_URL, {
        method: "POST", signal: controller.signal,
        headers,
        body: JSON.stringify({
          messages: recentTurns(nextMessages),
          page: publicPage(pathname),
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (resp.status === 429) {
        setMessages([...nextMessages, { role: "assistant", content: "I'm busy right now. Please retry in a minute.", localOnly: true }]);
        return;
      }
      if (!resp.ok || typeof data.reply !== "string" || !data.reply.trim()) throw new Error("No reply");
      setMessages([...nextMessages, { role: "assistant", content: sensitiveText(data.reply) ? privacyReply : data.reply.trim() }]);
    } catch {
      setMessages([...nextMessages, { role: "assistant", content: "I couldn't reach Project Assistant. Please try again.", localOnly: true }]);
      setInput(userMsg.content);
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) {
    return (
      <Button
        onClick={() => setIsOpen(true)}
        className={inGymBuddy
          ? "fixed top-2 right-28 sm:right-auto sm:left-36 2xl:left-6 2xl:bottom-6 2xl:top-auto z-50 h-10 w-10 rounded-full bg-secondary/10 hover:bg-secondary/20 [&_span]:text-base"
          : "fixed bottom-24 md:bottom-6 left-6 rounded-full w-16 h-16 shadow-lg bg-secondary hover:bg-secondary/90 z-50"}
        size="icon"
        aria-label="Open project assistant"
      >
        <span className="text-2xl">🛠️</span>
      </Button>
    );
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]" onClick={() => setIsOpen(false)} />
      <Card className="fixed bottom-24 md:bottom-6 left-6 w-[calc(100vw_-_3rem)] sm:w-96 h-[min(500px,calc(100dvh_-_8rem))] flex flex-col shadow-2xl border-2 border-secondary/50 bg-background z-[70]">
        <div className="flex items-center justify-between p-4 border-b border-border bg-secondary text-secondary-foreground">
          <h3 className="font-semibold">Project Assistant</h3>
          <Button aria-label="Close project assistant" variant="ghost" size="icon" onClick={() => setIsOpen(false)} className="hover:bg-secondary-foreground/20 text-secondary-foreground">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-card">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[90%] break-words rounded-lg p-3 shadow-md ${
                  msg.role === "user"
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-background border-2 border-border text-foreground"
                }`}
              >
                {msg.role === "assistant" ? <ChatText text={msg.content} /> : msg.content}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-background border-2 border-border text-foreground rounded-lg p-3 shadow-md flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-secondary" />
                <span className="text-sm text-muted-foreground">Thinking...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 border-t border-border bg-background">
          <div className="flex gap-2">
            <Input
              maxLength={4000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about FitBox or its codebase..."
              disabled={isLoading}
              className="flex-1 bg-card border-border"
            />
            <Button aria-label="Send project question" onClick={sendMessage} disabled={isLoading || !input.trim()} size="icon" className="bg-secondary hover:bg-secondary/90">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
};
