type Turn = { role: "user" | "assistant"; content: string; localOnly?: boolean };

// Stay below both functions' request limits even after a long chat.
export function recentTurns(messages: Turn[]) {
  const result: Turn[] = [];
  let budget = 14000;
  for (const msg of messages.slice(-20).reverse()) {
    if (msg.localOnly || !msg.content.trim()) continue;
    const content = msg.content.slice(0, 4000);
    budget -= JSON.stringify(content).length;
    if (budget < 0 && result.length) break;
    result.unshift({ role: msg.role, content });
  }
  while (result[0]?.role === "assistant") result.shift();
  return result;
}

// Handle network chunks split inside a character or a JSON line.
export async function readCoachStream(body: ReadableStream<Uint8Array>, update: (text: string) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let finished = false;
  try {
    while (!finished) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        if (data === "[DONE]") { finished = true; break; }
        const packet = JSON.parse(data);
        if (packet.error) throw new Error("Stream error");
        const choice = packet.choices?.[0];
        const text = choice?.delta?.content;
        if (typeof text === "string" && text) {
          answer += text;
          update(answer);
        }
        if (choice?.finish_reason === "stop") finished = true;
        else if (choice?.finish_reason) throw new Error("Incomplete reply");
      }
      if (done) break;
    }
    if (!answer.trim() || !finished) throw new Error("Incomplete reply");
    return answer;
  } finally {
    await reader.cancel().catch(() => {});
  }
}


const titles: Record<string,string> = {
  "/auth":"Sign in", "/dashboard":"Muscle map", "/workout/active":"Workout tracker", "/history":"Workout history",
  "/workouts":"Workout library", "/routines":"Routine library", "/exercises":"Exercise library",
  "/nutrition/roadmap":"Meal plan", "/nutrition/questionnaire":"Nutrition questionnaire",
  "/gymbuddy/discover":"Find a partner", "/gymbuddy/matches":"GymBuddy matches", "/gymbuddy/settings":"GymBuddy settings",
  "/gymbuddy/setup":"GymBuddy profile", "/workout-builder":"Workout builder", "/split-builder":"Split planner",
};

export function destination(path:string) {
  if (path.startsWith("/exercise/")) return "View exercise";
  if (path.startsWith("/articles/")) return "Read article";
  if (path.startsWith("/workouts?")) return "View this workout";
  if (path.startsWith("/routines?")) {
    const day = new URLSearchParams(path.split("?")[1]).get("day");
    return day ? "View " + day + " in routine" : "View this routine";
  }
  return titles[path] ?? "Open " + path.slice(1).replace(/[-/]/g," ");
}
