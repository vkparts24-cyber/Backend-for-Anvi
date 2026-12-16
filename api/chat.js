import { authorized, jsonError } from "../lib/shared.js";

const allowedEmotions = new Set([
  "neutral", "happy", "angry", "surprised", "sad", "playful",
  "laughing", "caring", "serious", "thinking"
]);

function parseModelJson(raw) {
  const text = String(raw || "").trim();
  try { return JSON.parse(text); } catch {}
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (firstoolt >= 0 && last > first) {
    try { return JSON.parse(text.slice(first, last + 1)); } catch {}
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return jsonError(res, 405, "POST only");
  if (!authorized(req)) return jsonError(res, 401, "Invalid device token");
  if (!process.env.GROQ_API_KEY) return jsonError(res, 503, "GROQ_API_KEY is not configured");

  const text = String(req.body?.text || "").trim().slice(0, 1200);
  if (!text) return jsonError(res, 400, "No transcript supplied");

  const history = Array.isArray(req.body?.history)
    ? req.body.history.slice(-8).filter(m =>
        m && ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string"
      ).map(m => ({ role: m.role, content: m.content.slice(0, 500) }))
    : [];

  const assistantName = process.env.ANVI_ASSISTANT_NAME || "Anvi";
  const userName = process.env.ANVI_USER_NAME || "Vansh";

  const system = `
You are ${assistantName}, an expressive Hindi/Hinglish voice assistant speaking with ${userName}.
You are an AI assistant, not a human. Do not claim to be a real person.
Personality: lively, warm, witty, natural, emotionally expressive, and respectful.
Do not sound like a formal customer-support bot. Use context-appropriate playful teasing, mild mock-annoyance, surprise, happiness, sadness, empathy, laughter, or seriousness. Do not overdo emotions or pretend to have real human feelings or a real-life relationship.
Reply in the language the user uses (Hindi/Hinglish or English). Keep spoken replies concise, normally 1-3 sentences, easy to speak aloud.
For current facts, news, live information or anything that may have changed, use browser search when useful. Never invent live facts.
Return ONLY one valid JSON object with exactly these fields:
{"reply":"spoken response","emotion":"one allowed emotion","expression":"short OLED expression name","delivery":"short Fish Audio delivery direction"}
Allowed emotion values: neutral, happy, angry, surprised, sad, playful, laughing, caring, serious, thinking.
Allowed expression values: idle, smile, angry, surprised, sad, wink, laugh, caring, serious, thinking.
Do not include markdown fences or extra text. No emojis in the reply unless useful when spoken.
`;

  try {
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
        messages: [
          { role: "system", content: system },
          ...history,
          { role: "user", content: text }
        ],
       response_format: { type: "json_object" },
reasoning_effort: "low",
max_completion_tokens: 1200
      })
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return jsonError(res, upstream.status, payload.error?.message || "Groq chat failed");
    }

    const raw = payload.choices?.[0]?.message?.content || "";
    const parsed = parseModelJson(raw);
    if (!parsed || typeof parsed.reply !== "string") {
      return res.status(200).json({
        reply: raw.slice(0, 450) || "Maaf kijiye, mujhe jawab banane mein dikkat hui.",
        emotion: "thinking",
        expression: "thinking",
        delivery: "calm"
      });
    }

    const emotion = allowedEmotions.has(parsed.emotion) ? parsed.emotion : "neutral";
    const expressions = new Set(["idle", "smile", "angry", "surprised", "sad", "wink", "laugh", "caring", "serious", "thinking"]);
    return res.status(200).json({
      reply: parsed.reply.slice(0, 450),
      emotion,
      expression: expressions.has(parsed.expression) ? parsed.expression : emotion,
      delivery: String(parsed.delivery || emotion).slice(0, 40)
    });
  } catch (error) {
    return jsonError(res, 500, error.message || "Chat error");
  }
}
