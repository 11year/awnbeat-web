function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

// Older invitations submitted a phone-only RSVP here. Current invitations
// continue through the dashboard with the member's authenticated session.
module.exports = function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed" });
  }
  return sendJson(res, 401, { error: "Open the event invitation and create an account or sign in to join." });
};
