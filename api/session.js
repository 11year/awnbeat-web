const { authDialog } = require("../lib/detail");

// Keep the static landing page cacheable and share the dashboard's public
// project configuration and account forms across deployments.
module.exports = function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(authDialog());
};
