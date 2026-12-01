// Per-section comment threads, saved on the server (Azure Blob Storage when configured).
// Attaches to every <article id> and every <section id> that has no <article id> inside it,
// or anything marked [data-thread]. The thread key is the element id, so a link like
// /beats.html#door opens straight onto that thread.
(function () {
  const PAGE = (location.pathname.replace(/^\//, "").replace(/\.html$/, "") || "index");
  const NAME_KEY = "cmd-commenter-name";
  let threads = {}, backend = "", loaded = false;

  const css = `
  .thread{margin:0;border-top:1px solid var(--line);background:color-mix(in srgb,var(--accent) 4%,var(--panel))}
  section > .wrap > .thread, section > .thread{margin-top:22px;border:1px solid var(--line);border-radius:12px}
  .thread > summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;padding:10px 18px;font-size:14px;color:var(--muted)}
  .thread > summary::-webkit-details-marker{display:none}
  .thread > summary:hover{color:var(--ink)}
  .thread > summary .count{font-weight:700;color:var(--ink)}
  .thread > summary .has{background:var(--accent);color:#111;border-radius:20px;padding:1px 8px;font-size:12px;font-weight:700}
  .thread > summary .where{margin-left:auto;font-size:12px}
  .thread > summary .link{font:inherit;font-size:12.5px;background:none;border:1px solid var(--line);border-radius:6px;color:var(--muted);padding:2px 8px;cursor:pointer}
  .thread[open] > summary{color:var(--ink)}
  .thread .body{padding:4px 18px 16px;display:grid;gap:10px}
  .thread .c{padding:9px 12px;border-left:3px solid var(--accent);background:var(--panel);border-radius:0 8px 8px 0}
  .thread .c .meta{font-size:12.5px;color:var(--muted);margin-bottom:2px}
  .thread .c .txt{white-space:pre-wrap;font-size:15px}
  .thread .none{color:var(--muted);font-style:italic;font-size:14px}
  .thread form{display:grid;grid-template-columns:200px 1fr auto;gap:8px;align-items:start}
  .thread form input,.thread form textarea{width:100%;font:inherit;font-size:14.5px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}
  .thread form textarea{min-height:42px;resize:vertical}
  .thread form button{font:600 14px/1 inherit;font-family:inherit;padding:10px 14px;border-radius:8px;border:0;background:var(--accent);color:#111;cursor:pointer;white-space:nowrap}
  .thread .st{font-size:12.5px;color:var(--muted)} .thread .st.err{color:var(--red,#ef6f6c)} .thread .st.ok{color:var(--you,var(--accent2,#5cc8a8))}
  .thread-flash{animation:threadflash 1.6s ease-out}
  @keyframes threadflash{0%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 0 transparent}}
  @media (max-width:760px){.thread form{grid-template-columns:1fr}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);

  const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e[k] = v; else e.setAttribute(k, v); } kids.forEach(k => k != null && e.append(k)); return e; };
  const fmt = ts => { try { return new Date(ts).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return ts; } };
  const label = el => { const t = el.querySelector("h2,h3"); return t ? t.textContent.trim().slice(0, 70) : el.id; };

  function targets() {
    const list = [...document.querySelectorAll("[data-thread], main article[id], main section[id], section.block[id], section[id].overall")];
    return list.filter(el => {
      if (el.closest(".thread")) return false;
      if (el.matches("section") && !el.hasAttribute("data-thread") && el.querySelector("article[id]")) return false;
      return /^[a-z0-9][a-z0-9:_-]{0,79}$/i.test(el.dataset.thread || el.id);
    });
  }

  function mount(el) {
    const key = (el.dataset.thread || el.id).toLowerCase();
    let d = el.querySelector(":scope > .thread, :scope > .wrap > .thread");
    if (!d) {
      d = h("details", { class: "thread", "data-key": key });
      const host = el.matches("section") && el.querySelector(":scope > .wrap") ? el.querySelector(":scope > .wrap") : el;
      host.append(d);
      d.addEventListener("toggle", () => { if (d.open) d.querySelector("textarea")?.focus({ preventScroll: true }); });
    }
    render(d, key, el);
  }

  function render(d, key, el) {
    const items = threads[key] || [];
    const wasOpen = d.open, draft = d.querySelector("textarea")?.value || "";
    const copyBtn = h("button", { type: "button", class: "link", title: "Copy a link to this section", onclick: (e) => {
      e.preventDefault(); e.stopPropagation();
      const url = location.origin + location.pathname + "#" + key;
      navigator.clipboard?.writeText(url).then(() => { copyBtn.textContent = "✅ copied"; setTimeout(() => copyBtn.textContent = "🔗 link", 1500); });
    } }, "🔗 link");
    const summary = h("summary", {}, "💬 ", h("span", { class: "count" }, items.length ? `${items.length} comment${items.length > 1 ? "s" : ""}` : "Comment"),
      items.length ? h("span", { class: "has" }, String(items.length)) : null,
      h("span", { class: "where" }, loaded ? (backend === "azure" ? "☁️ saved to Azure Storage" : "💾 saved on the server") : "…"), copyBtn);
    const body = h("div", { class: "body" });
    if (!items.length) body.append(h("div", { class: "none" }, `No comments on “${label(el)}” yet. Be the first 👇`));
    items.forEach(c => body.append(h("div", { class: "c" }, h("div", { class: "meta" }, `👤 ${c.name || "Anonymous"} · 🕒 ${fmt(c.ts)}`), h("div", { class: "txt" }, c.text))));
    const name = h("input", { type: "text", maxlength: "80", placeholder: "👤 Your name", "aria-label": "Your name" });
    name.value = localStorage.getItem(NAME_KEY) || "";
    const text = h("textarea", { maxlength: "3000", placeholder: "✍️ Comment on this section…", "aria-label": "Comment on " + label(el), required: "" });
    text.value = draft;
    const status = h("div", { class: "st" });
    const form = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      const t = text.value.trim(); if (!t) return;
      localStorage.setItem(NAME_KEY, name.value.trim());
      status.textContent = "⏳ Saving…"; status.className = "st";
      try {
        const r = await fetch("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: PAGE, thread: key, name: name.value.trim(), text: t }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
        backend = j.backend || backend;
        (threads[key] = threads[key] || []).push(j.comment);
        text.value = "";
        render(d, key, el); d.open = true;
        const s2 = d.querySelector(".st"); s2.textContent = backend === "azure" ? "✅ Saved to Azure Storage." : "✅ Saved."; s2.className = "st ok";
      } catch (err) { status.textContent = "⚠️ Couldn't save: " + err.message; status.className = "st err"; }
    } }, name, text, h("button", { type: "submit" }, "💬 Post"));
    body.append(form, status);
    d.replaceChildren(summary, body);
    d.open = wasOpen;
  }

  function mountAll() { targets().forEach(mount); }

  function openHash() {
    const id = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    if (!id) return;
    const d = document.querySelector(`.thread[data-key="${CSS.escape(id)}"]`);
    if (!d) return;
    d.open = true;
    const host = d.closest("article, section") || d;
    host.classList.add("thread-flash"); setTimeout(() => host.classList.remove("thread-flash"), 1700);
    host.scrollIntoView({ block: "start" });
  }

  async function load() {
    try {
      const r = await fetch("/api/comments?page=" + encodeURIComponent(PAGE));
      const j = await r.json();
      threads = j.threads || {}; backend = j.backend || "";
    } catch { threads = {}; }
    loaded = true;
    mountAll();
  }

  let pending = false;
  const obs = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; targets().filter(el => !el.querySelector(":scope > .thread, :scope > .wrap > .thread")).forEach(mount); }); });
  function start() {
    mountAll();
    obs.observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
    load().then(() => setTimeout(openHash, 50));
    window.addEventListener("hashchange", openHash);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
