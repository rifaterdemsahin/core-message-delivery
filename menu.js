// Shared site menu. Add a page here and every page picks it up.
(function () {
  const ITEMS = [
    { href: "/",                  emoji: "🏠", label: "Home" },
    { href: "/why.html",          emoji: "⭐", label: "Why Gary" },
    { href: "/beats.html",        emoji: "🧩", label: "Beats" },
    { href: "/arguments.html",    emoji: "💬", label: "Arguments" },
    { href: "/comebacks.html",    emoji: "🥊", label: "Comebacks" },
    { href: "/origin.html",       emoji: "🌱", label: "Origin" },
    { href: "/ideas.html",        emoji: "💡", label: "Video ideas" },
    { href: "/short.html",        emoji: "🎞️", label: "43M Short" },
    { href: "/pillar.html",       emoji: "🏛️", label: "Pillars" },
  ];
  // Second row, shown only on the home page: jump links to its sections.
  const HOME_SECTIONS = [
    { href: "#core", label: "🎯 Core message" }, { href: "#template", label: "🧭 Template" },
    { href: "#compare", label: "⚖️ Gary vs. you" }, { href: "#script", label: "🎬 Script" },
    { href: "#phrases", label: "🔁 Phrases" }, { href: "#videos", label: "📺 Videos" },
  ];
  const nav = document.getElementById("site-menu");
  if (!nav) return;
  const path = location.pathname.replace(/index\.html$/, "");
  const isCurrent = (href) => {
    const [p, h] = href.split("#");
    if (h) return path === p && location.hash === "#" + h;
    return path === p && (p !== "/" || !location.hash || !ITEMS.some(i => i.href === "/" + location.hash));
  };
  const li = ITEMS.map((i) =>
    `<li><a class="item" href="${i.href}"${isCurrent(i.href) ? ' aria-current="page"' : ""}><span aria-hidden="true">${i.emoji}</span>${i.label}</a></li>`
  ).join("");
  nav.setAttribute("aria-label", "Site");
  nav.innerHTML =
    `<div class="bar">
       <a class="brand" href="/">✈️ Delivery <span>Pilots</span></a>
       <button class="toggle" type="button" aria-expanded="false" aria-controls="site-menu-list">☰ Menu</button>
       <ul id="site-menu-list">${li}</ul>
       <a class="cta" href="/mine.html"${path === "/mine.html" ? ' aria-current="page"' : ""}>✈️ My message</a>
     </div>` + (path === "/" ? `<div class="sub"><div class="bar">${HOME_SECTIONS.map(h => `<a href="${h.href}">${h.label}</a>`).join("")}</div></div>` : "");
  // Objective + key result strip, shown under the menu on every page.
  if (!document.getElementById("okr")) {
    const okr = document.createElement("aside");
    okr.id = "okr";
    okr.setAttribute("aria-label", "Project objective");
    okr.innerHTML =
      `<div class="okr-in">
         <div class="okr-o"><span class="okr-k">🎯 Objective</span><span>Create a core message, learning from Gary Stevenson.</span></div>
         <div class="okr-kr"><span class="okr-k">🔑 Key result</span><span>🚀 Rapid AI is raising skill expectations. The work now needs Pilots with courage ✈️: Delivery Pilots who build with AI, fix AI, and adapt to the new ways of working.</span></div>
         <div class="okr-s"><span class="okr-k">🗣️ For the audience</span><span><b>AI raised the bar. Be the pilot:</b> use it, fix it, keep learning.</span></div>
       </div>`;
    nav.after(okr);
  }
  const btn = nav.querySelector(".toggle");
  btn.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a.item").forEach((a) => a.addEventListener("click", () => {
    nav.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    nav.querySelectorAll("a.item").forEach((x) => x.removeAttribute("aria-current"));
    a.setAttribute("aria-current", "page");
  }));
  window.addEventListener("hashchange", () => {
    nav.querySelectorAll("a.item").forEach((a) => {
      if (isCurrent(a.getAttribute("href"))) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  });
})();
