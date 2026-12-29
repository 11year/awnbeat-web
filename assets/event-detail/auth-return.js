// Exchange the one-time code on the initiating page, where its public
// project config is available. Keep callback parameters out of analytics.
(() => {
  const params = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  try {
    const saved = JSON.parse(localStorage.getItem("awn-event-auth-return") || "null");
    const next = params.get("next") ?? ((saved?.path || "") + (saved?.dashboardSearch || ""));
    const dashboard = /^\/dashboard\/?(?:\?(?:join=[\w-]{1,160}|action=(?:host|post|payouts)))?$/.test(next);
    const detail = /^\/(?:web\/(?:events|leagues|tournaments)|events|groups|communities)\/[\w-]{1,160}\/?$/.test(next);
    const home = /^\/(?:\?(?:profile|messages|post)=[\da-f-]{36})?$/i.test(next);
    const explore = /^\/\?explore=1(?:&city=[a-z+]{1,30})?(?:&venue=[\da-f-]{36})?(?:#(?:discover|leagues|tournaments|locations|communities))?$/i.test(next);
    sessionStorage.setItem("awn-event-auth-result", JSON.stringify({
      code: params.get("code"),
      error: params.get("error") || fragment.get("error"),
      join: params.has("next") ? params.get("join") === "1" : saved?.join === true
    }));
    localStorage.removeItem("awn-event-auth-return");
    location.replace(home || explore || dashboard || detail ? next : "/dashboard/");
  } catch {
    document.querySelector("#callback-status").textContent = "Return to Awnbeat and sign in again in the browser where you started.";
  }
})();
