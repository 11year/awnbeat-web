(() => {
  const dialog = document.querySelector("#auth-dialog");
  const header = document.querySelector("#account-button");
  const join = document.querySelector("#join-event");
  const options = dialog.querySelector("#auth-options");
  const form = dialog.querySelector("#auth-email");
  const profile = dialog.querySelector("#auth-profile");
  const preview = profile.querySelector(".profile-photo-preview");
  const account = dialog.querySelector("#auth-account");
  const title = dialog.querySelector("h2");
  const message = dialog.querySelector("#auth-message");
  const credentials = profile.querySelector("#signup-credentials");
  const proceed = dialog.querySelector("#continue-join");
  const returnKey = "awn-event-auth-return";
  let client;
  let auth;
  let photoData = "";
  let photoLoading = false;
  let profileOwner = null;
  let session;
  let joining = false;
  let busy = false;

  function showPanel(panel, heading) {
    options.hidden = panel !== options;
    form.hidden = panel !== form;
    account.hidden = panel !== account;
    profile.hidden = panel !== profile;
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
    else if (session) showAccount();
    else showOptions();
    if (!dialog.open) dialog.showModal();
  }

  function showEmail() {
    showPanel(form, "Sign in with email");
    form.elements.email.focus();
  }

  function photoKey(setupId) {
    return "awn-profile-photo:" + new URL(dialog.dataset.url).host + ":" + setupId;
  }

  function setPhoto(data) {
    photoData = data || "";
    preview.hidden = !photoData;
    if (photoData) preview.querySelector("img").src = photoData;
    else preview.querySelector("img").removeAttribute("src");
  }

  function resetProfile() {
    profile.reset();
    profileOwner = null;
    photoLoading = false;
    setPhoto("");
  }

  function showProfile(user) {
    const metadata = user?.user_metadata;
    if (user && profileOwner !== user.id) {
      resetProfile();
      profileOwner = user.id;
      profile.elements.displayName.value = metadata.name || "";
      setPhoto(localStorage.getItem(photoKey(metadata.web_profile_setup)));
    }
    credentials.hidden = credentials.disabled = !!user;
    showPanel(profile, user ? "Your profile" : "Create account");
    profile.querySelector("[type=submit]").textContent = user ? "Save profile" : "Create account";
    dialog.querySelector("#profile-back").textContent = user ? "Sign out" : "Sign in with email";
    profile.elements.displayName.focus();
  }

  // Browser and iOS avatars use the same account-owned JPEG path.
  async function saveProfile(user, name, photo) {
    const row = { id: user.id, name };
    if (photo) {
      const bucket = client.storage.from("profiles");
      const path = "users/" + user.id + "/profile/photo.jpg";
      const jpeg = await (await fetch(photo)).blob();
      const { error } = await bucket.upload(path, jpeg, { contentType: "image/jpeg", upsert: true, cacheControl: "0" });
      if (error) throw error;
      row.photo_url = bucket.getPublicUrl(path).data.publicUrl + "?v=" + crypto.randomUUID();
    }
    const { error } = await client.from("users").upsert(row, { onConflict: "id" }).select("id").single();
    if (error) throw error;
    if (session?.user.id !== user.id) throw new Error("Sign in again to finish saving your profile.");
    const { error: authError } = await auth.updateUser({ data: { name, web_profile_setup: null, web_profile_has_photo: null } });
    if (authError) throw authError;
    localStorage.removeItem(photoKey(user.user_metadata.web_profile_setup));
  }

  async function finishSignIn(next) {
    updateSession(next);
    const metadata = next.user.user_metadata;
    if (metadata?.web_profile_setup) {
      showProfile(next.user);
      if (!dialog.open) dialog.showModal();
      // On another device the name travels with the confirmed account, but
      // a selected photo stays in the originating browser until upload.
      if (metadata.web_profile_has_photo && !photoData) {
        message.textContent = "Choose your picture again or save your profile without one.";
        return;
      }
      await saveProfile(next.user, profile.elements.displayName.value, photoData);
    }
    if (joining) showAccount();
    else if (dialog.open) dialog.close();
  }

  function callbackUrl() {
    const dashboardSearch = location.pathname.startsWith("/dashboard") ? location.search : "";
    const target = { path: location.pathname, dashboardSearch, join: joining };
    localStorage.setItem(returnKey, JSON.stringify(target));
    const url = new URL("/auth/callback/", location.origin);
    url.searchParams.set("next", target.path + dashboardSearch);
    if (joining) url.searchParams.set("join", "1");
    return url.href;
  }

  // Track the actual Supabase session, including refresh and cross-tab sign-out.
  const board = document.querySelector("#competition-board[data-event]");
  const publicBoard = board?.innerHTML;
  let boardSession;
  async function updateBoard(token) {
    if (!board || token === boardSession) return;
    boardSession = token;
    board.innerHTML = publicBoard;
    if (join) join.hidden = false;
    document.dispatchEvent(new Event("competition-updated"));
    if (!token) return;
    try {
      const params = new URLSearchParams({ eventId: board.dataset.event, board: "1" });
      const response = await fetch("/api/event?" + params, {
        headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error"
      });
      if (!response.ok) throw new Error();
      const content = await response.text();
      if (token !== boardSession) return;
      board.innerHTML = content;
      if (join) join.hidden = response.headers.get("X-Registration-Closed") === "1";
      document.dispatchEvent(new Event("competition-updated"));
    } catch {
      if (token === boardSession) board.textContent = "Tournament details could not be loaded. Refresh to try again.";
    }
  }

  function updateSession(next) {
    session = next;
    document.dispatchEvent(new CustomEvent("awn-account", { detail: { client, user: next?.user || null } }));
    updateBoard(session?.access_token);
    header.textContent = session ? "Account" : "Sign in";
    if (dialog.open && session && !busy && account.hidden) {
      if (session.user.user_metadata?.web_profile_setup) {
        if (profile.hidden || profileOwner !== session.user.id) showProfile(session.user);
      } else showAccount();
    } else if (dialog.open && !session && (!account.hidden || profileOwner)) {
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
    const controls = dialog.querySelectorAll("#auth-options button, #auth-email button, #auth-profile button, #auth-profile input, #sign-out");
    controls.forEach(control => { control.disabled = true; });
    try {
      await action();
    } catch (error) {
      message.textContent = error?.message || "Sign-in could not be completed. Please try again.";
    } finally {
      busy = false;
      controls.forEach(control => { control.disabled = false; });
    }
  }

  header.addEventListener("click", () => openPrompt(false));
  document.addEventListener("awn-invite-auth", event => {
    openPrompt(false);
    if (session) return;
    if (event.detail === "signup") showProfile(null);
    else showEmail();
  });
  join?.addEventListener("click", () => {
    if (session && !session.user.user_metadata?.web_profile_setup) proceed.click();
    else openPrompt(true);
  });
  dialog.querySelector(".auth-close").addEventListener("click", () => dialog.close());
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

  profile.elements.photo.addEventListener("change", async () => {
    const input = profile.elements.photo;
    const file = input.files[0];
    setPhoto("");
    message.textContent = "";
    if (!file) { photoLoading = false; return; }
    const url = URL.createObjectURL(file);
    photoLoading = true;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Choose a picture under 10 MB.");
      const image = new Image();
      image.src = url;
      await image.decode();
      if (file !== input.files[0]) return;
      const scale = Math.min(1, 768 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setPhoto(canvas.toDataURL("image/jpeg", 0.85));
    } catch (error) {
      if (file === input.files[0]) {
        message.textContent = error.name === "EncodingError" ? "Choose a photo your browser can open, such as JPEG or PNG." : error.message;
        input.value = "";
      }
    } finally {
      if (!input.files.length || file === input.files[0]) photoLoading = false;
      URL.revokeObjectURL(url);
    }
  });
  dialog.querySelector("#remove-photo").addEventListener("click", () => {
    profile.elements.photo.value = "";
    setPhoto("");
  });
  profile.addEventListener("submit", event => {
    event.preventDefault();
    const name = profile.elements.displayName.value.trim().replace(/[<>]/g, "").trim();
    if (!name) {
      message.textContent = "Enter a display name.";
      profile.elements.displayName.focus();
      return;
    }
    if (photoLoading) { message.textContent = "Your picture is still loading."; return; }
    request(async () => {
      if (session) {
        if (!session.user.user_metadata?.web_profile_setup || profileOwner !== session.user.id) {
          throw new Error("Reopen your account to continue.");
        }
        await saveProfile(session.user, name, photoData);
        if (joining) showAccount(); else dialog.close();
        return;
      }
      const setupId = crypto.randomUUID();
      const key = photoKey(setupId);
      if (photoData) localStorage.setItem(key, photoData);
      const { data, error } = await auth.signUp({
        email: profile.elements.email.value.trim(), password: profile.elements.password.value,
        options: { emailRedirectTo: callbackUrl(), data: { name, web_profile_setup: setupId, web_profile_has_photo: !!photoData } }
      });
      if (error) { localStorage.removeItem(key); throw error; }
      profile.elements.password.value = "";
      if (data.session) await finishSignIn(data.session);
      else {
        if (data.user?.identities?.length === 0) localStorage.removeItem(key);
        form.elements.email.value = profile.elements.email.value.trim();
        resetProfile();
        showEmail();
        message.textContent = "Check your email to confirm your account. If you already confirmed it, sign in here.";
      }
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

  async function initialize() {
    if (!window.supabase || !dialog.dataset.key) return;
    client = window.supabase.createClient(dialog.dataset.url, dialog.dataset.key, {
      auth: { flowType: "pkce", detectSessionInUrl: false }
    });
    auth = client.auth;
    auth.onAuthStateChange((_event, next) => updateSession(next));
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
    if (document.querySelector("#action-dialog")) {
      const { data } = await auth.getSession();
      updateSession(data.session);
      document.dispatchEvent(new Event("awn-auth-ready"));
    }
  }
  initialize().catch(() => {
    openPrompt(false);
    message.textContent = "Sign-in could not be restored. Please sign in again.";
  });
})();
