// Exchange the one-time code on the initiating event page, where its public
// project config is available. Keep callback parameters out of event analytics.
(() => {
  const params = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  try {
    const target = JSON.parse(localStorage.getItem("awn-event-auth-return"));
    if (!target || !/^\/(?:web\/(?:events|leagues|tournaments)|events|groups|communities)\/[\w-]+\/?$/.test(target.path)) throw new Error();
    sessionStorage.setItem("awn-event-auth-result", JSON.stringify({
      code: params.get("code"),
      error: params.get("error") || fragment.get("error"),
      join: target.join === true
    }));
    localStorage.removeItem("awn-event-auth-return");
    location.replace(target.path);
  } catch {
    document.querySelector("#callback-status").textContent = "Open your event and sign in again in the browser where you started.";
  }
})();
