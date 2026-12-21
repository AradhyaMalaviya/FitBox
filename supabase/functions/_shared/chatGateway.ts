import { matchesFor } from "./coachLookup.ts";
import { privacyReply, sensitiveText } from "./chatPrivacy.ts";
import { publicGuide } from "./publicGuide.ts";

// Match a known route exactly. Never forward query strings, identifiers or arbitrary browser context.
export function referenceFor(page: unknown, question?: unknown) {
  const current = typeof page === "string" && /^\/[a-z/-]+$/.test(page)
    && publicGuide.split("\n").some(line => line.startsWith(page + " ")) ? page : "";
  const items = typeof question === "string" ? matchesFor(question) : [];
  const details = items.length ? "\nRelevant FitBox entries: " + JSON.stringify(items) : "";
  return publicGuide + details + (current ? "\nCurrent page: " + current : "");
}

// Emit only assistant text. Check complete lines, including credentials split across chunks.
export function checkedStream() {
  let buffer = "";
  let pending = "";
  let full = "";
  const packet = (text: string) => "data: " + JSON.stringify({choices:[{delta:{content:text}}]}) + "\n\n";
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        const event = data === "[DONE]" ? null : JSON.parse(data);
        const choice = event?.choices?.[0];
        if (event?.error || (choice?.finish_reason && choice.finish_reason !== "stop")) {
          controller.error(new Error("Incomplete response"));
          return;
        }
        const delta = choice?.delta?.content;
        if (typeof delta === "string") pending += delta;
        const end = data === "[DONE]" || choice?.finish_reason === "stop";
        if (end || pending.includes("\n")) {
          const cut = end ? pending.length : pending.lastIndexOf("\n") + 1;
          const batch = pending.slice(0,cut);
          pending = pending.slice(cut);
          full += batch;
          if (sensitiveText(full)) {
            controller.enqueue(packet(privacyReply) + "data: [DONE]\n\n");
            controller.terminate();
            return;
          }
          if (batch) controller.enqueue(packet(batch));
        }
        if (end) {
          controller.enqueue("data: [DONE]\n\n");
          controller.terminate();
          return;
        }
      }
    },
  });
}
