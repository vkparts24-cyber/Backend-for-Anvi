export function authorized(req) {
  const expected = process.env.ANVI_DEVICE_TOKEN;
  if (!expected) return false;
  const header = req.headers["x-anvi-token"];
  const query = req.query?.token;
  const supplied = header || query;
  return typeof supplied === "string" && supplied.length === expected.length &&
    timingSafeEqual(supplied, expected);
}

function timingSafeEqual(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function jsonError(res, status, message) {
  return res.status(status).json({ error: message });
}
