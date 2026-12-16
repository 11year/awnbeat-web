const form = document.querySelector("form");
const button = form.querySelector("button");
const error = form.querySelector('[role="alert"]');
button.disabled = false;
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const data = Object.fromEntries(new FormData(form));
  error.hidden = true;
  function fail(message) {
    error.hidden = false;
    error.textContent = message;
  }
  if (!data.organization.trim() || !data.name.trim())
    return fail("Enter your organization and full name.");
  if (!/^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(data.email))
    return fail("Enter a complete email address for proposals.");
  if (
    data.phone.trim() &&
    (!/^[0-9+(). -]+$/.test(data.phone) ||
      !/^\d{7,15}$/.test(data.phone.replace(/\D/g, "")))
  )
    return fail("Enter a phone number with 7 to 15 digits or leave it blank.");
  button.disabled = true;
  button.querySelector("span").textContent = "Sending…";
  try {
    const response = await fetch("/contact", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (response.status === 429)
      return fail(
        "Too many submissions. Please wait 15 minutes before trying again.",
      );
    if (response.status === 400)
      return fail("Check the information you entered and try again.");
    if (response.status !== 204) throw new Error();
    form.reset();
    form.hidden = true;
    document.querySelector("section").hidden = false;
    document.title = "Contact received · Awnbeat";
    document.querySelector("h2").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch {
    fail("We couldn’t confirm your submission. Please try again in a moment.");
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Submit contact";
  }
});
