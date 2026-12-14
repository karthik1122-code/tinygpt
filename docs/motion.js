(() => {
  const gsap = window.gsap;
  if (!gsap) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const active = () => !reduced.matches;
  const previous = new Map();

  // Match positions by rank for probabilities and by bin for bootstrap samples.
  // Read the rendered value so rapid edits can interrupt an in-flight tween.
  function bars(selector, axis, duration) {
    const nodes = Array.from(document.querySelectorAll(selector));
    const before = previous.get(selector) || [];
    const start = before.map((node) => node.style[axis]);
    gsap.killTweensOf(before);
    previous.set(selector, nodes);
    if (!active() || !nodes.length) return;
    const targets = nodes.map((node) => node.style[axis]);
    gsap.fromTo(
      nodes,
      { [axis]: (i) => start[i] || "0%" },
      {
        [axis]: (i) => targets[i],
        duration,
        ease: "power2.out",
        stagger: axis === "height" ? { amount: 0.14, from: "center" } : 0,
      },
    );
  }

  window.labMotion = {
    predict(streaming) {
      bars("#probabilities .track i", "width", streaming ? 0.085 : 0.32);
      const last = document.querySelector("#tokens span:last-child");
      if (last && active())
        gsap.from(last, {
          y: 5,
          scale: 0.92,
          duration: streaming ? 0.09 : 0.28,
        });
    },
    compare() {
      bars("#compare .track i", "width", 0.28);
    },
    evaluate() {
      bars(".hist i", "height", 0.46);
      if (active())
        gsap.from(".summary strong", { y: 10, opacity: 0.3, duration: 0.32 });
    },
  };
  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    gsap.from("h1", {
      clipPath: "inset(100% 0 0)",
      y: 20,
      duration: 0.78,
      ease: "power4.out",
    });
    gsap.from(".hero p, .lead p, .lab, main > .controls", {
      opacity: 0,
      y: 14,
      stagger: 0.1,
      duration: 0.55,
    });
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        gsap.from(target, {
          y: 18,
          opacity: 0.15,
          duration: 0.56,
          ease: "power3.out",
        });
        const columns = target.querySelectorAll("#loss button");
        if (columns.length)
          gsap.from(columns, {
            scaleY: 0,
            transformOrigin: "bottom",
            duration: 0.45,
            stagger: { amount: 0.5 },
          });
      }
    });
    document
      .querySelectorAll(".stats,.trace,.audit,footer")
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  });
})();
