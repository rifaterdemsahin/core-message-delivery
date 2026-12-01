// Small shared helpers: DOM builder, per-page localStorage store, send-to-Claude.
window.Kit = (function () {
  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  function store(key) {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    return { data, save() { localStorage.setItem(key, JSON.stringify(data)); } };
  }
  // A textarea/input bound to store.data[field]
  function bound(st, field, tag, attrs, onchange) {
    const e = el(tag, attrs);
    e.value = st.data[field] || "";
    e.oninput = () => { st.data[field] = e.value; st.save(); onchange && onchange(); };
    return e;
  }
  async function send(type, payload, statusEl) {
    const set = (t, c) => { if (statusEl) { statusEl.textContent = t; statusEl.className = "status " + (c || ""); } };
    set("⏳ Sending…");
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, ...payload }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      set("✅ Sent. Tell Claude “read my " + type + "” in chat.", "ok");
      return true;
    } catch (e) { set("⚠️ Couldn't send (" + e.message + "). Use 📋 Copy and paste it into chat.", "err"); return false; }
  }
  async function copy(text, statusEl) {
    try { await navigator.clipboard.writeText(text); statusEl.textContent = "📋 Copied. Paste it into chat."; statusEl.className = "status ok"; }
    catch { statusEl.textContent = "⚠️ Clipboard blocked by the browser."; statusEl.className = "status err"; }
  }
  const words = (s) => ((s || "").trim() ? s.trim().split(/\s+/).length : 0);
  return { el, store, bound, send, copy, words };
})();
