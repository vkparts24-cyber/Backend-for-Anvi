import { jsonError, authorized } from "../lib/shared.js";

export const config = {
  api: { bodyParser: false, responseLimit: "1mb" }
};

function readRaw(req, maxBytes = 220000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Audio too large; keep utterances under about 6 seconds."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function pcmToWav(pcm, sampleRate = 16000) {
  const wav = Buffer.alloc(44 + pcm.length);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + pcm.length, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return wav;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return jsonError(res, 405, "POST only");
  if (!authorized(req)) return jsonError(res, 401, "Invalid device token");
  if (!process.env.GROQ_API_KEY) return jsonError(res, 503, "GROQ_API_KEY is not configured");

  try {
    const pcm = await readRaw(req);
    if (pcm.length < 4000 || pcm.length % 2 !== 0) return jsonError(res, 400, "Audio payload is empty or invalid PCM16");
    const wav = pcmToWav(pcm);

    const form = new FormData();
    form.append("file", new Blob([wav], { type: "audio/wav" }), "anvi-input.wav");
    form.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo");
    form.append("response_format", "json");

    const upstream = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: form
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return jsonError(res, upstream.status, payload.error?.message || "Groq transcription failed");
    }

    return res.status(200).json({ text: String(payload.text || "").trim() });
  } catch (error) {
    return jsonError(res, 500, error.message || "Transcription error");
  }
}
