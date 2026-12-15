const controls = document.querySelector(".switcher");
const options = [...controls.querySelectorAll("button")];
const brief = document.querySelector("#brief");
const goals = [...brief.elements.goals];

function selectedGoals() {
  return goals.filter((input) => input.checked).map((input) => input.value);
}

function validateGoals() {
  goals[0].setCustomValidity(selectedGoals().length ? "" : "Choose at least one campaign goal.");
}
brief.addEventListener("change", validateGoals);
validateGoals();

function selectBenefit(selected) {
  for (const button of options) {
    const active = button === selected;
    button.setAttribute("aria-pressed", String(active));
    document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
  }
}

for (const button of options) {
  button.addEventListener("click", () => selectBenefit(button));
  const benefit = document.getElementById(button.getAttribute("aria-controls"));
  benefit.querySelector("a").addEventListener("click", () => {
    if (!booking.hidden) editDetails();
    document.getElementById("goal-" + benefit.id).checked = true;
    validateGoals();
  });
}

selectBenefit(options[0]);
controls.hidden = false;
brief.hidden = false;

const booking = document.querySelector("#booking");
const calendar = document.querySelector("#calendar");
const calendarLink = document.querySelector("#calendar-link");
const editBrief = document.querySelector("#edit-brief");
const intro = document.querySelector("#contact-intro");
const title = document.querySelector("#contact-title");
const initialTitle = title.textContent;
const discoveryCall = calendarLink.href;

function showBooking(open) {
  brief.hidden = intro.hidden = open;
  booking.hidden = !open;
  title.textContent = open ? "Choose a time to meet." : initialTitle;
  title.focus({ preventScroll: true });
  title.scrollIntoView({ block: "start" });
}

function editDetails() {
  calendar.replaceChildren();
  calendarLink.href = discoveryCall;
  showBooking(false);
}

editBrief.addEventListener("click", editDetails);

brief.addEventListener("submit", (event) => {
  event.preventDefault();
  const { brand, fullName, email, budget } = brief.elements;
  const url = new URL(discoveryCall);
  url.searchParams.set("name", fullName.value.trim());
  url.searchParams.set("email", email.value.trim());
  // The event's first custom question is the meeting preparation text box.
  url.searchParams.set(
    "a1",
    [
      "Brand — " + brand.value.trim(),
      "Campaign goals — " + selectedGoals().join(", "),
      "Budget range — " + budget.value,
    ].join("\n"),
  );
  calendarLink.href = url.href;
  url.searchParams.set("embed_domain", location.hostname);
  url.searchParams.set("embed_type", "Inline");

  const frame = document.createElement("iframe");
  frame.title = "Schedule your Awnbeat Network discovery call with Calendly";
  frame.referrerPolicy = "no-referrer";
  frame.src = url.href;
  calendar.replaceChildren(frame);
  showBooking(true);
});
