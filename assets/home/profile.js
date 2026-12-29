import { previewCard } from "./cards.js";
import { escape as esc } from "./escape.js";

const number = count => Number.isInteger(count) ? count.toLocaleString() : "—";
const cardRail = items => items.map(item => previewCard(item, { involved: true })).join("");

function completionCard(person) {
  const age = Date.now() - Date.parse(person.created_at);
  if (!(age >= 0 && age < 7 * 86400000)) return "";
  const checklist = [
    ["Signup information", "Display name, birthday, email, and password", true],
    ["Add a profile picture", "Help people recognize you", !!person.photo_url?.trim()],
    ["Select your city", "Personalize nearby recommendations", !!person.city?.trim()],
    ["Follow your first user", "Start building your Awnbeat network", person.following_count > 0],
  ];
  const percentage = [75, 80, 90, 100][checklist.filter(([, , complete]) => complete).length - 1];
  if (percentage === 100) return "";
  return `<details class="profile-completion profile-glass">
    <summary>
      <strong>Complete your profile</strong>
      <small>${percentage}% complete</small>
      <progress max="100" value="${percentage}" aria-label="Profile completion"></progress>
    </summary>
    <ul>${checklist.map(([title, description, complete]) => `<li>
      <span aria-hidden="true">${complete ? "✓" : "○"}</span>
      <div><strong>${title}</strong><small>${description}</small></div>
      <span class="sr-only">${complete ? "Complete" : "Incomplete"}</span>
    </li>`).join("")}</ul>
  </details>`;
}

export function profileAvatar(person) {
  const initials = (person.name || "Member").trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join("").toUpperCase();
  const image = /^https:\/\//i.test(person.photo_url || "") ? person.photo_url : "";
  return `<span class="profile-avatar" aria-hidden="true">${esc(initials)}${image
    ? `<img src="${esc(image)}" alt="">` : ""}</span>`;
}

export function profileContent(person, { own, following, listings, incomplete }) {
  const stats = [
    ["Followers", person.followers_count],
    ["Following", person.following_count],
    ["Activities", person.interests?.length ?? 0],
  ];
  const memberships = ["Groups", "Leagues", "Tournaments"]
    .map(kind => [kind, listings.filter(item => item.kind === kind)
      .sort((a, b) => a.title.localeCompare(b.title))])
    .filter(([, items]) => items.length);
  const upcoming = listings.filter(item => item.kind === "Events");
  const bio = person.bio?.trim();
  return `<article class="member-profile">
    <div class="profile-identity">
      ${own ? completionCard(person) : ""}
      <div class="profile-overview">
        ${profileAvatar(person)}
        <div class="profile-stats">
          ${stats.map(([label, count]) => `<button type="button" class="profile-stat profile-glass" data-profile-stat="${label}">
            <strong>${number(count)}</strong><span>${label}</span>
          </button>`).join("")}
        </div>
      </div>
      <div class="profile-bio profile-glass${bio ? "" : " profile-bio-empty"}"><p>${esc(bio || "bio")}</p></div>
    </div>
    ${incomplete ? '<div class="profile-retry profile-glass">Some profile listings couldn’t load. <button type="button" id="retry-profile">Try again</button></div>' : ""}
    ${memberships.length ? `<section class="profile-memberships" aria-label="Memberships">
      <div class="profile-membership-buttons">${memberships.map(([kind, items]) => `<button type="button"
        class="profile-membership profile-glass" aria-expanded="false" aria-controls="profile-${kind.toLowerCase()}">
        <strong>${items.length.toLocaleString()}</strong><span>${kind}</span>
      </button>`).join("")}</div>
      ${memberships.map(([kind, items]) => `<div id="profile-${kind.toLowerCase()}" class="profile-listings" hidden>${cardRail(items)}</div>`).join("")}
    </section>` : ""}
    <div class="profile-actions">
      ${own ? '<button type="button" class="profile-action profile-glass" id="edit">Edit Profile</button>'
        : `<button type="button" class="profile-action profile-glass" id="follow">${following ? "Unfollow" : "Follow"}</button>
          <button type="button" class="profile-action profile-glass" id="dm">Message</button>`}
    </div>
    ${upcoming.length ? `<section class="profile-upcoming" aria-labelledby="profile-upcoming">
      <h3 id="profile-upcoming">Up Next</h3><div class="profile-listings">${cardRail(upcoming)}</div>
    </section>` : ""}
  </article>`;
}
