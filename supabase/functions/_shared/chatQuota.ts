type Assistant = "fitness-chat" | "project-assistant";

export async function checkRateLimit(
  req: Request, assistant: Assistant, cors: Record<string, string>,
  url: string, serviceKey: string,
): Promise<Response | null> {
  const reject = (status: number, error: string) => Response.json({ error }, {
    status, headers: { ...cors, ...(status === 429 ? { "Retry-After": "60" } : {}) },
  });
  if (req.method !== "POST") return reject(405, "POST required.");
  try {
    if (!url || !serviceKey) throw new Error();
    const authorization = req.headers.get("authorization");
    let member: string | undefined;
    if (authorization) {
      const auth = await fetch(url + "/auth/v1/user", {
        headers: { apikey: serviceKey, Authorization: authorization },
        signal: AbortSignal.timeout(5000),
      });
      if (auth.status >= 500) throw new Error();
      if (!auth.ok) return reject(401, "Please sign in again.");
      member = (await auth.json()).id;
      if (!member) return reject(401, "Please sign in again.");
    }
    if (!member && assistant === "fitness-chat") return reject(401, "Sign in for online coaching.");

    // Use a single gateway address, never the entire forwarding chain.
    const ip = req.headers.get("cf-connecting-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
    const bytes = new TextEncoder().encode(serviceKey + "/" + (member ?? ip));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const subject = (member ? "member:" : "guest:") +
      Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
    const result = await fetch(url + "/rest/v1/rpc/consume_chat_request", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_assistant: assistant, p_subject: subject }),
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw new Error();
    const allowed = await result.json();
    if (allowed === false) return reject(429, "Too many requests. Retry in a minute.");
    if (allowed !== true) throw new Error();
    return null;
  } catch {
    return reject(503, "Chat is temporarily unavailable. Try again shortly.");
  }
}
