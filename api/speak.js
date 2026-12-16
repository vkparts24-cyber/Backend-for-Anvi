import { authorized, jsonError } from "../lib/shared.js";

const emotionTag = {
  neutral: "calm",
  happy: "Excited",
  angry: "angry",
  surprised: "Surprised",
  sad: "Sad",
  playful: "playful",
  laughing: "chuckle",
  caring: "gentle",
  serious: "serious",
  thinking: "thoughtful"
};

export default async function handler(req, res) {
  if (req.method !== "GET") return jsonError(res, 405, "GET only");
  if (!authorized(req)) return jsonError(res, 401, "Invalid device token");
  if (!process.env.FISH_API_KEY || !process.env.FISH_VOICE_ID) {
    return jsonError(res, 503, "Fish Audio environment variables are missing");
  }

  const text = String(req.query?.text || "").trim().slice(0, 450);
  const emotion = String(req.query?.emotion || "neutral").toLowerCase();
  if (!text) return jsonError(res, 400, "Missing text");

  const tag = emotionTag[emotion] || "calm";
  const upstream = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.FISH_API_KEY}`,
      "Content-Type": "application/json",
      model: process.env.FISH_MODEL || "s3-pro-free"
    },
    body: JSON.stringify({
      text: `[${tag}] ${text}`,
      reference_id: process.env.FISH_VOICE_ID,
      format: "mp3"
    })
  });

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return jsonError(res, upstream.status, detail.slice(0, 500) || "Fish Audio TTS failed");
  }

  const audio = Buffer.from(await upstream.arrayBuffer());
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Content-Length", String(audio.length));
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(audio);
}
