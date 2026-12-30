import { mappedVenues, mountMap } from "./location-map.js";
import { sections, matches, weekSchedule } from "./feed.js";
import { previewCard } from "./cards.js";
import { setPlanned } from "./listing-plan.js";
import { mediaUrl } from "./media.js";
import { $, icon, panel, task, feedback, escape as esc, read, format } from "./ui.js";
import { metros, kinds, sports, load, guestListings, schedule, savedTables, savedIds, involvementIds } from "./catalog.js";
import { navigation } from "./members.js";

const city = $("#city"),
  search = $(".search input");
const results = $("#results"),
  status = $("#status");
function details(item) {
  if (item.kind === "Locations")
    return [item.type?.replaceAll("_", " "), item.address].filter(Boolean).join(" · ");
  if (item.kind === "Groups") return (item.members_count || 0) + " members";
  return [format(item.start_time || item.season_starts_at), item.location_name || item.status]
    .filter(Boolean)
    .join(" · ");
}
async function locationPanel(item, { client, preview, user }) {
  const query =
    item.latitude != null && item.longitude != null
      ? item.latitude + "," + item.longitude
      : item.address || [item.title, item.city].filter(Boolean).join(", ");
  const amenities = [
    item.is_indoor === true ? "Indoor" : item.is_indoor === false ? "Outdoor" : "",
    item.opening_time && item.closing_time && item.opening_time + " – " + item.closing_time,
    item.has_lighting && "Lighting",
    item.requires_reservation && "Reservation required",
    ...(item.amenities || []),
  ].filter(Boolean);
  panel(
    item.title,
    `<p>${esc(item.address || item.city)}</p><p>${esc(item.description)}</p>
    <small>${esc(amenities.join(" · ").replaceAll("_", " "))}</small>
    ${user ? '<div id="rating"></div>' : ""}<iframe loading="lazy" title="Location map" src="https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed"></iframe>
    <a class="primary" href="https://maps.apple.com/?q=${encodeURIComponent(query)}" target="_blank" rel="noopener">Get directions</a>`,
  );
  if (!user) return;
  const box = $("#rating");
  const key = "awn-preview-rating-" + item.id;
  const args = { p_location_id: item.id };
  const render = (summary) => {
    box.innerHTML = `<small>${summary?.rating ? Number(summary.rating).toFixed(1) + " / 5 · " + summary.review_count + " ratings" : "Rate this location"}</small>
      <div class="line">${[1, 2, 3, 4, 5].map((value) => `<button aria-label="${value} stars" aria-pressed="${value <= summary?.user_rating}">★</button>`).join("")}</div>`;
    box.querySelectorAll("button").forEach((button, i) =>
      task(button, async () => {
        if (preview) localStorage.setItem(key, i + 1);
        const updated = preview
          ? { user_rating: i + 1 }
          : await read(client.rpc("save_play_location_rating", { ...args, p_rating: i + 1 }));
        render(updated);
        feedback("Rating saved.");
      }),
    );
  };
  try {
    render(
      preview
        ? { user_rating: Number(localStorage.getItem(key)) }
        : await read(client.rpc("get_play_location_rating_summary", args)),
    );
  } catch {
    box.textContent = "Ratings are unavailable.";
  }
}
export async function start({ user, client, preview, preferredCity, carousel }) {
  const guest = !user;
  const signIn = () => $("#account-button").click();
  const demo = preview ? await import("./preview.js") : null;
  const params = new URLSearchParams(location.search);
  const state = { items: [], saved: new Set(), user, client, preview };
  let activity = "",
    onlySaved = false,
    expanded = "",
    limit = 18,
    generation = 0,
    errors = [],
    upcoming = [],
    involvedIds = new Set(),
    featuredItem;
  const involvesViewer = (item) => !!(user && item?.id && (
    state.saved.has(item.id) || involvedIds.has(item.id) || item.creator_id === user.id || item.owner_id === user.id
  ));
  city.replaceChildren(
    ...Object.keys(metros).map((name) => new Option(name === "DFW" ? "Dallas-Fort Worth" : name, name)),
  );
  if (!preview) city.prepend(new Option("All locations", ""));
  if (Object.hasOwn(metros, preferredCity)) city.value = preferredCity;
  else if (!preview) city.value = "";
  const filters = $("#filters");
  const savedButton = $("#saved");
  const reset = $("#reset");
  const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  // Both carousels and activities support touch, trackpad, keyboard and mouse.
  const resize = new ResizeObserver((entries) => entries.forEach(({ target }) => target.onscroll?.()));
  function rail(track) {
    const back = track.previousElementSibling,
      forward = track.nextElementSibling;
    const move = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: motion });
    back.onclick = () => move(-1);
    forward.onclick = () => move(1);
    track.onscroll = () => {
      back.hidden = track.scrollLeft < 5;
      forward.hidden = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
    };
    track.onscroll();
    resize.observe(track);
  }
  const moreSports = document.createElement("button");
  function showSports(all) {
    filters.replaceChildren();
    for (const sport of sports.slice(0, all ? sports.length : 8)) {
      const button = document.createElement("button");
      button.dataset.sport = sport;
      button.textContent = sport;
      button.setAttribute("aria-pressed", String(activity === sport));
      button.onclick = guest ? signIn : () => {
        activity = activity === sport ? "" : sport;
        refresh();
      };
      filters.append(button);
    }
    moreSports.textContent = all ? "Less" : "More";
    moreSports.setAttribute("aria-expanded", String(all));
    filters.append(moreSports);
    filters.onscroll?.();
  }
  moreSports.onclick = guest ? signIn : () => {
    const expand = moreSports.getAttribute("aria-expanded") === "false";
    if (!expand && activity && !sports.slice(0, 8).includes(activity)) {
      activity = "";
      refresh();
    }
    showSports(expand);
    const target = expand ? filters.children[8] : moreSports;
    target.focus({ preventScroll: true });
    filters.scrollTo({ left: expand ? target.offsetLeft - 3 : 0, behavior: motion });
  };
  showSports(false);
  rail(filters);
  savedButton.onclick = guest ? signIn : () => {
    onlySaved = !onlySaved;
    refresh();
  };
  reset.onclick = () => {
    activity = search.value = "";
    onlySaved = false;
    refresh();
  };

  function open(item) {
    if (guest) return signIn();
    if (item.href) location.assign(item.href);
    else locationPanel(item, state);
  }
  function suggestion(item) {
    const actual = !!item.id;
    featuredItem = item;
    $(".feature").classList.toggle("glass-ring", involvesViewer(item));
    const area = city.value ? " in " + city.selectedOptions[0].text : "";
    const title = actual
      ? item.title
      : "Discover " + (item.kind === "Groups" ? "communities" : item.kind.toLowerCase()) + area;
    $("#suggestion").setAttribute("aria-live", "polite");
    const heading = guest ? "Featured activities" : "Suggested for you";
    $("#suggestion").innerHTML = `<b>${heading}</b><h1>${esc(title)}</h1>
      <p>${esc(actual ? details(item) || item.city : "Try another activity or change your city to see more suggestions.")}</p>
      <button class="primary">${actual ? "View details" : "Browse activities"}</button>`;
    if (actual && item.description) {
      const text = document.createElement("p");
      text.className = "excerpt";
      text.textContent = item.description;
      $("#suggestion").querySelector("p").after(text);
    }
    $("#suggestion button").onclick = () => (actual ? open(item) : $("#discover").scrollIntoView());
    if (guest) {
      const target = $("#feature-open");
      target.hidden = false;
      target.setAttribute("aria-label", "View " + title);
      target.onclick = signIn;
    }
  }
  function refresh() {
    expanded = "";
    limit = 18;
    render();
  }
  async function save(button, item) {
    button.disabled = true;
    const saved = state.saved.has(item.id);
    try {
      const [table, field, target] = savedTables[item.kind];
      if (preview) demo.toggle("awn-preview-saved", item.id);
      else if (item.kind === "Locations")
        await read(
          client.rpc(saved ? "unsave_location_for_user" : "save_location_for_user", { location_id: item.id }),
        );
      else {
        const values = { user_id: user.id, [field]: item.id };
        if (target) values.target_type = target;
        await read(saved ? client.from(table).delete().match(values) : client.from(table).insert(values));
      }
      if (saved) state.saved.delete(item.id);
      else state.saved.add(item.id);
      if (saved && item.kind === "Events") setPlanned(user.id, item.id, false);
      const top = button.getBoundingClientRect().top;
      const row = button.closest(".feed-row")?.dataset.row;
      const offsets = new Map(
        [...results.querySelectorAll(".feed-row")].map((section) => [
          section.dataset.row,
          section.querySelector(".card-track").scrollLeft,
        ]),
      );
      render();
      for (const section of results.querySelectorAll(".feed-row"))
        section.querySelector(".card-track").scrollLeft = offsets.get(section.dataset.row) || 0;
      const copy = [...results.querySelectorAll(".bookmark")].find(
        (b) => b.dataset.id === item.id && b.closest(".feed-row")?.dataset.row === row,
      );
      if (copy) {
        copy.focus({ preventScroll: true });
        window.scrollBy(0, copy.getBoundingClientRect().top - top);
      }
    } catch {
      status.textContent = "Couldn’t update saved activities. Try again.";
    } finally {
      button.disabled = false;
    }
  }
  function mark(button, item) {
    const saved = state.saved.has(item.id);
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", (saved ? "Unsave " : "Save ") + item.title);
  }
  function appendCards(container, items) {
    container.innerHTML = items
      .map((item) => previewCard(item, {
        involved: involvesViewer(item),
        action: `<button class="bookmark">${icon("save")}</button>`,
      }))
      .join("");
    [...container.children].forEach((card, index) => {
      const item = items[index];
      if (!item.href) card.firstElementChild.onclick = () => open(item);
      const button = card.lastElementChild;
      button.dataset.id = item.id;
      mark(button, item);
      button.onclick = guest ? signIn : () => save(button, item);
    });
  }
  function addRow(name, items) {
    const section = document.createElement("section");
    section.className = "feed-row";
    section.dataset.row = name;
    section.innerHTML = `<h2><button>${esc(name)} ${icon("next")}</button></h2>
     <div class="rail">
     <button class="rail-arrow back" aria-label="Previous ${esc(name)}">${icon("next")}</button>
     <div class="card-track"></div>
     <button class="rail-arrow forward" aria-label="Next ${esc(name)}">${icon("next")}</button>
     </div>`;
    const heading = section.querySelector("h2 button");
    heading.onclick = guest ? signIn : () => {
      expanded = name;
      render();
      results.querySelector("h2 button").focus();
    };
    const track = section.querySelector(".card-track");
    appendCards(track, items.slice(0, 10));
    results.append(section);
    rail(track);
  }
  let removeMap;
  function clearResults() {
    removeMap?.();
    removeMap = null;
    results.querySelectorAll(".card-track").forEach((el) => resize.unobserve(el));
    results.replaceChildren();
  }
  function render() {
    $(".feature").classList.toggle("glass-ring", involvesViewer(featuredItem));
    const match = (item) => matches(item, activity, search.value);
    const filtered = state.items.filter((item) => (!onlySaved || state.saved.has(item.id)) && match(item));
    const rows = sections(filtered);
    const personal = weekSchedule(state.items, state.saved, upcoming).filter(match);
    if (!onlySaved && personal.length) rows.unshift(["Your Schedule", personal]);
    for (const button of filters.querySelectorAll("[data-sport]"))
      button.setAttribute("aria-pressed", String(button.dataset.sport === activity));
    savedButton.setAttribute("aria-pressed", String(onlySaved));
    reset.hidden = !(search.value || activity || onlySaved);
    status.textContent = errors.length ? "Couldn’t load " + errors.join(", ") + ". " : "";
    if (errors.length) {
      const retry = document.createElement("button");
      retry.textContent = "Retry";
      retry.onclick = reload;
      status.append(retry);
    } else if (!rows.length)
      status.textContent = onlySaved
        ? "No saved activities match these filters."
        : "No matches here. Try another activity or city.";
    clearResults();
    $("#more").hidden = true;
    const selected = rows.find(([name]) => name === expanded);
    if (selected) {
      const [name, items] = selected;
      results.innerHTML = `<h2><button>${icon("next")} ${esc(name)}</button></h2><div class="preview-grid"></div>`;
      const back = results.querySelector("button");
      back.setAttribute("aria-label", "Back to all sections");
      back.onclick = () => {
        refresh();
        [...results.querySelectorAll("h2 button")]
          .find((button) => button.textContent.trim() === name)
          ?.focus();
      };
      appendCards(results.querySelector(".preview-grid"), items.slice(0, limit));
      $("#more").hidden = items.length <= limit;
    } else {
      expanded = "";
      const venues = mappedVenues(filtered);
      for (const [name, items] of rows) {
        if (!removeMap && venues.length && items[0].kind === "Locations")
          removeMap = mountMap(results, venues, open, guest ? signIn : null);
        addRow(name, items);
      }
    }
  }

  async function reload() {
    const request = ++generation;
    status.textContent = "Finding activities…";
    state.items = [];
    upcoming = [];
    clearResults();
    $("#more").hidden = true;
    $("#feed-hero").hidden = true;
    let catalog, ids = new Set(), personal = [], involvement = new Set();
    if (preview) {
      catalog = { items: demo.samples(city.value), errors: [] };
      ids = new Set(JSON.parse(localStorage.getItem("awn-preview-saved") || "[]"));
      involvement = new Set(JSON.parse(localStorage.getItem("awn-preview-joined") || "[]"));
      personal = Object.keys(metros)
        .flatMap(demo.samples)
        .filter((i) => i.start_time && involvement.has(i.id));
    } else if (guest) {
      catalog = await load(client, city.value);
    } else {
      [catalog, ids, personal, involvement] = await Promise.all([
        load(client, city.value),
        savedIds(client, user.id).catch(() => null),
        schedule(client).catch(() => null),
        involvementIds(client, user.id),
      ]);
    }
    if (request !== generation) return;
    await Promise.all(
      catalog.items
        .filter((item) => !guest && item.image && ["Leagues", "Groups"].includes(item.kind))
        .map(async (item) => {
          item.image = await mediaUrl(client, item.image);
        }),
    );
    if (request !== generation) return;
    state.items = guest ? guestListings(catalog.items) : catalog.items;
    state.saved = ids || new Set();
    errors = catalog.errors;
    upcoming = personal || [];
    involvedIds = new Set([...involvement, ...upcoming.map(item => item.id)]);
    if (!personal) errors.push("your schedule");
    if (!ids) errors.push("saved items");
    const featured = state.items;
    const slides = kinds
      .slice(0, 4)
      .map((k) => featured.find((item) => item.kind === k))
      .filter(Boolean);
    $("#feed-hero").hidden = false;
    for (const item of featured) {
      if (slides.length === 4) break;
      if (!slides.includes(item)) slides.push(item);
    }
    if (slides.length) carousel(slides, suggestion);
    else {
      carousel(
        kinds
          .slice(0, 4)
          .map((kind) => ({ kind, title: "Explore local " + kind.toLowerCase(), city: city.value })),
        suggestion,
      );
    }
    refresh();
  }
  city.onchange = () => {
    localStorage.setItem("awn-city", city.value);
    search.value = "";
    reload();
  };
  search.oninput = refresh;
  $(".search input").onkeydown = (e) => {
    if (e.key === "Enter") $("#discover").scrollIntoView({ behavior: motion });
  };
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) reload();
  });
  $("#more").onclick = () => {
    limit += 18;
    render();
  };
  if (guest) {
    // Use actual buttons so pointer, touch and keyboard all open the same dialog.
    const prompt = (label, className, symbol) => {
      const button = document.createElement("button");
      button.className = className;
      button.innerHTML = (symbol ? icon(symbol) : "") + esc(label);
      button.onclick = signIn;
      return button;
    };
    $(".search").replaceWith(prompt("Search activities", "search", "search"));
    $(".city-row .region").replaceWith(prompt(city.selectedOptions[0].text, "region"));
  }
  navigation(state, city, params, signIn);
  await reload();
  const discoverySection = {
    "#discover": "#discover",
    "#leagues": '[data-row="Leagues"]',
    "#tournaments": '[data-row="Tournaments"]',
    "#locations": '.places, [data-row="Locations"], [data-row="Indoor"], [data-row="Outdoor"]',
    "#communities": '[data-row="Communities"]',
  }[location.hash];
  if (discoverySection)
    (document.querySelector(discoverySection) || $("#discover")).scrollIntoView();
  const venue = state.items.find(item => item.kind === "Locations" && item.id === params.get("venue"));
  if (venue) await locationPanel(venue, state);
}
