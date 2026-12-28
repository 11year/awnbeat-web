const form = document.querySelector("form");
const button = form.querySelector("button");
const error = form.querySelector('[role="alert"]');
let passcode = "";
function updateAddressFields() {
  const {
    shipping_country: country,
    shipping_region: region,
    shipping_postal_code: postal,
  } = form.elements;
  const us = /^(united states|us|usa)$/i.test(country.value.trim());
  for (const input of [region, postal]) {
    input.required = us;
    input.labels[0].querySelector("span").hidden = us;
  }
  if (us) postal.pattern = "[0-9]{5}(-[0-9]{4})?";
  else postal.removeAttribute("pattern");
}
function updateSocialField() {
  const platform = form.elements.social_platform.value;
  const usesHandle = platform === "Instagram" || platform === "TikTok";
  const input = document.getElementById("social-profile");
  input.value = "";
  input.labels[0].textContent = usesHandle ? `${platform} @ handle` : "Profile link";
  input.name = usesHandle ? "social_handle" : "social_url";
  input.type = usesHandle ? "text" : "url";
  input.placeholder = usesHandle ? "@yourcommunity" : "https://…";
  input.maxLength = usesHandle ? 31 : 2048;
  input.pattern = usesHandle
    ? "@?[A-Za-z0-9_][A-Za-z0-9._]{0,29}"
    : "[hH][tT][tT][pP][sS]?://.+";
}
async function send(data) {
  return fetch("/contact", {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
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
  if (!passcode) {
    button.disabled = true;
    button.querySelector("span").textContent = "Checking…";
    try {
      const response = await send({
        action: "unlock",
        passcode: data.passcode,
      });
      if (response.status === 403)
        return fail("Check the passcode from Awnbeat and try again.");
      if (response.status !== 200) throw new Error();
      // Only the server's static form template is returned on successful unlock.
      form.querySelector(".fields").innerHTML = await response.text();
      passcode = data.passcode;
      form.elements.shipping_country.addEventListener(
        "input",
        updateAddressFields,
      );
      updateAddressFields();
      form.elements.social_platform.addEventListener("change", updateSocialField);
      form.querySelector("small span").textContent =
        "Your information stays private.";
      form.elements.organization.focus();
    } catch {
      fail("Could not open the form. Please try again.");
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = passcode
        ? "Submit contact"
        : "Open form";
    }
    return;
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
    const { organization, name, email, phone, website } = data;
    const shipping_address = Object.fromEntries(
      Object.entries(data)
        .filter(([key]) => key.startsWith("shipping_"))
        .map(([key, value]) => [key.slice("shipping_".length), value]),
    );
    const response = await send({
      passcode,
      organization,
      name,
      email,
      phone,
      website,
      social_platform: data.social_platform,
      social_handle: data.social_handle,
      social_url: data.social_url,
      group_information: {
        average_group_size: form.elements.average_group_size.valueAsNumber,
        active_members: data.active_members ? form.elements.active_members.valueAsNumber : null,
        activities: data.activities,
        location: data.location,
        meetup_frequency: data.meetup_frequency,
      },
      shipping_address,
      ach_requested: form.elements.ach_requested.checked,
    });
    if (response.status === 403)
      return fail("Refresh this page and enter the current partner passcode.");
    if (response.status === 429)
      return fail(
        "Too many submissions. Please wait 15 minutes before trying again.",
      );
    if (response.status === 400)
      return fail("Check the information you entered and try again.");
    if (response.status !== 204) throw new Error();
    passcode = "";
    form.reset();
    updateAddressFields();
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
