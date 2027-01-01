const { createHmac } = require("node:crypto");

async function savePartnerIntake(req, rpc, payload) {
  try {
    const config = JSON.parse(process.env.AWN_PARTNER_INTAKE);
    if (!/^[a-z]{20}$/.test(config.ref)) return 503;
    const ip = req.headers["x-vercel-forwarded-for"] ||
      req.headers["x-real-ip"] ||
      req.socket.remoteAddress;
    const client_hash = createHmac("sha256", config.key).update(ip).digest("hex");
    const response = await fetch(
      "https://" + config.ref + ".supabase.co/rest/v1/rpc/" + rpc,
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
    if (!response.ok) return 503;
    const saved = await response.json();
    if (saved === true) return 204;
    if (saved === false) return 429;
    return 503;
  } catch {
    return 503;
  }
}

module.exports = { savePartnerIntake };
