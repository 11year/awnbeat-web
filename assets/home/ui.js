import { escape } from "./escape.js";
export { escape };
export const $ = (selector) => document.querySelector(selector);
export const photo = (src) => (/^https:\/\//i.test(src) ? escape(src) : "");
const paths = {
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  Events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  Leagues: '<path d="M12 22C3 18 4 13 4 5l8-3 8 3c0 8 1 13-8 17Z"/><path d="m9 12 2 2 4-5"/>',
  Tournaments: '<path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H2q0 7 6 6m9-6h5q0 7-6 6m-4 3v6m-5 1h10"/>',
  Groups: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  save: '<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5Z"/>',
  chat: '<path d="M5 18a9 9 0 1 1 4 3l-6 1Z"/><path d="M8 10h8m-8 4h5"/>',
  bell: '<path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4Zm6 3q2 3 4 0M12 1v2"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 1 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m10 3-.6 2.3-2 .9-2.1-.9-2 3.4 1.7 1.6v2.4l-1.7 1.6 2 3.4 2.1-.9 2 .9.6 2.3h4l.6-2.3 2-.9 2.1.9 2-3.4-1.7-1.6v-2.4l1.7-1.6-2-3.4-2.1.9-2-.9L14 3Z"/>',
};
export const icon = (name) =>
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  "</svg>";
export const inside = $("#inside");
export const feedback = (text) => ($("#feedback").textContent = text);
export function panel(title, html, { profile = false, settings } = {}) {
  const dialog = $("#panel");
  const settingsButton = $("#profile-settings");
  dialog.classList.toggle("profile-panel", profile);
  dialog.querySelector(".profile-atmosphere").hidden = !profile;
  settingsButton.hidden = !settings;
  settingsButton.onclick = settings || null;
  if (settings) settingsButton.innerHTML = icon("settings");
  $("#heading").textContent = title;
  inside.innerHTML = html;
  feedback("");
  dialog.showModal();
  dialog.scrollTop = 0;
}
$(".dismiss").onclick = () => $("#panel").close();
export async function read(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}
export function task(control, handler) {
  const event = control.tagName === "FORM" ? "onsubmit" : "onclick";
  control[event] = async (e) => {
    e.preventDefault();
    const button = e.submitter || control;
    if (button.disabled) return;
    button.disabled = true;
    feedback("Working…");
    try {
      await handler(new FormData(e.submitter ? control : undefined));
    } catch (error) {
      feedback(error.message || "Please try again.");
    } finally {
      button.disabled = false;
    }
  };
}
export const format = (time) =>
  time
    ? new Date(time).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
