(() => {
  const $ = selector => document.querySelector(selector);
  const drawer = $("#drawer");
  const sheet = $("#action-dialog");
  const status = $("#action-status");
  const today = () => new Date();
  const format = (date, options) => date.toLocaleDateString(undefined, options);
  const summaryFields = "id,creator_id,title,start_time,location_name,visibility,event_type,status,completed_at";
  const inviteFields = summaryFields + ",description,capacity,attendee_count,is_free,requires_payment,price_cents,currency,pay_what_you_can,is_match_setup_enabled,match_team_assignment_mode,match_requires_host_approval,match_team_size,match_player_capacity";
  const photoFallback = $("#profile-avatar").innerHTML;
  let previewCard, normalize;
  let activeTab = "schedule", events = [];
  let client, user, identity, pendingAction, scheduleState = "signed-out";
  let listRequest = 0, panelRequest = 0, writing = false;
  const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const currency = (cents, code) => new Intl.NumberFormat(undefined, {style:"currency", currency:code || "USD"}).format(cents / 100);

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label, action, style = "btn primary") {
    const node = element("button", label, style);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }
  function result(response) {
    if (response.error) throw response.error;
    return response.data;
  }
  async function callPaymentFunction(name, body) {
    const {data, error} = await client.functions.invoke(name, {body});
    if (error) {
      const detail = await error.context?.json?.().catch(() => null);
      throw new Error(detail?.error || error.message);
    }
    if (!data?.success) throw new Error(data?.error || "Stripe could not complete the request.");
    return data.data;
  }
  async function stripeLink(name, body) {
    const data = await callPaymentFunction(name,body);
    if (!data?.url) throw new Error(data?.error || "Stripe could not open this session. Try again.");
    const url = new URL(data.url);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".stripe.com")) throw new Error("Stripe returned an invalid link.");
    return url.href;
  }
  function paintProfile(profile = {}) {
    const name = profile.name || user?.user_metadata?.name || user?.user_metadata?.full_name;
    $("#profile-name").textContent = name || (user ? "My profile" : "Your profile");
    const handle = $("#profile-handle");
    handle.textContent = profile.username_claimed_at && profile.username ? "@" + profile.username : "";
    handle.hidden = !handle.textContent;
    $("#profile-meta").textContent = profile.city
      || (user ? "Awnbeat member" : "Sign in to see your events and activity.");
    const stats = { followers: profile.followers_count, following: profile.following_count, activities: profile.interests?.length };
    for (const [key, count] of Object.entries(stats)) {
      $("#stat-" + key).textContent = Number.isInteger(count) ? count.toLocaleString() : "—";
    }
    $("#profile-bio").textContent = profile.bio || "";
    $("#profile-bio").hidden = !profile.bio;
    const avatar = $("#profile-avatar");
    avatar.innerHTML = photoFallback;
    if (name) avatar.textContent = name.trim().split(/\s+/).slice(0,2).map(part => Array.from(part)[0]).join("").toUpperCase();
    if (/^https:\/\//i.test(profile.photo_url || "")) {
      const image = element("img");
      image.alt = "";
      const fallback = avatar.textContent;
      image.onerror = () => { if (avatar.contains(image)) avatar.textContent = fallback; };
      image.src = profile.photo_url;
      avatar.replaceChildren(image);
    }
  }
  function renderSchedule() {
    const historyTab = activeTab === "history";
    const list = $("#agenda-list");
    list.replaceChildren();
    if (activeTab==="log") {
      if (!user) list.append(button("Sign in to see your activity",()=>$("#account-button").click(),"text-btn"));
      else if(scheduleState==="loading") list.append(element("p","Loading activity…","empty"));
      else if(scheduleState==="error") list.append(button("Retry loading activity",loadEvents,"text-btn"));
      else if(!events.length) list.append(element("p","Your posts will appear here.","empty"));
      else for(const post of events) {
        const entry=element("article",null,"post-entry");
        const link=element("a",new Date(post.created_at).toLocaleString(),"text-btn");
        link.href="/posts/"+post.id;
        entry.append(link,element("p",post.body));
        for(const src of post.image_urls || []) {
          if(!/^https:\/\//i.test(src)) continue;
          const img=element("img");
          img.src=src;img.alt="";img.loading="lazy";
          entry.append(img);
        }
        list.append(entry);
      }
      return;
    }
    if (scheduleState !== "ready" || !events.length) {
      const empty = element("div", null, "empty");
      if (scheduleState === "loading") empty.append(element("p", "Loading events…"));
      else if (scheduleState === "error") {
        empty.append(element("p", "Your events couldn’t be loaded."), button("Try again", loadEvents, "text-btn"));
      } else if (!user) {
        empty.append(element("p", historyTab ? "Sign in to see your past and hosted events." : "Sign in to see your upcoming events."),
          button("Sign in", () => $("#account-button").click(), "text-btn"));
      } else {
        empty.append(element("strong", historyTab ? "No event history yet" : "No upcoming events"),
          element("p", historyTab ? "Events you host and past events you joined appear here." : "Events you join will appear here."));
      }
      list.append(empty);
      return;
    }
    let lastGroup;
    for (const event of events) {
      const date = new Date(event.start_time);
      const hosted = event.creator_id === user.id;
      const group = historyTab && isUpcoming(event) ? "Upcoming hosted events" : format(date, {month:"long", year:"numeric"});
      if (group !== lastGroup) {
        list.append(element("h2", group, "event-group"),element("div",null,"preview-grid"));
        lastGroup = group;
      }
      const canceled = ["cancelled","canceled"].includes(event.status);
      const role = historyTab ? (hosted ? "Hosted" : "Joined") + (canceled ? " · Canceled" : "") : "";
      const item=normalize(event,event.event_type==="tournament"?"Tournaments":"Events");
      list.lastElementChild.insertAdjacentHTML("beforeend",previewCard({...item,href:null},{role}));
      list.lastElementChild.lastElementChild.querySelector("button").onclick=()=>openInvite(event.id);
    }
  }

  function isUpcoming(event) {
    return event.status === "published" && !event.completed_at && Date.parse(event.start_time) > Date.now();
  }

  async function loadEvents() {
    const version = ++listRequest;
    events = [];
    scheduleState = user ? "loading" : "signed-out";
    renderSchedule();
    if (!user) return;
    const historyTab = activeTab === "history";
    const rows = [];
    try {
      const [cards,catalog]=await Promise.all([import("/assets/home/cards.js"),import("/assets/home/catalog.js")]);
      if(version!==listRequest)return;
      previewCard=cards.previewCard;
      normalize=catalog.normalize;
      const fields=summaryFields+",city,price_cents,is_free,pay_what_you_can,background_theme,image_url,category:categories!events_category_id_fkey(slug)";
      const schedulePage=async from=>{
        const query=columns=>client.rpc("get_my_profile_events", {p_history:historyTab})
          .select(columns).order("start_time",{ascending:!historyTab}).order("id").range(from,from+249);
        const response=await query(fields);
        if(response.error?.code==="PGRST200") return result(await query(fields.split(",category:")[0]));
        return result(response);
      };
      for (let from = 0; ; from += 250) {
        const page = activeTab==="log" ? result(await client.from("posts").select("id,body,image_urls,created_at")
          .eq("author_id",user.id).eq("group_feed_only",false).eq("moderation_status","visible")
          .order("created_at",{ascending:false}).order("id").range(from,from+249)) : await schedulePage(from);
        if (version !== listRequest) return;
        rows.push(...page);
        if (page.length < 250) break;
      }
      if(activeTab==="log"){
        const {withMedia}=await import("/assets/home/media.js");
        await Promise.all(rows.map(post=>withMedia(client,post)));
        if(version!==listRequest) return;
      }
      if (historyTab) {
        rows.sort((a,b) => {
          const aUpcoming = isUpcoming(a), bUpcoming = isUpcoming(b);
          if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
          const delta = Date.parse(a.start_time) - Date.parse(b.start_time);
          return aUpcoming ? delta : -delta;
        });
      }
      events = rows;
      scheduleState = "ready";
    } catch {
      if (version !== listRequest) return;
      scheduleState = "error";
    }
    renderSchedule();
  }

  function selectTab(name) {
    activeTab = name;
    for (const tab of document.querySelectorAll(".profile-tabs [role=tab]")) {
      const selected = tab.id === "tab-" + name;
      tab.setAttribute("aria-selected",String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    $("#event-list").setAttribute("aria-labelledby","tab-" + name);
    loadEvents();
  }
  for (const tab of document.querySelectorAll(".profile-tabs [role=tab]")) {
    tab.onclick = () => selectTab(tab.id.slice(4));
    tab.onkeydown = event => {
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      event.preventDefault();
      const names=["schedule","history","log"];
      const target=event.key==="Home"?"schedule":event.key==="End"?"log":names[(names.indexOf(activeTab)+(event.key==="ArrowRight"?1:2))%3];
      selectTab(target);
      $("#tab-" + target).focus();
    };
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && user) loadEvents();
  });

  function setRoute(params = {}) {
    const query = new URLSearchParams(params).toString();
    history.replaceState(null,"",location.pathname + (query ? "?" + query : ""));
  }
  function showPanel(selector, title) {
    panelRequest++;
    for (const panel of sheet.querySelectorAll(":scope > form,:scope > div:not(.sheet-head)")) panel.hidden = true;
    status.textContent = "";
    $("#action-title").textContent = title;
    $(selector).hidden = false;
    if (!sheet.open) sheet.showModal();
    return panelRequest;
  }
  function authorize(action) {
    if (user && !user.user_metadata?.web_profile_setup) return true;
    pendingAction = action;
    $("#account-button").click();
    return false;
  }
  function resetSheet() {
    ++panelRequest;
    pendingAction = null;
    setRoute();
    status.textContent = "";
  }
  sheet.addEventListener("close", () => { if (!sheet.open && !pendingAction) resetSheet(); });
  sheet.addEventListener("cancel",event => { if (writing) event.preventDefault(); });
  $("#menu-toggle").onclick = () => { drawer.showModal(); $("#menu-toggle").setAttribute("aria-expanded","true"); };
  drawer.addEventListener("close",() => $("#menu-toggle").setAttribute("aria-expanded","false"));
  matchMedia("(min-width:781px)").addEventListener("change", e => { if (e.matches && drawer.open) drawer.close(); });
  document.addEventListener("click",event => {
    const closer = event.target.closest("[data-close]");
    if (closer) { if (!writing) closer.closest("dialog").close(); return; }
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action) navigate(action);
    if (event.target === drawer && event.clientX > drawer.getBoundingClientRect().right) drawer.close();
  });
  function navigate(action) {
    closeConnect();
    if (drawer.open) drawer.close();
    if (action === "profile" || action === "schedule") {
      if (action === "schedule") selectTab("schedule");
      const target = action === "schedule" ? $("#schedule") : $("#main");
      target.focus(); target.scrollIntoView({block:"start"}); return;
    }
    if (action === "join") { showPanel("#join-form","Join by link"); return; }
    setRoute({action});
    if (!authorize(() => navigate(action))) return;
    if (action === "host") {
      showPanel("#host-form","Create event");
      const city=localStorage.getItem("awn-city");
      host.elements.city.value=city==="DFW"?"Dallas":city || "";
      if(host.elements.category.length===1) client.from("categories").select("id,name").eq("is_active",true).order("name").then(({data})=>{
        if(data) host.elements.category.replaceChildren(new Option("Other",""),...data.map(c=>new Option(c.name,c.id)));
      });
    }
    if (action === "post") showPanel("#post-form","Create post");
    if (action === "payouts") showPayouts();
  }
  async function submit(task) {
    if (writing) return;
    const owner = identity;
    writing = true;
    sheet.querySelectorAll("button").forEach(node => { node.disabled = true; });
    status.textContent = "Working…";
    try { await task(owner); }
    catch (error) { if (owner === identity) status.textContent = error.message || "Something went wrong. Please try again."; }
    finally { writing = false; sheet.querySelectorAll("button").forEach(node => { node.disabled = false; }); }
  }
  function confirm(title, message, event) {
    showPanel("#confirmation",title);
    const panel = $("#confirmation");
    panel.replaceChildren(element("p",message));
    if (event?.visibility === "public") {
      const link = element("input");
      link.readOnly = true;
      link.setAttribute("aria-label","Shareable event link");
      link.value = location.origin + "/web/events/" + event.id;
      panel.append(link, button("Copy event link", async () => {
        try { await navigator.clipboard.writeText(link.value); status.textContent = "Link copied."; }
        catch { link.select(); status.textContent = "Select and copy your event link."; }
      },"btn outline"));
    }
    panel.append(button("Done",() => sheet.close()));
  }
  const host = $("#host-form");
  host.elements.admission.onchange = () => {
    const paid = host.elements.admission.value === "paid";
    $("#price-field").hidden = !paid;
    host.elements.price.required = paid;
  };
  host.onsubmit = event => {
    event.preventDefault();
    submit(async owner => {
      const fields = host.elements, start = new Date(fields.start.value);
      const end = fields.end.value && new Date(fields.end.value);
      if (!fields.title.value.trim() || !fields.venue.value.trim()) throw new Error("Enter an event name and location.");
      if (start <= today() || (end && end <= start)) throw new Error("Choose a future start and an end after the start.");
      const paid = fields.admission.value === "paid";
      if (paid) {
        const stripe = result(await client.from("stripe_connect_accounts").select("details_submitted,charges_enabled,payouts_enabled").eq("user_id",owner).maybeSingle());
        if (!stripe?.details_submitted || !stripe.charges_enabled || !stripe.payouts_enabled)
          throw new Error("An active Stripe payout account is required to publish a paid event.");
      }
      if (identity !== owner) return;
      const {uploadPhoto}=await import("/assets/home/media.js");
      const image_url=await uploadPhoto(client,owner,fields.cover?.files[0],"events","events/"+crypto.randomUUID());
      if(identity!==owner) return;
      const created = result(await client.rpc("create_current_user_event",{p_event:{
        image_url,
        title:fields.title.value.trim(), city:fields.city.value.trim(),
        category_ids:fields.category.value?[fields.category.value]:[], location_name:fields.venue.value.trim(), description:fields.description.value.trim(),
        event_type:"standard", visibility:"public", status:"published", start_time:start.toISOString(), end_time:end ? end.toISOString() : null,
        timezone:Intl.DateTimeFormat().resolvedOptions().timeZone, capacity:fields.capacity.value ? Number(fields.capacity.value) : null,
        is_free:!paid, price_cents:paid ? Math.round(Number(fields.price.value)*100) : 0, currency:"USD"
      }}));
      if (identity !== owner) return;
      host.reset(); fields.admission.onchange();
      selectTab("history");
      confirm("Event published",created.title + " is in your hosted event history.",created);
    });
  };
  const post = $("#post-form");
  let postId;
  post.elements.body.oninput = () => { postId = null; };
  post.onsubmit = event => {
    event.preventDefault();
    submit(async owner => {
      const body = post.elements.body.value.trim();
      if (!body) throw new Error("Write something before publishing.");
      postId ||= crypto.randomUUID();
      const id=postId;
      const {uploadPhoto}=await import("/assets/home/media.js");
      const image=await uploadPhoto(client,owner,post.elements.picture?.files[0],"posts","posts/"+id);
      if(identity!==owner) return;
      result(await client.from("posts").upsert({id,author_id:owner,author_kind:"user",body,image_urls:image?[image]:[],video_urls:[],media_kind:image?"image":null},{onConflict:"id",ignoreDuplicates:true}));
      if (identity !== owner) return;
      post.reset(); postId = null;
      selectTab("log");
      confirm("Post published","Your post is now on your Awnbeat profile.");
    });
  };
  function inviteId(input) {
    try {
      const url = new URL(input.trim(),location.origin);
      if (![location.origin,"https://awnbeat.com","https://www.awnbeat.com"].includes(url.origin)) return null;
      const match = /^\/(?:web\/)?(events|tournaments)\/([\w-]{1,160})\/?$/.exec(url.pathname);
      return match && {kind:match[1], id:match[2]};
    } catch { return null; }
  }
  $("#join-form").onsubmit = event => {
    event.preventDefault();
    const invite = inviteId(event.target.elements.link.value);
    if (!invite) { status.textContent = "Paste an Awnbeat event invitation link."; return; }
    if (invite.kind === "tournaments") { location.assign("/web/tournaments/" + invite.id); return; }
    openInvite(invite.id);
  };
  async function openInvite(id, checkoutReturned = false) {
    setRoute({join:id});
    const token = showPanel("#event-panel","Event invitation");
    const panel = $("#event-panel");
    panel.replaceChildren();
    status.textContent = "Loading event…";
    try {
      if (!client) throw new Error("Event access is unavailable. Refresh to try again.");
      const listed = activeTab==="log"?null:events.find(item => item.id === id);
      const query = client.from("events").select(inviteFields).eq(uuid.test(id) ? "id" : "public_link_slug",id);
      const event = result(await query.eq("status", listed?.status || "published").maybeSingle());
      if (token !== panelRequest) return;
      if (!event) {
        status.textContent = user ? "This invitation is unavailable to your account." : "Sign in to check this invitation.";
        if (!user) showInviteAuthButtons(panel,id);
        return;
      }
      if(event.event_type==="tournament" && event.visibility==="public"){
        status.textContent="";
        panel.append(element("h3",event.title),button("View tournament",()=>location.assign("/web/tournaments/"+event.id)));
        return;
      }
      const roster = event.event_type === "game" && event.is_match_setup_enabled;
      const [rsvp, player] = user ? await Promise.all([
        client.from("event_rsvps").select("status,team_number").eq("event_id",event.id).eq("user_id",user.id).maybeSingle().then(result),
        roster && event.match_requires_host_approval ? client.from("event_match_players").select("approval_status").eq("event_id",event.id).eq("user_id",user.id).maybeSingle().then(result) : null
      ]) : [];
      if (token !== panelRequest) return;
      const start = new Date(event.start_time);
      const paid = !event.is_free || event.requires_payment || event.price_cents > 0;
      const full = event.capacity > 0 && event.attendee_count >= event.capacity;
      status.textContent = "";
      panel.append(element("h3",event.title),element("p",start.toLocaleString(undefined,{dateStyle:"full",timeStyle:"short"})));
      if (event.location_name) panel.append(element("p",event.location_name));
      if (event.description) panel.append(element("p",event.description));
      if (event.visibility === "public" && event.status === "published") {
        const details = element("a","View event page","text-btn");
        details.href = "/web/events/" + event.id;
        panel.append(details);
      }
      if (["canceled","cancelled"].includes(event.status)) { panel.append(element("p","This event was canceled.")); return; }
      if (event.creator_id === user?.id) { panel.append(element("p",isUpcoming(event) ? "You’re hosting this event." : "You hosted this event.")); return; }
      if (rsvp?.status === "going" || (activeTab!=="log" && events.some(item => item.id === event.id))) {
        panel.append(element("p",isUpcoming(event) ? "You’re going. This event is on your schedule." : "You joined this event."));
        if (checkoutReturned) { $("#page-status").textContent = ""; selectTab("schedule"); }
        return;
      }
      if (checkoutReturned && user && paid) {
        panel.append(element("p","Your registration hasn’t been confirmed yet. Check again after Stripe processes your payment."),
          button("Check registration",() => openInvite(id,true),"btn outline"));
        return;
      }
      if (["waitlist","waitlisted"].includes(rsvp?.status)) { panel.append(element("p","You’re on the waitlist.")); return; }
      if (event.completed_at || start <= today()) { panel.append(element("p","Registration has closed.")); return; }
      if (!["standard","game","class"].includes(event.event_type)) { panel.append(element("p","Use the competition event page for registration details.")); return; }
      if (!user || user.user_metadata?.web_profile_setup) {
        showInviteAuthButtons(panel,id);
        return;
      }
      const approval = roster && event.match_requires_host_approval && player?.approval_status !== "approved";
      if (approval && rsvp?.status === "interested") { panel.append(element("p","Your request is with the host.")); return; }
      let team;
      if (roster && event.match_team_assignment_mode === "player_choice" && player?.approval_status !== "approved") {
        const label = element("label","Team");
        team = element("select");
        const count = Math.max(2,Math.ceil(event.match_player_capacity/event.match_team_size));
        for (let n=1; Number.isFinite(count) && n<=count; n++) team.add(new Option("Team " + n,n));
        label.append(team); panel.append(label);
      }
      const checkout = paid && !approval;
      const label = approval ? "Request to join" : checkout ? "Continue to checkout" : full && !roster ? "Join waitlist" : "Join event";
      panel.append(element("p",paid ? "Admission · " + currency(event.price_cents,event.currency) : "Free admission"),
        button(label,() => submit(async owner => {
          const teamNumber = team ? Number(team.value) : rsvp?.team_number || null;
          if (checkout) {
            const returnUrl = location.origin + "/dashboard/?join=" + event.id;
            const link = await stripeLink("create-event-checkout",{eventId:event.id,teamNumber,
              successUrl:returnUrl + "&payment=success", cancelUrl:returnUrl + "&payment=cancelled"});
            if (identity === owner) location.assign(link);
            return;
          }
          let answer;
          if (roster) {
            const params = {p_event_id:event.id,p_team_number:teamNumber,p_notes:null};
            if (!event.pay_what_you_can) params.p_guest_count = 0;
            answer = result(await client.rpc(event.pay_what_you_can ? "join_optional_price_game" : "request_game_event_join",params));
          } else {
            answer = result(await client.rpc("join_web_event",{p_event_id:event.id}));
          }
          if (identity !== owner) return;
          if (answer.status === "going") { selectTab("schedule"); confirm("You’re going",event.title + " is on your schedule."); }
          else if (answer.status === "interested") confirm("Request sent","The host will review your request.");
          else if (answer.status === "waitlist") confirm("You’re on the waitlist","Your place on the waitlist has been saved.");
          else throw new Error("We couldn’t confirm your registration. Reopen the invitation to check your status.");
        })));
    } catch (error) {
      if (token === panelRequest) {
        status.textContent = error.message || "This event could not be opened.";
        panel.append(button("Try again",() => openInvite(id),"text-btn"));
      }
    }
  }
  function showInviteAuthButtons(panel,id) {
    function authenticate(mode) {
      if (user && !user.user_metadata?.web_profile_setup) { openInvite(id); return; }
      pendingAction = () => openInvite(id);
      document.dispatchEvent(new CustomEvent("awn-invite-auth",{detail:mode}));
    }
    if (user) panel.append(button("Finish profile to join",() => authenticate()));
    else panel.append(button("Create account to join",() => authenticate("signup")),
      button("Sign in to join",() => authenticate("signin"),"btn outline"));
  }
  let connectInstance;
  function closeConnect() {
    if ($("#connect-screen").hidden) return;
    $("#connect-mount").replaceChildren();
    $("#connect-screen").hidden = true;
    $(".profile-card").hidden = false;
    $("#schedule").hidden = false;
    connectInstance?.logout().catch(() => {});
    connectInstance = null;
  }
  async function openConnect(component, setup) {
    await submit(async owner => {
      if (setup) await callPaymentFunction("create-connect-account",setup);
      const getSession = () => callPaymentFunction("create-connect-account-session",{component});
      const [session, sdk] = await Promise.all([getSession(),import("/assets/vendor/stripe-connect-3.5.1/pure.esm.js")]);
      if (owner !== identity) return;
      let firstSecret = session.clientSecret;
      const instance = sdk.loadConnectAndInitialize({
        publishableKey:session.publishableKey,
        fetchClientSecret:async () => {
          if (identity !== owner) throw new Error("Payout session has ended.");
          if (!firstSecret) {
            if (connectInstance !== instance) throw new Error("Payout session has ended.");
            return (await getSession()).clientSecret;
          }
          const secret = firstSecret;
          firstSecret = null;
          return secret;
        }
      });
      connectInstance = instance;
      const setupMode = component === "onboarding";
      const embed = instance.create(setupMode ? "account-onboarding" : "payouts");
      if (setupMode) {
        embed.setCollectionOptions({fields:"currently_due",requirements:{exclude:session.onboardingExcludedRequirements || []}});
        embed.setOnExit(() => { if (connectInstance === instance) backToPayouts(true); });
      }
      embed.setOnLoadError(() => {
        if (connectInstance === instance) $("#connect-status").textContent = "Stripe could not load. Return to payouts to try again.";
      });
      sheet.close();
      $(".profile-card").hidden = true;
      $("#schedule").hidden = true;
      $("#connect-screen").hidden = false;
      $("#connect-status").textContent = "";
      $("#connect-title").textContent = setupMode ? "Payout setup" : "Bank details and payouts";
      $("#connect-mount").replaceChildren(embed);
      $("#connect-title").focus();
    });
  }
  async function backToPayouts(refresh) {
    const owner = identity;
    closeConnect();
    if (refresh) {
      try { await callPaymentFunction("refresh-connect-account",{}); }
      catch { if (owner === identity) $("#page-status").textContent = "Payout verification may take a moment to update."; }
    }
    if (owner && owner === identity) navigate("payouts");
  }
  $("#back-payouts").onclick = () => backToPayouts(true);
  function setupControls(panel) {
    const form = element("form");
    const typeLabel = element("label","Account type");
    const type = element("select");
    type.add(new Option("Individual","individual"));
    type.add(new Option("Company","company"));
    typeLabel.append(type);
    const countryLabel = element("label","Country (two-letter code)");
    const country = element("input");
    country.value = "US"; country.pattern = "[A-Za-z]{2}"; country.maxLength = 2; country.required = true;
    countryLabel.append(country);
    const start = element("button","Set up payouts with Stripe","btn primary");
    form.append(typeLabel,countryLabel,start);
    form.onsubmit = event => {
      event.preventDefault();
      openConnect("onboarding",{embedded:true,type:type.value,country:country.value.toUpperCase(),email:user.email});
    };
    panel.append(form);
  }
  async function showPayouts() {
    const token = showPanel("#payout-panel","Payout dashboard");
    const panel = $("#payout-panel");
    panel.replaceChildren();
    status.textContent = "Loading payouts…";
    try {
      const [account, payouts] = await Promise.all([
        client.from("stripe_connect_accounts").select("account_type,details_submitted,charges_enabled,payouts_enabled").eq("user_id",user.id).maybeSingle().then(result),
        client.from("host_payouts").select("id,net_transfer_cents,currency,status,created_at").eq("host_user_id",user.id)
          .order("created_at",{ascending:false}).limit(50).then(result)
      ]);
      if (token !== panelRequest) return;
      status.textContent = "";
      panel.append(element("h3","Stripe account"),element("p",!account ? "You haven’t connected a payout account." :
        account.payouts_enabled ? "Your account can receive payouts." : "Payouts are pending account setup or verification."));
      if (!account) setupControls(panel);
      else if (!account.details_submitted || !account.charges_enabled || !account.payouts_enabled) panel.append(button("Continue payout setup",() => openConnect("onboarding")));
      else panel.append(button("Bank details and payouts",() => openConnect("payouts"),"btn outline"));
      if (account?.details_submitted && (!account.account_type || account.account_type === "express")) {
        panel.append(button("Open Stripe dashboard",() => submit(async owner => {
          const url = await stripeLink("create-connect-dashboard-link",{});
          if (owner === identity) location.assign(url);
        }),"btn outline"));
      }
      panel.append(element("h3","Recent payouts"));
      if (!payouts.length) panel.append(element("p","Your payouts will appear here."));
      for (const payout of payouts) {
        const row = element("div",null,"payout-row");
        const amount = element("strong",currency(payout.net_transfer_cents,payout.currency));
        amount.append(element("small",format(new Date(payout.created_at),{dateStyle:"medium"})));
        row.append(amount,element("span",payout.status.replaceAll("_"," ")));
        panel.append(row);
      }
    } catch (error) {
      if (token !== panelRequest) return;
      status.textContent = error.message || "Could not load your payouts.";
      panel.append(button("Try again",showPayouts,"text-btn"));
    }
  }
  function route() {
    const params = new URLSearchParams(location.search);
    const id = params.get("join");
    if (id && /^[\w-]{1,160}$/.test(id)) {
      const payment = params.get("payment");
      if (payment === "success") $("#page-status").textContent = "Back from checkout. Your event appears on your schedule once payment is confirmed.";
      if (payment === "cancelled") $("#page-status").textContent = "You left checkout. You can return when you’re ready.";
      openInvite(id,payment === "success");
    } else if (["host","post","payouts"].includes(params.get("action"))) navigate(params.get("action"));
  }
  let authReady = false, routeAfterAuth = false;
  $("#auth-dialog").addEventListener("close",() => {
    if ($("#auth-dialog").open || (!authReady && !pendingAction)) return;
    const resume = pendingAction;
    pendingAction = null;
    if (routeAfterAuth) {
      routeAfterAuth = false;
      if (user || new URLSearchParams(location.search).has("join")) route();
      else setRoute();
    } else if (user && !user.user_metadata?.web_profile_setup) resume?.();
    else if (!sheet.open) setRoute();
  });
  document.addEventListener("awn-account",({detail}) => {
    client = detail.client;
    const previous = identity;
    user = detail.user;
    document.body.classList.toggle("member-dashboard",!!user);
    if(user && !$(".atmosphere-field"))document.body.insertAdjacentHTML("afterbegin",'<div aria-hidden="true" class="atmosphere-field"></div>');
    identity = user?.id || null;
    if (identity !== previous) {
      if (previous) {
        closeConnect();
        ++panelRequest;
        pendingAction = null;
        sheet.close(); host.reset(); host.elements.admission.onchange(); post.reset(); postId = null;
        $("#payout-panel").replaceChildren(); $("#event-panel").replaceChildren(); $("#confirmation").replaceChildren();
        $("#page-status").textContent = "";
      }
      paintProfile();
      selectTab("schedule");
    }
    if (user && (identity !== previous || user.user_metadata?.name !== $("#profile-name").textContent)) {
      const id = user.id;
      setTimeout(async () => {
        const {data,error} = await client.from("users").select("name,username,username_claimed_at,bio,city,photo_url,followers_count,following_count,interests").eq("id",id).maybeSingle();
        if (identity === id && !error && data) paintProfile(data);
      },0);
    }

  });
  document.addEventListener("awn-auth-ready",() => {
    authReady = true;
    if ($("#auth-dialog").open) routeAfterAuth = true;
    else if (!sheet.open && !pendingAction) route();
  },{once:true});
  renderSchedule();
})();
