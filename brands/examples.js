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
    document.getElementById("goal-" + benefit.id).checked = true;
    validateGoals();
  });
}

selectBenefit(options[0]);
controls.hidden = false;
brief.hidden = false;

brief.addEventListener("submit", (event) => {
  event.preventDefault();
  const { brand, fullName, email, budget } = brief.elements;
  const body = [
    "Hi Awnbeat Network,",
    "",
    "I’d like to schedule a call about a grassroots campaign for " + brand.value.trim() + ".",
    "",
    "Full name — " + fullName.value.trim(),
    "Business email — " + email.value.trim(),
    "Campaign goals — " + selectedGoals().join(", "),
    "Budget range — " + budget.value,
    "",
    "Could you send me some times to meet?",
  ].join("\r\n");
  location.href =
    "mailto:info@awnbeat.com?subject=Awnbeat%20Network%20call%20request&body=" + encodeURIComponent(body);
});
