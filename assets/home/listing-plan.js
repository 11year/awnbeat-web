// Like the app, a plan belongs to the viewer on this device and requires a bookmark.
const key = (userId, id) => `awn-event-plan:${userId}:${id}`;

export function isPlanned(userId, id) {
  try {
    return localStorage.getItem(key(userId, id)) === "1";
  } catch {
    return false;
  }
}

export function setPlanned(userId, id, planned) {
  try {
    if (planned) localStorage.setItem(key(userId, id), "1");
    else localStorage.removeItem(key(userId, id));
    return true;
  } catch {
    return false;
  }
}
