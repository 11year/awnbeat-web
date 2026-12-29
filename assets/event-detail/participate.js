import { mountAtmosphere } from "/assets/home/atmosphere.js";
import { isPlanned, setPlanned } from "/assets/home/listing-plan.js";

(() => {
  mountAtmosphere();
  const $ = (s) => document.querySelector(s);
  const { record: id, kind } = document.body.dataset;
  const join = $("#join-event"),
    bookmark = $(".interest"),
    plan = $(".plan-event");
  const group = kind === "group",
    league = kind === "league";
  const hasMembership = group && !!join;
  const table = group ? "group_follows" : "likes";
  const savedRecord = (uid) =>
    group
      ? { user_id: uid, group_id: id }
      : { user_id: uid, target_type: league ? "league" : "event", target_id: id };
  const demo =
    location.pathname.startsWith("/sample/") && ["localhost", "127.0.0.1"].includes(location.hostname);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const read = async (query) => {
    const { error, data } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
  };
  let user, client, timer, member;
  function notify(text) {
    $("#notice").textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => ($("#notice").textContent = ""), 4500);
  }
  let saved = false, saving = false, revision = 0, saveRevision = 0;
  const viewerId = () => demo ? "preview" : user?.id;
  const hasPreview = (key) => JSON.parse(localStorage.getItem(key) || "[]").includes(id);
  function renderSaved() {
    bookmark.setAttribute("aria-pressed", String(saved));
    const label = bookmark.querySelector("span");
    if (label) label.textContent = saved ? "Saved" : "Save";
    bookmark.disabled = saving;
    if (plan) {
      plan.setAttribute("aria-pressed", String(!!(saved && viewerId() && isPlanned(viewerId(), id))));
      plan.disabled = saving;
    }
  }
  async function changeSaved(intent) {
    const uid = viewerId();
    if (!uid) return $("#account-button").click();
    if (saving) return;
    saveRevision++;
    saving = true;
    renderSaved();
    try {
      const nextSaved = intent === "plan" || !saved;
      if (nextSaved !== saved) {
        if (demo) {
          const key = "awn-preview-saved";
          if (hasPreview(key) !== nextSaved) (await import("/assets/home/preview.js")).toggle(key, id);
        } else {
          const values = savedRecord(uid);
          // Another open detail page can save the same listing while this one is open.
          await read(nextSaved ? client.from(table).insert(values) : client.from(table).delete().match(values))
            .catch(error => { if (!nextSaved || error.code !== "23505") throw error; });
        }
        if (viewerId() !== uid) return;
      }
      const planned = !!(saved && isPlanned(uid, id));
      const keepPlan = intent === "plan" && !planned;
      saved = nextSaved;
      if (plan && !setPlanned(uid, id, keepPlan)) {
        notify("Couldn’t update your plan in this browser.");
        return;
      }
      notify(intent === "plan" ? (keepPlan ? "Marked as planned" : "Plan removed") : (saved ? "Saved" : "Removed from saved"));
    } catch {
      if (viewerId() === uid) notify("Couldn’t update saved status. Try again.");
    } finally {
      saving = false;
      renderSaved();
    }
  }
  bookmark.onclick = () => changeSaved("save");
  if (plan) plan.onclick = () => changeSaved("plan");
  const attendance = $(".attendance");
  if (attendance) {
    attendance.removeAttribute("data-app-url");
    attendance.setAttribute("href", "#guests");
    attendance.setAttribute("aria-label", "View joined guests");
    attendance.onclick = async (event) => {
      event.preventDefault();
      if (!demo && !user) return $("#account-button").click();
      const guests = document.createElement("dialog");
      guests.className = "enroll";
      guests.innerHTML =
        '<button class="auth-close" aria-label="Close">×</button><h2>Joined guests</h2><div>Loading…</div>';
      guests.id = "guests";
      guests.querySelector("button").onclick = () => guests.close();
      guests.onclose = () => guests.remove();
      document.body.append(guests);
      guests.showModal();
      const list = guests.querySelector("div");
      if (demo) {
        list.textContent = "Sample guests · Alex Morgan, Sam Rivera and Taylor Brooks";
        return;
      }
      const owner = user.id;
      try {
        const rows = await read(
          client
            .from("event_rsvps")
            .select("user:users!event_rsvps_user_id_fkey(id,name)")
            .eq("event_id", id)
            .eq("status", "going")
            .limit(200),
        );
        if (user?.id !== owner) return guests.close();
        list.innerHTML =
          rows
            .filter((r) => r.user)
            .map(({ user: p }) => `<a class="guest" href="/profile/${esc(p.id)}">${esc(p.name)}</a>`)
            .join("") || "No visible guests.";
      } catch {
        list.textContent = "The guest list is unavailable.";
      }
    };
  }
  if (demo) {
    const home = $(".detail-home");
    home.href = "/?preview=1";
    $("#account-button").textContent = "Back to preview";
    $("#account-button").onclick = () => location.assign(home.href);
    $(".event-footer").remove();
    $("#share-dialog input").value = location.href;
    const action = join || $("[data-preview-join]");
    const key = "awn-preview-joined";
    if (action) {
      const original = action.textContent;
      action.textContent = hasPreview(key) ? "Joined ✓" : original;
      action.onclick = async (e) => {
        e.preventDefault();
        const { toggle } = await import("/assets/home/preview.js");
        action.textContent = toggle(key, id) ? "Joined ✓" : original;
        notify(hasPreview(key) ? "Added to your preview profile" : "Removed from preview profile");
      };
    }
    if ($("#member-list")) $("#member-list").textContent = "Jordan Lee · Alex Morgan · Taylor Brooks";
    const refreshPreview = () => {
      saved = hasPreview("awn-preview-saved");
      renderSaved();
    };
    refreshPreview();
    window.addEventListener("pageshow", (event) => { if (event.persisted) refreshPreview(); });
    return;
  }
  async function refreshSaved(uid, version) {
    const change = saveRevision;
    try {
      const row = await read(client.from(table).select("user_id").match(savedRecord(uid)).maybeSingle());
      if (version === revision && change === saveRevision && !saving) {
        saved = !!row;
        renderSaved();
      }
    } catch {
      if (version === revision) notify("Couldn’t check saved status.");
    }
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && user) refreshSaved(user.id, revision);
  });
  document.addEventListener("awn-account", ({ detail }) => {
    const changedUser = user?.id !== detail.user?.id;
    user = detail.user;
    client = detail.client;
    const version = ++revision;
    if (changedUser) {
      saved = false;
      renderSaved();
    }
    member = null;
    $("#group-chat")?.remove();
    if (hasMembership) {
      $("#member-list").textContent = "Sign in to view members.";
      join.textContent = "Join";
    }
    if (!user) {
      $(".enroll")?.close();
      for (const slide of document.querySelectorAll(".slide[data-source]")) {
        slide.href = slide.dataset.source;
        slide.querySelector(".photo").src = slide.href;
      }
      $("#viewer")?.close();
      return;
    }
    const uid = user.id;
    if (group || league)
      setTimeout(async () => {
        const { mediaUrl } = await import("/assets/home/media.js");
        for (const slide of document.querySelectorAll(".gallery .slide")) {
          const original = slide.dataset.source || slide.href;
          slide.dataset.source = original;
          const url = await mediaUrl(client, original);
          if (version !== revision || !url || url === original) continue;
          slide.href = url;
          const image = slide.querySelector("img.photo");
          image.onload = () => (image.hidden = false);
          image.src = url;
        }
      }, 0);
    setTimeout(async () => {
      await refreshSaved(uid, version);
      if (!hasMembership || version !== revision) return;
      try {
        const membership = await read(
          client
            .from("group_memberships")
            .select("status,role")
            .eq("group_id", id)
            .eq("user_id", uid)
            .maybeSingle(),
        );
        if (version !== revision) return;
        member = membership;
        if (member)
          join.textContent = member.status === "active" ? "Joined ✓" : "Membership · " + member.status;
        if (member?.status === "active")
          join.insertAdjacentHTML(
            "beforebegin",
            `<a class="join" id="group-chat" href="/?messages=${esc(id)}">Chat</a>`,
          );
        const rows = await read(
          client
            .from("group_memberships")
            .select("user_id")
            .eq("group_id", id)
            .eq("status", "active")
            .limit(100),
        );
        const profiles = rows.length
          ? await read(
              client
                .from("users")
                .select("id,name")
                .in(
                  "id",
                  rows.map((m) => m.user_id),
                ),
            )
          : [];
        if (version === revision)
          $("#member-list").innerHTML =
            profiles.map((p) => `<a href="/profile/${esc(p.id)}">${esc(p.name)}</a>`).join("") ||
            "No visible members.";
      } catch {
        if (version === revision) $("#member-list").textContent = "The member list is unavailable.";
      }
    }, 0);
  });
  if (!join) return;
  const dialog = document.createElement("dialog");
  dialog.className = "enroll";
  document.body.append(dialog);
  const option = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;
  const submit = '<button type="submit">Confirm registration</button>';
  join.onclick = async () => {
    if (!user || user.user_metadata?.web_profile_setup) return $("#account-button").click();
    const owner = user.id;
    dialog.innerHTML = `<button class="auth-close" aria-label="Close">×</button><h2>${group ? "Group membership" : "Registration"}</h2><div id="enrollment"></div><p role="status">Loading…</p>`;
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.showModal();
    const content = $("#enrollment"),
      status = dialog.querySelector("[role=status]");
    const handoff = () => {
      content.innerHTML = "<p>Complete payment and registration in Awnbeat.</p>";
      content.append($("#continue-join").cloneNode(true));
      content.lastElementChild.removeAttribute("id");
      content.lastElementChild.hidden = false;
    };
    try {
      let save;
      if (group) {
        const g = await read(
          client.from("groups").select("membership_policy,visibility").eq("id", id).single(),
        );
        if (member && (member.role === "owner" || member.status !== "active")) {
          status.textContent =
            member.role === "owner" ? "You own this group." : "Your membership is " + member.status + ".";
          return;
        }
        const request = g.membership_policy !== "open" || g.visibility !== "public";
        const label = member ? "Leave group" : request ? "Request to join" : "Join group";
        content.innerHTML = `<p>${esc($("h1").textContent)}</p><form><button type="submit">${label}</button></form>`;
        save = async () => {
          const pair = { group_id: id, user_id: owner };
          if (member) await read(client.from("group_memberships").delete().match(pair).select("id").single());
          else if (request)
            await read(
              client
                .from("group_join_requests")
                .insert({ group_id: id, requester_id: owner, status: "pending" }),
            );
          else await read(client.from("group_memberships").insert({ ...pair, role: "member" }));
          location.reload();
        };
      } else {
        const scope = league
          ? await read(
              client
                .from("leagues")
                .select(
                  "id,default_roster_cap,registration_mode,waiver_required,waiver_text,individual_fee_cents,team_fee_cents",
                )
                .eq("group_id", id)
                .eq("is_current_season", true)
                .single(),
            )
          : await read(client.from("tournaments").select("id,division_names").eq("event_id", id).single());
        if (!league) {
          const event = await read(client.from("events").select("is_free,price_cents").eq("id", id).single());
          if (!event.is_free || event.price_cents > 0) {
            status.textContent = "";
            return handoff();
          }
        }
        const args = { p_kind: kind, p_scope_id: scope.id };
        const { questions, answers } = await read(client.rpc("get_registration_form", args));
        const fields = questions
          .map((q, i) => {
            const attrs = `name="q${i}" ${q.required ? "required" : ""}`;
            const control =
              q.kind === "text"
                ? `<input ${attrs} maxlength="${league ? 30 : 2000}">`
                : `<select ${attrs}><option value="">Choose</option>${q.options.map((o) => option(o, o)).join("")}</select>`;
            return `<label>${esc(q.prompt)}${control}</label>`;
          })
          .join("");
        const modes = [];
        let divisions = [],
          waiver = "";
        if (league) {
          if (scope.registration_mode !== "team" && !scope.individual_fee_cents)
            modes.push(option("solo", "Register individually"));
          if (scope.registration_mode !== "individual" && !scope.team_fee_cents)
            modes.push(option("team", "Create a team"));
          if (!modes.length) {
            status.textContent = "";
            return handoff();
          }
          divisions = (
            await read(client.from("league_divisions").select("id,name").eq("league_id", scope.id))
          ).map((d) => option(d.id, d.name));
          if (scope.waiver_required)
            waiver = `<p>${esc(scope.waiver_text)}</p><label><input type="checkbox" name="waiver" required> I accept this waiver</label>`;
        } else {
          modes.push(option("team", "Create a public team"));
          const teams = await read(
            client
              .from("tournament_teams")
              .select("id,name,division")
              .eq("tournament_id", scope.id)
              .eq("visibility", "public")
              .eq("status", "pending"),
          );
          for (const t of teams) modes.push(option(t.id, "Join " + t.name + " · " + t.division));
          divisions = (scope.division_names || ["Open"]).map((d) => option(d, d));
        }
        content.innerHTML = `<form><label>Registration type<select name="mode">${modes.join("")}</select></label>
          ${divisions.length ? `<label id="division">Division<select name="division">${divisions.join("")}</select></label>` : ""}
          <fieldset><label>Team name<input name="team" required minlength="2" maxlength="50"></label>
          ${league ? '<label>Team invite code<input name="code" required pattern="[A-Za-z0-9]{1,7}" maxlength="7"></label>' : ""}</fieldset>
          ${fields}${waiver}${submit}</form>`;
        const form = content.querySelector("form");
        questions.forEach((q, i) => (form.elements["q" + i].value = answers?.[q.id] || ""));
        const team = form.querySelector("fieldset");
        form.elements.mode.onchange = () => {
          team.disabled = team.hidden = form.elements.mode.value !== "team";
          if (!league && $("#division")) $("#division").hidden = team.hidden;
        };
        form.elements.mode.onchange();
        save = async (data) => {
          if (questions.length)
            await read(
              client.rpc("save_registration_answers", {
                ...args,
                p_answers: Object.fromEntries(questions.map((q, i) => [q.id, data.get("q" + i).trim()])),
              }),
            );
          const mode = data.get("mode");
          const params = {
            p_group_id: id,
            p_division_id: data.get("division"),
            p_waiver_accepted: data.has("waiver"),
          };
          let row;
          if (league)
            row = await read(
              mode === "solo"
                ? client.rpc("register_for_league", params)
                : client.rpc("create_league_team", {
                    ...params,
                    p_name: data.get("team"),
                    p_roster_cap: scope.default_roster_cap,
                    p_invite_code: data.get("code"),
                  }),
            );
          else
            row = await read(
              mode === "team"
                ? client.rpc("create_tournament_team", {
                    p_tournament_id: scope.id,
                    p_name: data.get("team"),
                    p_visibility: "public",
                    p_payment_mode: "members_pay",
                    p_division: data.get("division"),
                    p_invited_user_ids: [],
                  })
                : client.rpc("join_public_tournament_team", { p_team_id: mode }),
            );
          content.replaceChildren();
          status.textContent = "Registration status · " + (row.approval_status || row.status || "Submitted");
        };
      }
      status.textContent = "";
      content.querySelector("form").onsubmit = async (e) => {
        e.preventDefault();
        if (owner !== user?.id) return dialog.close();
        e.submitter.disabled = true;
        status.textContent = "Saving…";
        try {
          await save(new FormData(e.target));
        } catch (error) {
          status.textContent = error.message;
          e.submitter.disabled = false;
        }
      };
    } catch (error) {
      status.textContent = error.message;
    }
  };
})();
