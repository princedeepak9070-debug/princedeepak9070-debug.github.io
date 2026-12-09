// Profile site – menu, theme, terminal and contact form (no libraries)
(() => {
  const root = document.documentElement;
  const side = document.getElementById("side");
  const menuBtn = side.querySelector(".menu-btn");
  const themeBtn = document.getElementById("themeBtn");

  // Mobile menu
  menuBtn.addEventListener("click", () => {
    const open = side.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  side.querySelectorAll("nav a").forEach((a) => a.addEventListener("click", () => {
    side.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
  }));

  // Light / dark theme, remembered in localStorage
  const label = () => (themeBtn.textContent = root.dataset.theme === "dark" ? "◑ Switch to light theme" : "◐ Switch to dark theme");
  themeBtn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("pd-theme", root.dataset.theme); } catch (e) {}
    label();
  });
  label();

  // Highlight the menu item of the section on screen (main page only)
  const links = [...side.querySelectorAll('nav a[href^="index.html#"]')];
  const sections = links.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean);
  if (sections.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => a.classList.toggle("active", a.hash === "#" + en.target.id));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    sections.forEach((s) => io.observe(s));
  }

  // Terminal: type the profile once (skipped if the user prefers less motion)
  const term = document.getElementById("term");
  if (term && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const full = term.innerHTML;
    const text = term.textContent;
    term.setAttribute("aria-label", text);
    let i = 0;
    term.textContent = "";
    const tick = () => {
      i += 3;
      term.textContent = text.slice(0, i);
      if (i < text.length) requestAnimationFrame(tick);
      else term.innerHTML = full;   // put the colours back at the end
    };
    requestAnimationFrame(tick);
  }

  // Contact form: opens the visitor's own email app (nothing is sent by the page)
  const form = document.getElementById("contactForm");
  if (form) form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const subject = encodeURIComponent("Message from " + d.get("name"));
    const body = encodeURIComponent(d.get("message") + "\n\n– " + d.get("name") + " (" + d.get("email") + ")");
    location.href = "mailto:princedeepak9070@gmail.com?subject=" + subject + "&body=" + body;
  });
})();
