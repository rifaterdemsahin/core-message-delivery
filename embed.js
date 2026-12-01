// Lite YouTube embeds: <div data-yt="VIDEO_ID" data-title="..."></div>
// Shows the thumbnail; loads the real player (youtube-nocookie) only on click.
(function () {
  const css = `
  .yt{position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:#000;border:1px solid var(--line,#2a2f3a)}
  .yt button{all:unset;cursor:pointer;position:absolute;inset:0;display:block}
  .yt img{width:100%;height:100%;object-fit:cover;display:block;opacity:.88;transition:opacity .2s}
  .yt button:hover img,.yt button:focus-visible img{opacity:1}
  .yt .play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:68px;height:48px;border-radius:12px;background:rgba(220,30,30,.92);display:grid;place-items:center;color:#fff;font-size:22px}
  .yt .cap{position:absolute;left:0;right:0;bottom:0;padding:22px 12px 9px;background:linear-gradient(transparent,rgba(0,0,0,.85));color:#fff;font:600 13.5px/1.3 ui-sans-serif,system-ui,sans-serif}
  .yt iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
  .yt button:focus-visible{outline:3px solid var(--accent,#f5b83d);outline-offset:-3px}`;
  const style = document.createElement("style"); style.textContent = css; document.head.append(style);
  function mount(node) {
    if (node.dataset.ytMounted) return;
    node.dataset.ytMounted = "1";
    const id = node.dataset.yt, title = node.dataset.title || "YouTube video", start = node.dataset.start || "";
    node.classList.add("yt");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "▶ Play: " + title);
    btn.innerHTML = `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg"><span class="play" aria-hidden="true">▶</span><span class="cap"></span>`;
    btn.querySelector(".cap").textContent = "▶ " + title;
    btn.onclick = () => {
      const f = document.createElement("iframe");
      f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? "&start=" + start : ""}`;
      f.title = title;
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      f.allowFullscreen = true;
      node.replaceChildren(f);
    };
    node.append(btn);
  }
  const scan = () => document.querySelectorAll("[data-yt]").forEach(mount);
  window.YT_SCAN = scan;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan); else scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
