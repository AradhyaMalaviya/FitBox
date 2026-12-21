import { checkRateLimit } from "../_shared/chatQuota.ts";
import { privacyPolicy, privacyReply, sensitiveText } from "../_shared/chatPrivacy.ts";
import { referenceFor } from "../_shared/chatGateway.ts";

// @ts-expect-error - Deno globals are not configured in the host Vite project's tsconfig
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const Deno: any;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = Deno.env.get("PROJECT_ASSISTANT_MODEL") || "gemini-3.1-flash-lite";
const MAX_TURNS = 20;
const MAX_REQUEST_SIZE = 50 * 1024; // 50KB

type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const limited = await checkRateLimit(req, "project-assistant", corsHeaders,
      Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (limited) return limited;

    const rawBody = await req.text();
    if (rawBody.length > MAX_REQUEST_SIZE) {
      return new Response(JSON.stringify({ error: "Request payload too large" }), {
        status: 413,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let parsedBody;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON payload" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { messages, page } = parsedBody ?? {};
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");

    if (!GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not configured");
      return new Response(
        JSON.stringify({ error: "FitBox Assistant is temporarily unavailable." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    
    if (messages.length > 100) {
      return new Response(JSON.stringify({ error: "Too many messages in history" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemText = `${privacyPolicy}
You are FitBox Assistant answering a product or code question. Answer the actual question in the user's language.
Give screen names and steps for product questions. Only cite files from the public guide for code questions.
Ask for clarification when the guide does not support the requested detail. Do not assume an action succeeded.
Write like a calm gym coach in simple everyday English unless the user chooses another language. Start with the answer. Explain unfamiliar terms in a few words. Give one useful next step. Ask at most one short question if needed. Avoid hype, filler and repeated greetings.
Never invent FitBox features, exercise entries or personal results. Distinguish general advice from what FitBox lists. Never claim to see the user's form.
Use recent turns for follow-ups. Keep answers concise.
Public guide:
${referenceFor(page, messages.at(-1)?.content)}`;

    // Keep the prompt small: last N turns, drop old system messages from client.
    const turns: ChatMessage[] = messages
      .filter((m: ChatMessage) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
      .slice(-MAX_TURNS);

    // Gemini requires the first turn to be from the user
    while (turns.length > 0 && turns[0].role !== "user") {
      turns.shift();
    }

    if (turns.length === 0) {
      return new Response(JSON.stringify({ error: "A user message is required to start the conversation." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (turns.some(m => sensitiveText(m.content))) {
      return new Response(JSON.stringify({ reply: privacyReply }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const contents = turns.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.slice(0, 4000) }],
    }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
      }),
    });

    if (!response.ok) {
      console.error("Gemini request failed", MODEL, response.status);
      return new Response(JSON.stringify({ error: response.status === 429
        ? "FitBox Assistant is busy. Try again shortly."
        : "FitBox Assistant is temporarily unavailable." }), {
        status: response.status === 429 ? 429 : 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts.map((p: { text?: string }) => p.text ?? "").join("").trim()
      : "";

    if (!reply) {
      const blockReason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason ?? "empty";
      console.error("Gemini empty reply:", blockReason);
      return new Response(JSON.stringify({ error: "AI returned an empty response. Try rephrasing." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ reply: sensitiveText(reply) ? privacyReply : reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    console.error("Project Assistant request failed");
    return new Response(
      JSON.stringify({ error: "An error occurred processing your request. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
