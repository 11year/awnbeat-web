// Keep the static landing page cacheable and share the dashboard's public
// project configuration and account forms across deployments.
module.exports = async function handler(req, res) {
  const { authDialog } = await import("../lib/detail.mjs");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(authDialog());
};
