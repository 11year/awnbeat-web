(() => {
  const root = document.getElementById("examples");
  const section = root.querySelector(".brand-benefits");
  const display = root.querySelector(".benefit-display");
  const grid = root.querySelector(".benefit-grid");
  const toolbar = root.querySelector(".benefit-toolbar");
  const pills = root.querySelector(".benefit-pills");
  const close = root.querySelector(".benefit-close");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const easing = "cubic-bezier(.22, .75, .25, 1)";
  const animations = [];
  const temporaryElements = [];
  let activeCard = null;
  let traveling = null;
  let motionVersion = 0;

  const cards = [...grid.querySelectorAll(".benefit-card")].map((element) => {
    const photo = element.querySelector("img");
    const heading = element.querySelector(".benefit-heading");
    const description = element.querySelector(".benefit-description");
    const expand = element.querySelector(".benefit-expand");
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "benefit-pill";
    pill.textContent = heading.textContent;
    pill.setAttribute("aria-controls", description.id);
    pills.append(pill);

    const card = { element, photo, heading, description, expand, pill };
    expand.addEventListener("click", () => showCard(card));
    pill.addEventListener("click", () => showCard(card));
    return card;
  });

  function applySelection(selected) {
    activeCard = selected;
    toolbar.hidden = !selected;
    display.classList.toggle("is-expanded", Boolean(selected));

    for (const card of cards) {
      const expanded = card === selected;
      card.element.hidden = Boolean(selected) && !expanded;
      card.element.classList.toggle("is-expanded", expanded);
      card.description.hidden = !expanded;
      card.expand.hidden = expanded;
      card.expand.setAttribute("aria-expanded", String(expanded));
      card.pill.hidden = expanded;
    }

    if (selected) {
      toolbar.style.setProperty("--benefit-glass-photo", 'url("' + selected.photo.src + '")');
      close.setAttribute("aria-label", "Close " + selected.heading.textContent);
    }
  }

  function play(element, keyframes, options) {
    animations.push(element.animate(keyframes, { easing, fill: "both", ...options }));
  }

  function clearMotion() {
    for (const animation of animations.splice(0)) animation.cancel();
    for (const element of temporaryElements.splice(0)) element.remove();
    traveling = null;
  }

  function positionWithinSection(element) {
    const position = element.getBoundingClientRect();
    const parent = section.getBoundingClientRect();
    return {
      left: (position.left - parent.left) + "px",
      top: (position.top - parent.top) + "px",
      width: position.width + "px",
      height: position.height + "px",
    };
  }

  function moveCard(card, start, oldHeight, expanding) {
    const duration = expanding ? 470 : 410;
    const end = positionWithinSection(card.element);
    const newHeight = display.getBoundingClientRect().height;
    const traveler = document.createElement("div");
    const title = card.heading.cloneNode(true);
    title.removeAttribute("id");
    traveler.className = "benefit-card benefit-traveler";
    traveler.setAttribute("aria-hidden", "true");
    traveler.append(card.photo.cloneNode(), title);
    Object.assign(traveler.style, start);
    section.append(traveler);
    temporaryElements.push(traveler);
    traveling = { card, element: traveler };

    play(traveler, [
      { ...start, opacity: 1 },
      { opacity: 1, offset: .60 },
      { ...end, opacity: 0 },
    ], { duration });
    play(card.element, [
      { opacity: 0 },
      { opacity: 0, offset: .59 },
      { opacity: 1 },
    ], { duration });
    play(display, [
      { height: oldHeight + "px", ...(expanding && { backgroundColor: "transparent", boxShadow: "none" }) },
      { height: newHeight + "px" },
    ], { duration });

    if (expanding) {
      play(toolbar, [
        { opacity: 0, transform: "translateY(7px)" },
        { opacity: 1, transform: "translateY(0)" },
      ], { duration: 300, delay: 95 });
    } else {
      for (const other of cards) {
        if (other === card) continue;
        play(other.element, [
          { opacity: 0, transform: "translateY(7px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], { duration: 250, delay: 115 });
      }
    }
  }

  function switchTopic(previous, selected) {
    const outgoingPhoto = previous.photo.cloneNode();
    selected.element.append(outgoingPhoto);
    temporaryElements.push(outgoingPhoto);
    play(outgoingPhoto, [{ opacity: 1 }, { opacity: 0 }], { duration: 330 });
    play(selected.heading.parentElement, [
      { opacity: 0, transform: "translateY(9px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 275, delay: 45 });
    play(previous.pill, [
      { opacity: .25, transform: "scale(.94)" },
      { opacity: 1, transform: "scale(1)" },
    ], { duration: 240 });
  }

  function showCard(selected) {
    const previous = activeCard;
    if (previous === selected) return;

    const version = ++motionVersion;
    const card = selected || previous;
    const animate = !reducedMotion.matches && typeof card.element.animate === "function";
    const moves = !previous || !selected;
    const origin = traveling?.card === card ? traveling.element : card.element;
    const start = animate && moves ? positionWithinSection(origin) : null;
    const oldHeight = start ? display.getBoundingClientRect().height : 0;

    clearMotion();
    applySelection(selected);
    const focusTarget = selected ? close : previous.expand;
    focusTarget.focus({ preventScroll: animate });

    if (!animate) return;
    if (moves) {
      moveCard(card, start, oldHeight, Boolean(selected));
    } else {
      switchTopic(previous, selected);
    }
    const focusBounds = focusTarget.getBoundingClientRect();
    if (focusBounds.top < 0 || focusBounds.bottom > window.innerHeight) {
      focusTarget.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (version === motionVersion) clearMotion();
    });
  }

  applySelection(null);
  close.addEventListener("click", () => showCard(null));
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeCard) {
      event.preventDefault();
      showCard(null);
    }
  });
})();
