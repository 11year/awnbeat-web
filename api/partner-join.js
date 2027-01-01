const { savePartnerIntake } = require("./_partner-intake");

const host = "partners.awnbeat.com";
const messages = {
  200: "Thanks! We received your request to join.",
  400: "Check your answers and try again.",
  413: "Your request is too large. Check your answers and try again.",
  415: "Open the Partners page and try submitting the form again.",
  429: "Too many requests. Please wait a few minutes and try again.",
  503: "We couldn’t send your request. Please try again in a few minutes.",
};

function validate(body) {
  const data = typeof body === "string" || Buffer.isBuffer(body)
    ? Object.fromEntries(new URLSearchParams(String(body)))
    : body;
  if (!data || typeof data !== "object" || data.website !== "") return null;

  const payload = {};
  for (const [field, limit] of Object.entries({
    first_name: 100,
    last_name: 100,
    community_role: 80,
    community_name: 160,
    email: 254,
    group_type: 160,
    meeting_frequency: 80,
    social_url: 2048,
  })) {
    const value = data[field] ?? "";
    if (typeof value !== "string" || value.length > limit || /[\p{C}\p{Zl}\p{Zp}]/u.test(value)) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    payload[field] = trimmed;
  }
  const { email, social_url } = payload;
  if (!/^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email)) return null;

  if (!/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(social_url) || /[\s\\]/u.test(social_url)) return null;
  const link = URL.parse(social_url);
  if (!link || link.username || link.password || link.port === "0") return null;

  for (const field of ["monthly_attendance", "social_followers"]) {
    const value = data[field] ?? "";
    if (typeof value !== "string" || value.length > 32) return null;
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
    const count = Number(value);
    if (!Number.isInteger(count) || count < 0 || count > 2_000_000_000) return null;
    payload[field] = count;
  }
  return payload;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.headers.host !== host) return res.status(404).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (req.headers.origin !== "https://" + host) return res.status(403).end();

  const respond = (status) => {
    const message = messages[status];
    if (req.headers.accept?.includes("text/html")) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(status).end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Partner List request | Awnbeat</title>
<link rel="stylesheet" href="/assets/typography.css">
<link rel="stylesheet" href="/brands/partner-theme.css">
<link rel="stylesheet" href="/partners/partners.css">
<link rel="stylesheet" href="/assets/wordmark.css">
</head><body class="partner-theme partner-landing">
<header class="partner-header wrap">
<a class="awnbeat-wordmark" href="https://awnbeat.com/" aria-label="Awnbeat home"><img src="/partners/black-logo.png" width="53" height="53" alt="">Awnbeat</a>
</header>
<main class="chapter wrap">
<h1>${message}</h1>
<p><a href="/#join-title">Back to Partners</a></p>
</main></body></html>`);
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.status(status).end(message);
  };

  if (req.headers["content-type"]?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return respond(415);
  }
  if (Number(req.headers["content-length"]) > 32_768) return respond(413);
  const payload = validate(req.body);
  if (!payload) return respond(400);
  const result = await savePartnerIntake(req, "receive_awn_partner_application", payload);
  return respond(result === 204 ? 200 : result);
};
