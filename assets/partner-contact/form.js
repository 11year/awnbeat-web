const form = document.querySelector("form");
const button = form.querySelector("button");
const error = form.querySelector('[role="alert"]');
const addShipping = form.elements.add_shipping;
const shipping = form.querySelector(".shipping-fields");
const country = form.elements.shipping_country;
const region = form.elements.shipping_region;
const postal = form.elements.shipping_postal_code;
function updateAddressFields() {
  shipping.hidden = shipping.disabled = !addShipping.checked;
  const us = /^(united states|us|usa)$/i.test(country.value.trim());
  for (const input of [region, postal]) {
    input.required = us;
    input.labels[0].querySelector("span").hidden = us;
  }
  if (us) postal.pattern = "[0-9]{5}(-[0-9]{4})?";
  else postal.removeAttribute("pattern");
}
addShipping.addEventListener("change", updateAddressFields);
country.addEventListener("input", updateAddressFields);
updateAddressFields();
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
    const { organization, name, email, phone, website } = data;
    const shipping_address = addShipping.checked
      ? Object.fromEntries(
          Object.entries(data)
            .filter(([key]) => key.startsWith("shipping_"))
            .map(([key, value]) => [key.slice("shipping_".length), value]),
        )
      : null;
    const response = await fetch("/contact", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organization,
        name,
        email,
        phone,
        website,
        shipping_address,
        ach_requested: form.elements.ach_requested.checked,
      }),
    });
    if (response.status === 429)
      return fail(
        "Too many submissions. Please wait 15 minutes before trying again.",
      );
    if (response.status === 400)
      return fail("Check the information you entered and try again.");
    if (response.status !== 204) throw new Error();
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
