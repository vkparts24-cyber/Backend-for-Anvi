export default function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const required = ["GROQ_API_KEY", "FISH_API_KEY", "FISH_VOICE_ID", "ANVI_DEVICE_TOKEN"];
  const missing = required.filter((key) => !process.env[key]);
  return res.status(missing.length ? 503 : 200).json({
    ok: missing.length === 0,
    service: "Anvi backend",
    missing
  });
}
