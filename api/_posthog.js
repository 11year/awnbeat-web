function posthogSnippet({ pageviewProperties, onLoadEvents } = {}) {
  const token = process.env.POSTHOG_PROJECT_TOKEN || process.env.POSTHOG_KEY || "phc_oEBPCXVp6cj8fj2ZmdjiSTRhDFZ7MH6nyvSSFnKFbsUK";
  if (!token) return "";
  const config = JSON.stringify({
    token,
    pageviewProperties: pageviewProperties || {},
    onLoadEvents: onLoadEvents || []
  });
  return `<script>
(function () {
  var cfg = ${config};
  if (!cfg.token) return;
  window.__POSTHOG_PAGE_PROPS__ = cfg.pageviewProperties || {};
  window.__POSTHOG_ONLOAD_EVENTS__ = cfg.onLoadEvents || [];
  var script = document.createElement("script");
  script.async = true;
  script.src = "/ingest/static/array.js";
  script.onload = function () {
    if (!window.posthog || typeof window.posthog.init !== "function") return;
    window.posthog.init(cfg.token, {
      api_host: "/ingest",
      ui_host: "https://us.posthog.com",
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: false,
      disable_session_recording: true,
      persistence: "localStorage+cookie",
      loaded: function (posthog) {
        (cfg.onLoadEvents || []).forEach(function (item) {
          if (item && item.event) posthog.capture(item.event, item.properties || {});
        });
      }
    });
  };
  document.head.appendChild(script);
  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest ? event.target.closest("button.join, a.join, a.open-app, a.app-store-badge") : null;
    if (!target) return;
    var name = (target.classList && target.classList.contains("app-store-badge")) || (target.closest && target.closest("a.app-store-badge"))
      ? "app_store_clicked"
      : "join_clicked";
    var props = {};
    if (cfg.pageviewProperties && cfg.pageviewProperties.event_id) props.event_id = cfg.pageviewProperties.event_id;
    if (window.posthog && typeof window.posthog.capture === "function") {
      window.posthog.capture(name, props);
    }
  }, true);
})();
</script>`;
}

module.exports = { posthogSnippet };
