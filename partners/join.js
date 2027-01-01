const joinForm = document.querySelector(".join-form");
const joinButton = joinForm.querySelector("button");
const joinStatus = joinForm.querySelector(".join-status");

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (joinButton.disabled) return;

  const body = new URLSearchParams(new FormData(joinForm));
  joinButton.disabled = true;
  joinStatus.removeAttribute("data-error");
  joinStatus.textContent = "Sending your request…";

  try {
    const response = await fetch(joinForm.action, {
      method: "POST",
      headers: { Accept: "text/plain" },
      body,
    });
    if (!response.headers.get("Content-Type")?.startsWith("text/plain")) {
      throw new Error();
    }
    joinStatus.textContent = await response.text();
    joinStatus.toggleAttribute("data-error", !response.ok);
    if (response.ok) joinForm.reset();
  } catch {
    joinStatus.setAttribute("data-error", "");
    joinStatus.textContent = "We couldn’t send your request. Please try again.";
  } finally {
    joinButton.disabled = false;
  }
});
