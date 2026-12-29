import { previewCard } from "./cards.js";
import { withMedia, uploadPhoto } from "./media.js";
import { $, icon, panel, inside, feedback, task, read, escape as esc, format, photo } from "./ui.js";
import { sports, metros } from "./catalog.js";

const button = (id, label) => `<button id="${id}" class="pill outline">${label}</button>`;
const link = (url, label) => `<a class="pill outline" href="${esc(url)}">${esc(label)}</a>`;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const local = (key, fallback = []) =>
  JSON.parse(localStorage.getItem("awn-preview-" + key) || "null") || fallback;
const store = (key, data) => localStorage.setItem("awn-preview-" + key, JSON.stringify(data));
const names = "id,name,username,username_claimed_at,city,bio,photo_url";
const memberName = (row) => row?.name || "Member";
const memberHandle = (row) => row?.username_claimed_at && row.username ? "@" + row.username : "";
const options = (list) => list.map((label) => `<option>${esc(label)}</option>`).join("");

export function navigation(state, city, params, signIn) {
  const { client, user, preview } = state;
  const nav = $(".member-nav");
  nav.innerHTML =
    `<button class="pill glass-ring" id="create" aria-label="Create">Create</button>` +
    [
      ["messages", "chat", "Messages"],
      ["alerts", "bell", "Notifications"],
      ["profile", "profile", "Profile"],
    ]
      .map(
        ([id, i, label]) =>
          `<button class="icon" id="${id}" aria-label="${label}" title="${label}">${icon(i)}</button>`,
      )
      .join("");
  if (!user) {
    for (const action of nav.querySelectorAll("button")) action.onclick = signIn;
    $("#profile").setAttribute("aria-label", "Sign in");
    $("#profile").title = "Sign in";
    return;
  }
  const uid = user.id;
  let revision = 0;
  const run = async (fn) => {
    const version = ++revision;
    panel("Awnbeat", "Loading…");
    try {
      await fn(() => revision === version);
    } catch (error) {
      if (version === revision)
        panel("Unavailable", "<p>" + esc(error.message || "Couldn’t load this page.") + "</p>");
    }
  };
  $("#panel").addEventListener("close", () => ++revision);
  $("#create").onclick = () => {
    panel(
      "Create",
      ["Event", "Group", "League", "Tournament", "Profile post"]
        .map((label, i) => button("new" + i, label))
        .join(""),
    );
    [...inside.children].forEach((b) => (b.onclick = () => compose(b.textContent)));
  };
  function compose(kind) {
    if (!preview && ["Event", "Profile post"].includes(kind)) {
      location.assign("/dashboard/?action=" + (kind === "Event" ? "host" : "post"));
      return;
    }
    const tournament = kind === "Tournament",
      league = kind === "League",
      post = kind === "Profile post";
    const event = tournament || kind === "Event";
    panel(
      "Create " + kind.toLowerCase(),
      `<form>${
        post
          ? ""
          : `
      <label>Name<input name="title" required maxlength="50"></label>
      <label>City<input name="city" value="${city.value === "DFW" ? "Dallas" : esc(city.value)}" required maxlength="70"></label>
      <label>Activity<select name="sport">${options(sports)}</select></label>
      ${event ? '<label>Venue<input name="venue" required maxlength="180"></label>' : ""}
      ${league || event ? '<label>Starts<input type="datetime-local" required name="start"></label>' : ""}
      ${league ? '<label>Season ends<input type="datetime-local" required name="end"></label>' : ""}
      ${tournament ? '<label>Teams<input type="number" min="2" max="64" value="8" name="teams" required></label><label>Players per team<input type="number" min="1" max="50" value="2" name="players" required></label>' : ""}`
      }
      <label>${post ? "Post" : "Description"}<textarea rows="3" name="body" required maxlength="1000"></textarea></label>
      <small>${preview ? "Only saved in this local preview." : league ? "Public league with free individual and team registration." : tournament ? "Public, free, one-day single elimination." : "Anyone can find and join this public group."}</small>
      <button class="primary">${preview ? "Save preview" : "Publish"}</button></form>`,
    );
    task(inside.querySelector("form"), async (data) => {
      const input = Object.fromEntries(data);
      if (!input.body.trim() || (!post && !input.title.trim())) throw Error("Fill in the required fields.");
      const start = input.start && new Date(input.start);
      if (start && (start <= new Date() || (league && new Date(input.end) <= start)))
        throw Error("Choose a future start and a later end.");
      if (preview) {
        store("created", [{ ...input, kind, created_at: new Date().toISOString() }, ...local("created")]);
        showProfile(uid);
        return;
      }
      const group = {
        p_name: input.title.trim(),
        p_city: input.city.trim(),
        p_category: input.sport,
        p_description: input.body,
        p_tags: [input.sport],
      };
      let row;
      if (league)
        row = await read(
          client.rpc("create_current_user_league", {
            p_group: group,
            p_league: {
              sport: input.sport,
              season_starts_at: start.toISOString(),
              season_ends_at: new Date(input.end).toISOString(),
              registration_mode: "both",
            },
          }),
        );
      else if (tournament)
        row = await read(
          client.rpc("create_current_user_tournament", {
            p_event: {
              title: input.title.trim(),
              description: input.body,
              city: input.city,
              location_name: input.venue,
              visibility: "public",
              status: "published",
              start_time: start.toISOString(),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              is_free: true,
              price_cents: 0,
              currency: "USD",
            },
            p_tournament: { team_limit: +input.teams, players_per_team: +input.players, duration_days: 1 },
          }),
        );
      else row = await read(client.rpc("create_current_user_group", group));
      location.assign(
        tournament ? "/web/tournaments/" + row.event_id : (league ? "/web/leagues/" : "/groups/") + row.id,
      );
    });
  }

  $("#profile").onclick = () => showProfile(uid);
  function showProfile(id) {
    run(async (active) => {
      const me = id === uid;
      const person = preview
        ? local("profile", { name: "Jordan Lee", city: city.value, bio: "Volleyball and weekend runs." })
        : await read(client.from("users").select(names).eq("id", id).single());
      const posts = preview
        ? local("created")
            .filter((p) => p.kind === "Profile post")
            .concat([{ body: "First morning run with the new crew!", created_at: new Date() }])
        : await read(
            client
              .from("posts")
              .select("id,body,created_at,image_urls,likes_count,comments_count")
              .eq("author_id", id)
              .eq("group_feed_only", false)
              .eq("moderation_status", "visible")
              .order("created_at", { ascending: false })
              .limit(50),
          );
      if (!preview) await Promise.all(posts.map((p) => withMedia(client, p)));
      const following =
        !me &&
        (await read(
          client.from("user_follows").select("id").eq("follower_id", uid).eq("following_id", id).maybeSingle(),
        ));
      if (!active()) return;
      const joined = preview
        ? Object.keys(metros)
            .flatMap((await import("./preview.js")).samples)
            .filter((i) => local("joined").includes(i.id))
        : [];
      if (!active()) return;
      panel(
        memberName(person),
        `
        <div class="member-profile-heading">
          <span class="member-handle">${esc(memberHandle(person))}</span>
          ${me ? button("edit", "Edit profile") : ""}
        </div>
        ${photo(person.photo_url) ? `<img class="member-picture" src="${photo(person.photo_url)}" alt="">` : ""}
        ${person.city ? `<p>${esc(person.city)}</p>` : ""}
        <p>${esc(person.bio)}</p>
        <div class="line">${
          me
            ? button("make-post", "Create post") +
              (preview
                ? link("/", "Exit preview")
                : link("/dashboard/", "Schedule & payouts") + button("account", "Account"))
            : button("follow", following ? "Unfollow" : "Follow") + button("dm", "Message")
        }</div>
        ${
          preview
            ? `<h3>Schedule & groups</h3>${joined.map((i) => previewCard(i, { involved: true })).join("")}
          ${local("created")
            .filter((i) => i.title)
            .map((i) => `<p>${esc(i.title)} · ${esc(i.kind)}</p>`)
            .join("")}`
            : ""
        }
        <h3>Activity log</h3>${
          posts
            .map(
              (p) => `<article class="entry"><small>${format(p.created_at)}</small><p>${esc(p.body)}</p>
          ${(p.image_urls || [])
            .filter(photo)
            .map((url) => `<img loading="lazy" src="${photo(url)}" alt="">`)
            .join("")}${!preview ? link("/posts/" + p.id, "View post & comments") : ""}</article>`,
            )
            .join("") || "<p>No posts yet.</p>"
        }`,
      );
      if (!me) {
        $("#dm").onclick = () => conversation(person);
        task($("#follow"), async () => {
          const pair = { follower_id: uid, following_id: id };
          await read(
            following
              ? client.from("user_follows").delete().match(pair)
              : client.from("user_follows").insert(pair),
          );
          showProfile(id);
        });
        return;
      }
      $("#make-post").onclick = () => compose("Profile post");
      if (!preview)
        $("#account").onclick = () => {
          $("#panel").close();
          $("#account-button").click();
        };
      $("#edit").onclick = () => {
        panel(
          "Edit profile",
          `<form>${memberHandle(person) ? `<span class="edit-profile-handle">${esc(memberHandle(person))}</span>` : ""}
          <label>Display name<input name="name" maxlength="50" value="${esc(person.name)}" required></label>
          <label>City<input name="city" maxlength="70" value="${esc(person.city)}"></label>
          ${preview ? "" : '<label>Profile photo<input name="picture" type="file" accept="image/jpeg,image/png,image/webp"></label>'}
          <label>Bio<textarea name="bio" rows="3" maxlength="250">${esc(person.bio)}</textarea></label><button class="primary">Save changes</button></form>`,
        );
        task(inside.querySelector("form"), async (data) => {
          if (!data.get("name").trim()) throw Error("Enter your name.");
          if (preview) store("profile", Object.fromEntries(data));
          else {
            const url = await uploadPhoto(client, uid, data.get("picture"), "profiles", "profiles/" + uid);
            data.delete("picture");
            if (url) data.set("photo_url", url);
            await read(
              client.from("users").update(Object.fromEntries(data)).eq("id", uid).select("id").single(),
            );
          }
          showProfile(uid);
        });
      };
    });
  }
  function showPost(id) {
    run(async (active) => {
      const target = { target_type: "post", target_id: id };
      const like = { ...target, user_id: uid };
      const [post, comments, liked] = await Promise.all([
        read(
          client
            .from("posts")
            .select("author_id,body,image_urls,video_urls,created_at")
            .eq("id", id)
            .eq("moderation_status", "visible")
            .single(),
        ),
        read(
          client
            .from("comments")
            .select("body,created_at,users!comments_user_id_fkey(name)")
            .match(target)
            .eq("is_private", false)
            .order("created_at")
            .limit(200),
        ),
        read(client.from("likes").select("id").match(like).maybeSingle()),
      ]);
      await withMedia(client, post);
      if (!active()) return;
      panel(
        "Activity",
        `<article class="entry"><small>${format(post.created_at)}</small><p>${esc(post.body)}</p>
        ${(post.image_urls || [])
          .filter(photo)
          .map((url) => `<img src="${photo(url)}" alt="">`)
          .join("")}
        ${(post.video_urls || [])
          .filter(photo)
          .map((url) => `<video src="${photo(url)}" controls></video>`)
          .join("")}</article>
        <div class="line">${link("/profile/" + post.author_id, "View profile")}${button("like", liked ? "Unlike" : "Like")}</div>
        <h3>Comments</h3>${comments.map((c) => `<article class="entry"><strong>${esc(memberName(c.users))}</strong><p>${esc(c.body)}</p></article>`).join("")}
        <form><label>Public comment<input required name="comment" maxlength="1000"></label><button class="primary">Post comment</button></form>`,
      );
      task($("#like"), async () => {
        await read(liked ? client.from("likes").delete().match(like) : client.from("likes").insert(like));
        if (active()) showPost(id);
      });
      task(inside.querySelector("form"), async (data) => {
        await read(
          client.from("comments").insert({ ...like, body: data.get("comment").trim(), is_private: false }),
        );
        if (active()) showPost(id);
      });
    });
  }
  $("#alerts").onclick = () =>
    run(async (active) => {
      const rows = preview
        ? [{ title: "Sunrise Run Club", body: "Our next run starts at 9 am.", created_at: new Date() }]
        : await read(
            client
              .from("notifications")
              .select("id,title,body,read_at,created_at,event_id,group_id")
              .eq("user_id", uid)
              .order("created_at", { ascending: false })
              .limit(60),
          );
      if (!active()) return;
      panel(
        "Notifications",
        rows
          .map(
            (
              n,
            ) => `<article class="entry"><strong>${esc(n.title)}</strong><p>${esc(n.body)}</p><small>${format(n.created_at)}</small>
      ${n.event_id ? link("/dashboard/?join=" + n.event_id, "View event") : n.group_id ? link("/groups/" + n.group_id, "View group") : ""}</article>`,
          )
          .join("") || "You’re all caught up.",
      );
      if (!preview && rows.some((n) => !n.read_at)) {
        inside.insertAdjacentHTML("afterbegin", button("mark", "Mark as read"));
        task($("#mark"), async () => {
          await read(
            client
              .from("notifications")
              .update({ read_at: new Date().toISOString(), is_read: true })
              .eq("user_id", uid)
              .in(
                "id",
                rows.filter((n) => !n.read_at).map((n) => n.id),
              ),
          );
          $("#mark").remove();
          feedback("Marked as read.");
        });
      }
    });

  function people(list, showHandles = false) {
    return list
      .map(
        (p) => {
          const handle = showHandles ? memberHandle(p) : "";
          return `<button data-user="${esc(p.id)}" class="line person">${icon("profile")}
            <span>${esc(memberName(p))}${handle ? `<small class="member-handle">${esc(handle)}</small>` : ""}</span>${icon("next")}</button>`;
        },
      )
      .join("");
  }
  $("#messages").onclick = () =>
    run(async (active) => {
      const dialogs = preview
        ? []
        : await read(
            client
              .from("chat_messages")
              .select("sender_id,recipient_id")
              .eq("conversation_kind", "direct")
              .or("sender_id.eq." + uid + ",recipient_id.eq." + uid)
              .order("created_at", { ascending: false })
              .limit(300),
          );
      const ids = [...new Set(dialogs.map((m) => (m.sender_id === uid ? m.recipient_id : m.sender_id)))];
      const users = preview
        ? [{ id: "alex", name: "Alex Morgan" }]
        : ids.length
          ? await read(client.from("users").select(names).in("id", ids))
          : [];
      const chats = preview ? [] : await read(client.rpc("get_my_group_chats"));
      if (!preview) {
        const memberships = await read(
          client.from("group_memberships").select("group_id").eq("user_id", uid).eq("status", "active"),
        );
        const ids = memberships.map((m) => m.group_id);
        if (ids.length) {
          const groups = await read(client.from("groups").select("id,name").in("id", ids));
          const channels = await read(
            client
              .from("group_channels")
              .select("id,group_id,name")
              .in("group_id", ids)
              .eq("is_archived", false),
          );
          for (const group of groups)
            chats.push({ ...group, channel: true, topics: channels.filter((c) => c.group_id === group.id) });
        }
      }
      if (!active()) return;
      const selected = params.get("messages");
      if (!preview && selected && uuid.test(selected)) {
        params.delete("messages");
        const chat = chats.find((c) => c.id === selected);
        const topic = chat?.topics.find((t) => !t.is_archived);
        if (topic) return conversation(chat, topic.id);
        const user = users.find((p) => p.id === selected);
        if (user) return conversation(user);
      }
      panel(
        "Messages",
        `${preview ? "" : '<form><label>Find people<input type="search" required name="q" placeholder="Name or @handle"></label><button class="pill outline">Search</button></form><div id="people"></div>'}
      ${people(users)}${chats
        .map((g, i) =>
          g.topics
            .filter((t) => !t.is_archived)
            .map(
              (t) =>
                `<button class="person line" data-chat="${i}" data-topic="${esc(t.id)}">${icon("Groups")}${esc(g.name)} · ${esc(t.name)}</button>`,
            )
            .join(""),
        )
        .join("")}
      ${!users.length && !chats.length ? "No conversations yet." : ""}`,
      );
      inside.querySelectorAll("[data-user]").forEach((b, i) => (b.onclick = () => conversation(users[i])));
      inside
        .querySelectorAll("[data-chat]")
        .forEach((b) => (b.onclick = () => conversation(chats[b.dataset.chat], b.dataset.topic)));
      if (!preview)
        task(inside.querySelector("form"), async (data) => {
          const query = data.get("q").trim();
          const exactHandle = query.startsWith("@");
          const handle = query.replace(/^@/, "").toLowerCase();
          const validHandle = /^[a-z0-9][a-z0-9_]{2,23}$/.test(handle);
          const displayName = query.replace(/[^\p{L}\p{N} _-]/gu, "").trim();
          if (exactHandle && !validHandle) throw Error("Enter a complete @handle.");
          if (!displayName) throw Error("Enter a name or @handle.");

          const candidates = () => client.from("users").select(names).neq("id", uid).eq("account_status", "active");
          const [handleMatches, nameMatches] = await Promise.all([
            validHandle ? read(candidates().eq("username", handle).not("username_claimed_at", "is", null).limit(1)) : [],
            exactHandle ? [] : read(candidates().ilike("name", "%" + displayName + "%").limit(20)),
          ]);
          const matches = [...handleMatches, ...nameMatches.filter((person) => person.id !== handleMatches[0]?.id)].slice(0, 20);
          if (!active()) return;
          $("#people").innerHTML = people(matches, true) || "No matches.";
          $("#people")
            .querySelectorAll("button")
            .forEach((b, i) => (b.onclick = () => showProfile(matches[i].id)));
          feedback("");
        });
    });
  function conversation(person, topic) {
    run(async (active) => {
      const id = person.id;
      const loadThread = async () =>
        preview
          ? local("messages", [{ body: "Are you coming to volleyball tonight?", sender_id: id }])
          : topic
            ? person.channel
              ? (
                  await read(
                    client
                      .from("group_channel_messages")
                      .select("author_id,content,created_at")
                      .eq("channel_id", topic)
                      .eq("is_deleted", false)
                      .order("created_at", { ascending: false })
                      .limit(200),
                  )
                ).reverse()
              : await read(client.rpc("get_group_chat_messages", { p_topic_id: topic, p_limit: 200 }))
            : (
                await read(
                  client
                    .from("chat_messages")
                    .select("sender_id,body,created_at")
                    .eq("conversation_kind", "direct")
                    .or(
                      `and(sender_id.eq.${id},recipient_id.eq.${uid}),and(sender_id.eq.${uid},recipient_id.eq.${id})`,
                    )
                    .order("created_at", { ascending: false })
                    .limit(200),
                )
              ).reverse();
      if (!active()) return;
      const messages = await loadThread();
      if (!active()) return;
      if (person.channel && messages.length) {
        person.members = await read(
          client
            .from("users")
            .select("id,name")
            .in("id", [...new Set(messages.map((m) => m.author_id))]),
        );
        if (!active()) return;
      }
      panel(
        memberName(person),
        `<div class="line">${button("back", "All messages")}${button("reload", "Refresh")}${!preview && !topic ? button("other", "Profile") : ""}</div>
        <div id="thread"></div>
        <form><input name="text" aria-label="Message" placeholder="Write a message" maxlength="2000" required><button class="primary">Send</button></form>`,
      );
      $("#back").onclick = () => $("#messages").click();
      $("#reload").onclick = () => conversation(person, topic);
      if ($("#other")) $("#other").onclick = () => showProfile(id);
      const thread = $("#thread");
      const draw = (rows) => {
        const atBottom = thread.scrollTop + thread.clientHeight >= thread.scrollHeight - 20;
        thread.innerHTML = rows
          .map(
            (m) => `<p class="${(m.sender_id || m.author_id) === uid ? "mine" : ""}">
          ${topic ? "<small>" + esc(memberName(person.members?.find((p) => p.id === m.author_id))) + "</small><br>" : ""}${esc(m.body || m.content || "Attachment")}</p>`,
          )
          .join("");
        if (atBottom) thread.scrollTop = thread.scrollHeight;
      };
      draw(messages);
      async function refreshThread() {
        if (!active() || !thread.isConnected) return;
        if (!document.hidden) {
          try {
            const rows = await loadThread();
            if (active() && thread.isConnected) draw(rows);
          } catch {
            if (active()) feedback("Can’t refresh messages. Retrying…");
          }
        }
        if (active()) setTimeout(refreshThread, 12000);
      }
      if (!preview) setTimeout(refreshThread, 12000);
      task(inside.querySelector("form"), async (data) => {
        const body = data.get("text").trim();
        if (!body) throw Error("Write a message.");
        if (preview) store("messages", [...messages, { body, sender_id: uid }]);
        else if (person.channel)
          await read(
            client.from("group_channel_messages").insert({
              channel_id: topic,
              group_id: id,
              author_id: uid,
              content: body,
              image_urls: [],
              sent_as_group: false,
            }),
          );
        else if (topic)
          await read(
            client.rpc("send_group_chat_message", { p_chat_id: id, p_topic_id: topic, p_content: body }),
          );
        else
          await read(
            client.from("chat_messages").insert({
              conversation_kind: "direct",
              conversation_id: id,
              recipient_id: id,
              sender_id: uid,
              body,
            }),
          );
        if (active()) conversation(person, topic);
      });
    });
  }
  if (!preview && uuid.test(params.get("profile"))) showProfile(params.get("profile"));
  else if (!preview && uuid.test(params.get("post"))) showPost(params.get("post"));
  else if (params.has("messages")) $("#messages").click();
}
