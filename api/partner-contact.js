const { createHmac, timingSafeEqual } = require("node:crypto");
const page = require("./_partner-contact-page");
const host = "partners.awnbeat.com";

function groupInformation(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { average_group_size, active_members = null } = data;
  const validCount = (value) =>
    Number.isInteger(value) && value >= 1 && value <= 1000000;
  if (!validCount(average_group_size) || (active_members !== null && !validCount(active_members)))
    return null;

  const group = { average_group_size, active_members };
  for (const [key, limit] of Object.entries({
    activities: 160,
    location: 120,
    meetup_frequency: 80,
  })) {
    const value = data[key] === undefined ? "" : data[key];
    if (
      typeof value !== "string" ||
      value.length > limit ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(value)
    )
      return null;
    group[key] = value.trim().replace(/\p{Zs}/gu, " ");
  }
  return group;
}

function validate(data) {
  if (!data || typeof data !== "object" || data.website !== "") return null;
  const fields = {
    organization: 160,
    name: 100,
    email: 254,
    role: 80,
    phone: 32,
  };
  const result = {};
  for (const [name, limit] of Object.entries(fields)) {
    const value = data[name] ?? "";
    if (
      typeof value !== "string" ||
      value.length > limit ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(value)
    )
      return null;
    result[name] = value.trim().replace(/\p{Zs}/gu, " ");
  }
  const { organization, name, email, phone } = result;
  if (
    !organization ||
    !name ||
    !/^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email)
  )
    return null;
  if (
    phone &&
    (!/^[0-9+(). -]+$/.test(phone) ||
      !/^\d{7,15}$/.test(phone.replace(/\D/g, "")))
  )
    return null;
  const platform = data.social_platform;
  if (!page.socialPlatforms.includes(platform)) return null;
  let url = typeof data.social_url === "string" ? data.social_url.trim() : "";
  if (data.social_handle !== undefined) {
    const handle = typeof data.social_handle === "string"
      ? data.social_handle.trim().replace(/^@/, "")
      : "";
    if (!/^[A-Za-z0-9_][A-Za-z0-9._]{0,29}$/.test(handle)) return null;
    if (platform === "Instagram") url = `https://www.instagram.com/${handle}/`;
    else if (platform === "TikTok") url = `https://www.tiktok.com/@${handle}`;
    else return null;
  }
  if (
    url.length > 2048 ||
    !/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(url) ||
    /[\s\\\p{C}]/u.test(url)
  )
    return null;
  const link = new URL(url);
  if (link.username || link.password || link.port === "0") return null;
  result.social_platform = platform;
  result.social_url = url;
  const { shipping_address, ach_requested = false } = data;
  if (typeof ach_requested !== "boolean" || !shipping_address) return null;
  result.ach_requested = ach_requested;
  if (typeof shipping_address !== "object" || Array.isArray(shipping_address))
    return null;
  const address = {};
  for (const [key, limit] of Object.entries({
    recipient: 100,
    line1: 160,
    line2: 160,
    city: 100,
    region: 100,
    postal_code: 24,
    country: 80,
  })) {
    const value = shipping_address[key] ?? "";
    if (
      typeof value !== "string" ||
      value.length > limit ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(value)
    )
      return null;
    address[key] = value.trim().replace(/\p{Zs}/gu, " ");
  }
  if (!address.recipient || !address.line1 || !address.city || !address.country)
    return null;
  if (
    /^(united states|us|usa)$/i.test(address.country) &&
    (!address.region || !/^[0-9]{5}(-[0-9]{4})?$/.test(address.postal_code))
  )
    return null;
  result.shipping_address = address;
  if (data.group_information !== undefined) {
    const group = groupInformation(data.group_information);
    if (!group) return null;
    result.group_information = group;
  }
  return result;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  if (req.headers.host !== host) return res.status(404).end();
  if (req.method === "GET" || req.method === "HEAD") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).end(req.method === "HEAD" ? "" : page.gate);
  }
  if (req.method !== "POST") return res.status(405).end();
  if (req.headers.origin !== "https://" + host) return res.status(403).end();
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return res.status(415).end();
  if (Number(req.headers["content-length"]) > 8192)
    return res.status(413).end();
  const passcode = process.env.AWN_PARTNER_PASSCODE?.trim();
  if (!passcode) return res.status(503).end();
  let payload;
  try {
    const supplied = req.body?.passcode;
    if (typeof supplied !== "string") return res.status(403).end();
    const actual = Buffer.from(supplied.trim());
    const expected = Buffer.from(passcode);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return res.status(403).end();
    if (req.body.action === "unlock") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(200).end(page.fields);
    }
    payload = validate(req.body);
  } catch {
    return res.status(400).end();
  }
  if (!payload) return res.status(400).end();
  try {
    const config = JSON.parse(process.env.AWN_PARTNER_INTAKE);
    if (!/^[a-z]{20}$/.test(config.ref)) throw new Error();
    const ip =
      req.headers["x-vercel-forwarded-for"] ||
      req.headers["x-real-ip"] ||
      req.socket.remoteAddress;
    const client_hash = createHmac("sha256", config.key)
      .update(ip)
      .digest("hex");
    const response = await fetch(
      "https://" + config.ref + ".supabase.co/rest/v1/rpc/receive_awn_contact",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          "Content-Type": "application/json",
          apikey: config.public,
          "x-contact-key": config.key,
        },
        body: JSON.stringify({ payload, client_hash }),
      },
    );
    if (!response.ok) throw new Error();
    const saved = await response.json();
    if (saved === false) return res.status(429).end();
    if (saved !== true) throw new Error();
    return res.status(204).end();
  } catch {
    return res.status(503).end();
  }
};
