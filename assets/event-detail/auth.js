(() => {
  const dialog = document.querySelector("#auth-dialog");
  const header = document.querySelector("#account-button");
  const join = document.querySelector("#join-event");
  const options = dialog.querySelector("#auth-options");
  const form = dialog.querySelector("#auth-email");
  const profile = dialog.querySelector("#auth-profile");
  const handleForm = dialog.querySelector("#auth-handle");
  const account = dialog.querySelector("#auth-account");
  const close = dialog.querySelector(".auth-close");
  const title = dialog.querySelector("h2");
  const message = dialog.querySelector("#auth-message");
  const credentials = profile.querySelector("#signup-credentials");
  const proceed = dialog.querySelector("#continue-join");
  const returnKey = "awn-event-auth-return";
  let client;
  let auth;
  let profileOwner = null;
  let session;
  let joining = false;
  let busy = false;
  let confirmedHandle = false;
  let handleLookup;

  function showPanel(panel, heading) {
    options.hidden = panel !== options;
    form.hidden = panel !== form;
    account.hidden = panel !== account;
    profile.hidden = panel !== profile;
    handleForm.hidden = panel !== handleForm;
    close.hidden = panel === handleForm;
    title.textContent = heading;
    message.textContent = "";
    if (panel !== form) form.elements.password.value = "";
    if (panel !== profile) profile.elements.password.value = "";
  }

  function showOptions() {
    showPanel(options, joining ? "Sign in to join" : "Sign in");
  }

  function showAccount() {
    showPanel(account, joining ? "Continue joining" : "Your account");
    dialog.querySelector("#auth-identity").textContent = session?.user?.email || "Signed in";
    if (proceed) proceed.hidden = !joining || !join;
  }

  function openPrompt(forJoin) {
    joining = forJoin;
    if (session?.user.user_metadata?.web_profile_setup) showProfile(session.user);
    else if (session && !confirmedHandle) showHandle();
    else if (session) showAccount();
    else showOptions();
    if (!dialog.open) dialog.showModal();
  }

  function showEmail() {
    showPanel(form, "Sign in with email");
    form.elements.email.focus();
  }

  function resetProfile() {
    profile.reset();
    profileOwner = null;
  }

  function showProfile(user) {
    const metadata = user?.user_metadata;
    if (user && profileOwner !== user.id) {
      resetProfile();
      profileOwner = user.id;
      profile.elements.displayName.value = metadata.name || "";
    }
    credentials.hidden = credentials.disabled = !!user;
    showPanel(profile, user ? "Your profile" : "Create account");
    profile.querySelector("[type=submit]").textContent = user ? "Save profile" : "Create account";
    dialog.querySelector("#profile-back").textContent = user ? "Sign out" : "Sign in with email";
    profile.elements.displayName.focus();
  }

  function showHandle(legacyName) {
    if (handleForm.hidden) {
      showPanel(handleForm, "Choose your handle");
    }
    if (legacyName && !handleForm.elements.handle.value) handleForm.elements.handle.value = "@" + legacyName;
    if (!dialog.open) dialog.showModal();
    handleForm.elements.handle.focus();
  }

  async function saveProfile(user, name) {
    const row = { id: user.id, name };
    const { web_profile_setup: setupId, web_profile_has_photo: hadPhoto } = user.user_metadata;
    const { error } = await client.from("users").upsert(row, { onConflict: "id" }).select("id").single();
    if (error) throw error;
    if (session?.user.id !== user.id) throw new Error("Sign in again to finish saving your profile.");
    const { data, error: authError } = await auth.updateUser({ data: { name, web_profile_setup: null, web_profile_has_photo: null } });
    if (authError) throw authError;
    if (hadPhoto) {
      const host = new URL(dialog.dataset.url).host;
      localStorage.removeItem("awn-profile-photo:" + host + ":" + setupId);
    }
    return data.user;
  }

  async function finishSignIn(next) {
    updateSession(next);
    const metadata = next.user.user_metadata;
    if (metadata?.web_profile_setup) {
      showProfile(next.user);
      if (!dialog.open) dialog.showModal();
      const user = await saveProfile(next.user, profile.elements.displayName.value);
      if (session?.user.id !== user.id) return;
      updateSession({ ...next, user });
    }
    await finishAccountSetup();
  }

  async function finishAccountSetup() {
    if (!await checkHandle()) return;
    if (joining) showAccount();
    else if (dialog.open) dialog.close();
  }

  async function checkHandle() {
    const user = session?.user;
    if (!user) return false;
    if (user.user_metadata?.web_profile_setup) {
      if (profile.hidden || profileOwner !== user.id) showProfile(user);
      if (!dialog.open) dialog.showModal();
      return false;
    }
    if (confirmedHandle) return true;

    // One read per account while sign-in or session restoration settles.
    if (!handleLookup) {
      handleLookup = Promise.resolve(client.from("users").select("username,username_claimed_at").eq("id", user.id).single());
    }
    const lookup = handleLookup;
    const { data, error } = await lookup;
    if (session?.user.id !== user.id || handleLookup !== lookup) return false;
    if (error) {
      handleLookup = null;
      showHandle();
      message.textContent = "Your handle couldn’t be checked. Confirm to try again, or sign out.";
      return false;
    }
    if (!data.username_claimed_at) {
      showHandle(data.username);
      return false;
    }
    if (!confirmedHandle) {
      confirmedHandle = true;
      publishSession();
      if (dialog.open && !handleForm.hidden) showAccount();
    }
    return true;
  }

  function callbackUrl() {
    let dashboardSearch = location.pathname.startsWith("/dashboard") || /^\?(profile|messages|post)=[\da-f-]{36}$/i.test(location.search) ? location.search : "";
    const params = new URLSearchParams(location.search);
    if (location.pathname === "/" && params.has("explore")) {
      const explore = new URLSearchParams({ explore: "1" });
      const city = params.get("city");
      const venue = params.get("venue");
      if (/^[a-z ]{1,30}$/i.test(city || "")) explore.set("city", city);
      if (/^[\da-f-]{36}$/i.test(venue || "")) explore.set("venue", venue);
      const section = /^#(?:discover|leagues|tournaments|locations|communities)$/.test(location.hash) ? location.hash : "";
      dashboardSearch = "?" + explore + section;
    }
    const target = { path: location.pathname, dashboardSearch, join: joining };
    localStorage.setItem(returnKey, JSON.stringify(target));
    const url = new URL("/auth/callback/", location.origin);
    url.searchParams.set("next", target.path + dashboardSearch);
    if (joining) url.searchParams.set("join", "1");
    return url.href;
  }

  // Track the actual Supabase session, including refresh and cross-tab sign-out.
  const highlights = document.querySelector("#tournament-highlights[data-event]");
  const publicHighlights = highlights?.innerHTML;
  let highlightsSession;
  async function updateTournamentHighlights(token) {
    if (!highlights || token === highlightsSession) return;
    highlightsSession = token;
    highlights.innerHTML = publicHighlights;
    if (join) join.hidden = false;
    if (!token) return;
    try {
      const params = new URLSearchParams({ eventId: highlights.dataset.event, board: "1" });
      const response = await fetch("/api/event?" + params, {
        headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error"
      });
      if (!response.ok) return;
      const content = await response.text();
      if (token !== highlightsSession) return;
      highlights.innerHTML = content;
      if (join) join.hidden = response.headers.get("X-Registration-Closed") === "1";
    } catch {
      if (token === highlightsSession) highlights.innerHTML = publicHighlights;
    }
  }

  function publishSession() {
    document.dispatchEvent(new CustomEvent("awn-account", { detail: { client, user: session?.user || null } }));
    updateTournamentHighlights(session?.access_token);
  }

  function updateSession(next) {
    if (session?.user.id !== next?.user.id) {
      confirmedHandle = false;
      handleLookup = null;
      handleForm.reset();
      if (session && next) {
        session = null;
        publishSession();
      }
    }
    session = next;
    header.textContent = session ? "Account" : "Sign in";
    if (!session || confirmedHandle) publishSession();
    if (dialog.open && !session && (!account.hidden || !handleForm.hidden || profileOwner)) {
      resetProfile();
      showOptions();
    }
  }

  async function request(action) {
    if (busy) return;
    if (!auth) {
      message.textContent = "Sign-in is unavailable. Refresh the page and try again.";
      return;
    }
    busy = true;
    message.textContent = "";
    const controls = dialog.querySelectorAll("#auth-options button, #auth-email button, #auth-profile button, #auth-profile input, #auth-handle button, #auth-handle input, #sign-out");
    controls.forEach(control => { control.disabled = true; });
    try {
      await action();
    } catch (error) {
      message.textContent = error?.message || "Sign-in could not be completed. Please try again.";
    } finally {
      busy = false;
      controls.forEach(control => { control.disabled = false; });
      if (dialog.open && !handleForm.hidden) handleForm.elements.handle.focus();
    }
  }

  header.addEventListener("click", () => openPrompt(false));
  document.addEventListener("awn-invite-auth", event => {
    openPrompt(false);
    if (session) return;
    if (event.detail === "signup") showProfile(null);
    else showEmail();
  });
  if (!document.querySelector(".competition")) join?.addEventListener("click", () => {
    if (session && confirmedHandle) proceed.click();
    else openPrompt(true);
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (session && !confirmedHandle && !handleForm.hidden) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) { form.reset(); resetProfile(); }
  });
  dialog.querySelector("#email-option").addEventListener("click", showEmail);
  dialog.querySelector("#sign-up-link").addEventListener("click", () => showProfile(null));
  dialog.querySelector("#auth-back").addEventListener("click", () => {
    showOptions();
    dialog.querySelector("#email-option").focus();
  });

  options.querySelectorAll("[data-provider]").forEach(button => {
    button.addEventListener("click", () => request(async () => {
      const { error } = await auth.signInWithOAuth({
        provider: button.dataset.provider, options: { redirectTo: callbackUrl() }
      });
      if (error) throw error;
    }));
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    request(async () => {
      const { data, error } = await auth.signInWithPassword({
        email: form.elements.email.value.trim(), password: form.elements.password.value
      });
      if (error) throw error;
      await finishSignIn(data.session);
    });
  });

  profile.addEventListener("submit", event => {
    event.preventDefault();
    const name = profile.elements.displayName.value.trim().replace(/[<>]/g, "").trim();
    if (!name) {
      message.textContent = "Enter a display name.";
      profile.elements.displayName.focus();
      return;
    }
    request(async () => {
      if (session) {
        if (!session.user.user_metadata?.web_profile_setup || profileOwner !== session.user.id) {
          throw new Error("Reopen your account to continue.");
        }
        const active = session;
        const user = await saveProfile(active.user, name);
        if (session?.user.id !== user.id) return;
        updateSession({ ...active, user });
        await finishAccountSetup();
        return;
      }
      const setupId = crypto.randomUUID();
      const { data, error } = await auth.signUp({
        email: profile.elements.email.value.trim(), password: profile.elements.password.value,
        options: { emailRedirectTo: callbackUrl(), data: { name, web_profile_setup: setupId } }
      });
      if (error) throw error;
      profile.elements.password.value = "";
      if (data.session) await finishSignIn(data.session);
      else {
        form.elements.email.value = profile.elements.email.value.trim();
        resetProfile();
        showEmail();
        message.textContent = "Check your email to confirm your account. If you already confirmed it, sign in here.";
      }
    });
  });

  handleForm.addEventListener("submit", event => {
    event.preventDefault();
    const owner = session?.user.id;
    const handle = handleForm.elements.handle.value.trim().replace(/^@/, "");
    if (!/^[a-z0-9][a-z0-9_]{2,23}$/i.test(handle)) {
      message.textContent = dialog.querySelector("#auth-handle-help").textContent;
      return;
    }
    request(async () => {
      const { data, error } = await client.rpc("claim_current_user_handle", { p_username: handle.toLowerCase() });
      if (session?.user.id !== owner) return;
      if (error) {
        if (error.message === "Your handle has already been confirmed.") {
          handleLookup = null;
          await finishAccountSetup();
          return;
        }
        throw error.code === "23505" ? new Error("That handle is already taken. Try another.") :
          new Error("Your handle couldn’t be confirmed. Check your connection and try again.");
      }
      const profile = Array.isArray(data) ? data[0] : data;
      if (profile?.id !== owner || !profile.username_claimed_at) throw new Error("Your handle couldn’t be confirmed. Try again.");
      confirmedHandle = true;
      handleLookup = null;
      publishSession();
      await finishAccountSetup();
    });
  });

  function signOut() {
    return request(async () => {
      const { error } = await auth.signOut({ scope: "local" });
      if (error) throw error;
      updateSession(null);
      dialog.close();
    });
  }
  dialog.querySelector("#profile-back").addEventListener("click", () => {
    if (session) signOut(); else showEmail();
  });
  dialog.querySelector("#sign-out").addEventListener("click", signOut);
  dialog.querySelector("#handle-sign-out").addEventListener("click", signOut);

  async function initialize() {
    if (!window.supabase || !dialog.dataset.key) return;
    client = window.supabase.createClient(dialog.dataset.url, dialog.dataset.key, {
      auth: { flowType: "pkce", detectSessionInUrl: false }
    });
    auth = client.auth;
    auth.onAuthStateChange((_event, next) => {
      updateSession(next);
      // Supabase auth callbacks run under an auth lock. Check the public profile after it releases.
      if (next) setTimeout(() => {
        if (!busy && session?.user.id === next.user.id) checkHandle().catch(showRestoreError);
      }, 0);
    });
    const returned = sessionStorage.getItem("awn-event-auth-result");
    if (returned) {
      sessionStorage.removeItem("awn-event-auth-result");
      const result = JSON.parse(returned);
      openPrompt(result.join && !!join);
      await request(async () => {
        if (!result.code || result.error) throw new Error("This sign-in link could not be used. Sign in to continue, or use your latest confirmation email.");
        const { data, error } = await auth.exchangeCodeForSession(result.code);
        if (error) throw new Error("Sign in to continue. If you confirmed your email in another browser, use your email and password here.");
        await finishSignIn(data.session);
      });
    }
    const { data } = await auth.getSession();
    updateSession(data.session);
    await checkHandle();
    document.dispatchEvent(new Event("awn-auth-ready"));
  }

  function showRestoreError() {
    openPrompt(false);
    message.textContent = "Sign-in could not be restored. Please sign in again.";
  }
  initialize().catch(showRestoreError);
})();
