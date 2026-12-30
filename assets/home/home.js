import { $, icon, escape } from "./ui.js";
import { mountAtmosphere } from "./atmosphere.js";
import { loadFeatured } from "./catalog.js";

const params = new URLSearchParams(location.search);
const preview = ["localhost", "127.0.0.1"].includes(location.hostname) && params.has("preview");
const explore = params.has("explore");
const accountRequested = ["auth", "profile", "messages", "post"].some((key) => params.has(key));
const feedRequested = explore || accountRequested || sessionStorage.getItem("awn-event-auth-result") !== null;
const discoveryStatus = $("#discovery-status");
let startDiscovery;
if (!preview && !explore) {
  const track = $("#discovery-track");
  const links = [...track.querySelectorAll(".discovery-card")];
  const controls = $(".discovery-controls");
  const previous = $(".discovery-previous");
  const next = $(".discovery-next");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const scroll = direction => {
    const [first, second] = track.querySelectorAll("li:not([hidden])");
    if (!second) return;
    const step = second.offsetLeft - first.offsetLeft;
    track.scrollBy({ left: direction * step, behavior: motion.matches ? "instant" : "smooth" });
  };
  const updateControls = () => {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  };
  previous.onclick = () => scroll(-1);
  next.onclick = () => scroll(1);
  track.addEventListener("scroll", updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(track);
  startDiscovery = async client => {
    const { items, incomplete } = await loadFeatured(client);
    for (const link of links) {
      const item = items.find(listing => listing.kind === link.dataset.kind);
      link.parentElement.hidden = !item;
      if (!item) continue;
      link.querySelector(".discovery-title").textContent = item.title;
      if (item.kind === "Events") link.querySelector(".discovery-past").hidden = !item.past;
      const params = new URLSearchParams({ explore: "1", city: "", venue: item.id });
      link.href = item.href || "/?" + params + "#locations";
    }
    discoveryStatus.textContent = items.length ? "" : incomplete
      ? "Listings couldn’t load. Refresh the page to try again."
      : "No public listings yet.";
    track.hidden = !items.length;
    controls.hidden = items.length < 2;
    updateControls();
  };

  // Repeat the strip for a seamless loop without announcing the sports twice.
  const sports = $(".sports-strip ul");
  const repeat = sports.cloneNode(true);
  repeat.setAttribute("aria-hidden", "true");
  sports.after(repeat);
}
document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
$("#prev").innerHTML = $("#next").innerHTML = icon("next");
const tour = document.querySelectorAll("[data-tour]");
for (const choice of tour) {
  choice.onclick = () => {
    for (const button of tour) {
      const active = button === choice;
      button.setAttribute("aria-expanded", String(active));
      document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
      document.getElementById("screens-" + button.dataset.tour).hidden = !active;
    }
    $(".app-frame").dataset.view = choice.dataset.tour;
  };
}
const categoryName = kind => kind === "Groups" ? "Communities" : kind;
const feature = $(".feature");
let slides, index, startX, selected;
function showSlide(i) {
  index = (i + slides.length) % slides.length;
  const slide = slides[index];
  [...$("#photos").children].forEach((img, j) => (img.style.opacity = j === index ? 1 : 0));
  [...$("#dots").children].forEach((dot, j) => {
    if (j === index) dot.setAttribute("aria-current", "true");
    else dot.removeAttribute("aria-current");
  });
  $("#kind").textContent = categoryName(slide.kind);
  $("#feature-title").textContent = slide.title;
  $("#place").hidden = !slide.city;
  $("#place").innerHTML = slide.city ? icon("pin") + escape(slide.city) : "";
  selected?.(slide);
}
function carousel(items, onSelect) {
  slides = items;
  selected = onSelect;
  $("#photos").replaceChildren();
  $("#dots").replaceChildren();
  for (const [i, slide] of slides.entries()) {
    const photo = new Image();
    photo.alt = "";
    const fallback =
      "/assets/home/" + (slide.kind === "Locations" ? "groups" : slide.kind.toLowerCase()) + ".jpg";
    photo.onerror = () => {
      photo.onerror = null;
      photo.src = fallback;
    };
    photo.src = slide.image || fallback;
    $("#photos").append(photo);
    const dot = document.createElement("button");
    dot.setAttribute("aria-label", "Show " + categoryName(slide.kind) + " · " + slide.title);
    dot.onclick = () => showSlide(i);
    $("#dots").append(dot);
  }
  $(".controls").hidden = slides.length < 2;
  showSlide(0);
}
$("#prev").onclick = () => showSlide(index - 1);
$("#next").onclick = () => showSlide(index + 1);
feature.onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    showSlide(index + (e.key === "ArrowLeft" ? -1 : 1));
  }
};
feature.ontouchstart = (e) => (startX = e.touches[0].clientX);
feature.ontouchend = (e) => {
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 48) showSlide(index + (dx < 0 ? 1 : -1));
};
let currentUser, sessionUser, sessionClient;
async function showFeed(user, client) {
  if (!preview && sessionUser?.id !== user?.id) return;
  if (currentUser && currentUser === user?.id) return;
  // Start a fresh member view after sign-in so guest handlers and sample items are discarded.
  if (currentUser || document.body.classList.contains("guest")) return location.reload();
  currentUser = user?.id;
  const { start } = await import("./discover.js");
  if (!preview && sessionUser?.id !== user?.id) return;
  $("#landing-motion").disabled = true;
  document.body.classList.toggle("guest", !user);
  document.body.classList.add("signed");
  mountAtmosphere();
  $(".public-nav").hidden = true;
  $(".member-nav").hidden = $("#feed").hidden = false;
  $("#preview-note").hidden = !preview;
  document.title = "Explore activities | Awnbeat";
  const preferredCity = params.get("city") ?? (user ? localStorage.getItem("awn-city") : null);
  await start({ user, client, preview, preferredCity, carousel });
}
function problem() {
  if (startDiscovery && discoveryStatus.textContent === "Finding listings…")
    discoveryStatus.textContent = "Listings couldn’t load. Refresh the page to try again.";
  if (!feedRequested && !preview) return;

  const alert = $("#problem");
  if (explore || preview) {
    alert.textContent = "We couldn’t load activities. Refresh the page or go back to the homepage.";
    const link = document.createElement("a");
    link.href = "/";
    link.className = "pill outline";
    link.textContent = "Back to home";
    alert.append(link);
  } else {
    alert.textContent = "We couldn’t load your account. Refresh the page to try again.";
  }
  if (accountRequested) alert.scrollIntoView();
}
async function init() {
  if (preview) return showFeed({ id: "preview" }, null);
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error();
  const template = document.createElement("template");
  template.innerHTML = await response.text();
  const dialog = template.content.querySelector("#auth-dialog");
  if (!dialog?.dataset.key || !window.supabase) throw new Error();
  if (!feedRequested) {
    const publicClient = window.supabase.createClient(dialog.dataset.url, dialog.dataset.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    await startDiscovery?.(publicClient);
    return;
  }
  document.body.append(dialog);
  if (["127.0.0.1", "localhost"].includes(location.hostname)) {
    $("#auth-options").insertAdjacentHTML(
      "beforeend",
      '<a class="auth-link" href="/?preview=1">Try the local member preview</a>',
    );
  }
  dialog.addEventListener("close", () => {
    if (!currentUser && !explore) $("#find .primary").focus({ preventScroll: true });
  });
  document.addEventListener("awn-account", ({ detail: { client, user } }) => {
    sessionUser = user;
    sessionClient = client;
    if (!user) {
      if (currentUser) {
        $("#panel").close();
        $("#inside").replaceChildren();
        $("#results").replaceChildren();
        location.replace("/");
      }
      return;
    }
    if (!user.user_metadata?.web_profile_setup) setTimeout(() => showFeed(user, client).catch(problem), 0);
  });
  document.addEventListener(
    "awn-auth-ready",
    () => {
      if (!sessionUser && explore) showFeed(null, sessionClient).catch(problem);
      const mode = params.get("auth") || ["profile", "messages", "post"].some((k) => params.has(k));
      if (!mode && !sessionUser?.user_metadata?.web_profile_setup) return;
      if (params.has("auth")) history.replaceState(null, "", "/");
      if ((!sessionUser || sessionUser.user_metadata?.web_profile_setup) && !dialog.open) {
        $("#account-button").click();
        if (!sessionUser && mode === "signup") $("#sign-up-link").click();
      }
    },
    { once: true },
  );
  const script = document.createElement("script");
  script.src = "/assets/event-detail/auth.js";
  script.onerror = problem;
  document.head.append(script);
}
init().catch(problem);
