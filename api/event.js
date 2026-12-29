module.exports = async function handler(req, res) {
  const { default: event } = await import("../lib/event.mjs");
  return event(req, res);
};
