(() => {
  const shareDialog = document.querySelector("#share-dialog");
  const input = shareDialog.querySelector("input");
  const notice = document.querySelector("#notice");
  const more = document.querySelector(".more");
  let noticeTimer;
  function showLink() {
    shareDialog.showModal();
    input.focus();
    input.select();
  }
  async function copyLink() {
    more.open = false;
    try {
      await navigator.clipboard.writeText(input.value);
      notice.textContent = "Web link copied";
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { notice.textContent = ""; }, 2500);
    } catch { showLink(); }
  }
  document.querySelector("#copy").addEventListener("click", copyLink);
  document.querySelector("#share").addEventListener("click", async () => {
    if (!navigator.share) return copyLink();
    try {
      await navigator.share({ title: document.querySelector("h1").textContent, url: input.value });
    } catch (error) { if (error.name !== "AbortError") showLink(); }
  });
  document.addEventListener("click", event => {
    if (!more.contains(event.target)) more.open = false;
  });
  document.addEventListener("keydown", event => {
    if (more.open && event.key === "Escape") {
      more.open = false;
      more.querySelector("summary").focus();
    }
  });

  const gallery = document.querySelector(".gallery");
  if (gallery) {
    const viewer = document.querySelector("#viewer");
    gallery.addEventListener("click", event => {
      const slide = event.target.closest(".slide");
      if (!slide || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      viewer.querySelector("img").src = slide.href;
      viewer.showModal();
    });
    viewer.querySelector("button").addEventListener("click", () => viewer.close());
    const counter = document.querySelector(".counter");
    if (counter) {
      const total = gallery.children.length;
      const current = () => Math.round(gallery.scrollLeft / gallery.clientWidth);
      gallery.addEventListener("scroll", () => { counter.textContent = (current() + 1) + " / " + total; });
      counter.addEventListener("click", () => {
        gallery.scrollLeft = ((current() + 1) % total) * gallery.clientWidth;
      });
    }
  }
  for (const image of document.querySelectorAll(".photo, .avatar img")) {
    const failed = () => { image.hidden = true; };
    image.addEventListener("error", failed);
    if (image.complete && !image.naturalWidth) failed();
  }

  // Only an explicit app action should leave the read-only browser view.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios) document.addEventListener("click", event => {
    const link = event.target.closest("a[data-app-url]");
    if (!link || event.defaultPrevented) return;
    event.preventDefault();
    const timer = setTimeout(() => {
      cancel();
      if (!document.hidden) location.assign(link.href);
    }, 1500);
    function cancel() {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", cancel);
    }
    function onVisibility() { if (document.hidden) cancel(); }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", cancel);
    location.assign(link.dataset.appUrl);
  });
})();
