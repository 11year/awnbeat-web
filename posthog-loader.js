(function () {
  var token = "phc_oEBPCXVp6cj8fj2ZmdjiSTRhDFZ7MH6nyvSSFnKFbsUK";
  if (!token) return;
  var pageProps = window.__POSTHOG_PAGE_PROPS__ || {};
  var onLoadEvents = window.__POSTHOG_ONLOAD_EVENTS__ || [];
  var script = document.createElement("script");
  script.async = true;
  script.src = "/ingest/static/array.js";
  script.onload = function () {
    if (!window.posthog || typeof window.posthog.init !== "function") return;
    window.posthog.init(token, {
      api_host: "/ingest",
      ui_host: "https://us.posthog.com",
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: false,
      disable_session_recording: true,
      persistence: "localStorage+cookie",
      loaded: function (posthog) {
        onLoadEvents.forEach(function (item) {
          if (item && item.event) posthog.capture(item.event, item.properties || {});
        });
      }
    });
  };
  document.head.appendChild(script);
  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest ? event.target.closest("a.join, a.open-app, a.app-store-badge") : null;
    if (!target) return;
    var name = target.classList.contains("app-store-badge") || target.closest("a.app-store-badge")
      ? "app_store_clicked"
      : "join_clicked";
    var props = {};
    if (pageProps.event_id) props.event_id = pageProps.event_id;
    if (window.posthog && typeof window.posthog.capture === "function") {
      window.posthog.capture(name, props);
    }
  }, true);
})();
