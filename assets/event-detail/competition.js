(() => {
  function selectSection() {
    const links = [...document.querySelectorAll(".competition-tabs a")];
    const selected = links.find(link => link.hash === location.hash) || links[0];
    for (const link of links) {
      const active = link === selected;
      document.getElementById(link.hash.slice(1)).hidden = !active;
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }
  document.addEventListener("click", event => {
    const link = event.target.closest(".competition-tabs a");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(null, "", link.hash);
    selectSection();
  });
  selectSection();
  window.addEventListener("hashchange", selectSection);
})();
