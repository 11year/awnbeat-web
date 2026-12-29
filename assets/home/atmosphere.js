export function mountAtmosphere() {
  document.body.classList.add("awn-atmosphere");
  if (!document.querySelector(".atmosphere-field"))
    document.body.insertAdjacentHTML("afterbegin", '<div class="atmosphere-field" aria-hidden="true"></div>');
  const reveal = () =>
    document.body.style.setProperty("--reveal", Math.min(120, Math.max(0, scrollY) * 0.6) + "px");
  reveal();
  window.addEventListener("scroll", reveal, { passive: true });
}
