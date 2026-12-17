/* Wiki Hub SPA v2 (ADR-0002) — client-side only. Loads content.json
   (fused by wiki-hub-build.py); Markdown via vendored marked.js.
   Routes: #home (project dashboard) · #p/<notebook-id>/<file-index>. */
let DATA = null;
let state = { nb: -1, file: 0 }; // nb = index into ALL(); -1 = dashboard

const $ = (sel) => document.querySelector(sel);
const navEl = () => $("#nav");
const ALL = () => [DATA.platform, ...DATA.projects].filter(Boolean);
const prettySec = (s) =>
  s === "overview" ? "Overview" : s.charAt(0).toUpperCase() + s.slice(1);

async function init() {
  try {
    DATA = await (await fetch("content.json", { cache: "no-store" })).json();
  } catch (e) {
    $("#content").innerHTML = "<div class='empty'>content.json failed to load</div>";
    return;
  }
  DATA.platform = DATA.platform && DATA.platform.files && DATA.platform.files.length
    ? DATA.platform : null;
  DATA.projects = Array.isArray(DATA.projects) ? DATA.projects : [];
  const pages = ALL().reduce((a, n) => a + n.files.length, 0);
  $("#meta").textContent = `fused ${DATA.generated_at_utc} · ` +
    `${DATA.projects.length} projects · ${pages} pages`;
  renderNav();
  if (location.hash.startsWith("#p/")) {
    const [, n, f] = location.hash.split("/");
    const i = ALL().findIndex((x) => x.id === n);
    if (i >= 0) state = { nb: i, file: parseInt(f, 10) || 0 };
  } else {
    state = { nb: -1, file: 0 };
  }
  show();
  $("#search").addEventListener("input",
    () => filterNav($("#search").value.trim().toLowerCase()));
}

function sectionBlock(nb, i) {
  let html = `<div class="nb-block ${nb.kind}${state.nb === i ? "" : " collapsed"}" data-nb="${i}">` +
    `<div class="nb-title" data-goto="${i}">${nb.kind === "platform" ? "⚙" : "📁"} ${escapeHtml(nb.name)}` +
    `<span class="chip chip-${nb.status}">${escapeHtml(nb.status)}</span></div>` +
    `<div class="nb-desc">${escapeHtml(nb.description || "")}</div>`;
  // absorbed map: sub targets are removed from the flat list and nested
  // under their parent (recursively) — specs/hub-ia-v2.md "Rail sublists"
  const childMap = {}, desc = {};
  const collect = (k) => {
    if (desc[k]) return desc[k];
    const set = new Set();
    desc[k] = set;
    Object.entries(childMap).filter(([, p]) => +p === k).forEach(([c]) => {
      set.add(+c);
      collect(+c).forEach((x) => set.add(x));
    });
    return set;
  };
  nb.files.forEach((f, j) => (f.sub || []).forEach((s) => {
    const si = nb.files.findIndex((x) => x.path === s.p || x.path.endsWith("/" + s.p));
    if (si >= 0 && !(si in childMap)) childMap[si] = j;
  }));
  nb.files.forEach((f, j) => collect(j));
  const siOf = (p) => nb.files.findIndex((x) => x.path === p || x.path.endsWith("/" + p));
  const renderEntry = (j, depth) => {
    const f = nb.files[j];
    const pad = depth ? ` style="padding-left:${24 + depth * 18}px"` : "";
    let h = `<a class="page${depth ? " sub" : ""}" data-nb="${i}" data-file="${j}" href="#p/${escapeHtml(nb.id)}/${j}"${pad}>${escapeHtml(f.title)}</a>`;
    const subs = (f.sub || []).map((s) => siOf(s.p)).filter((x) => x >= 0);
    if (subs.length) {
      const all = [j, ...[...(desc[j] || [])]];
      h += `<div class="sublist" data-parent="${j}" data-files="${all.join(",")}">`;
      subs.forEach((si) => { h += renderEntry(si, depth + 1); });
      h += `</div>`;
    }
    return h;
  };
  let sec = null;
  nb.files.forEach((f, j) => {
    if (f.section !== sec) {
      sec = f.section;
      html += `<div class="sec-header">${escapeHtml(prettySec(sec))}</div>`;
    }
    if (j in childMap) return; // absorbed under its parent's sublist
    html += renderEntry(j, 0);
  });
  return html + "</div>";
}

function renderNav() {
  let blocks = "";
  let i = 0;
  if (DATA.platform) { blocks += sectionBlock(DATA.platform, i); i++; }
  DATA.projects.forEach((nb) => { blocks += sectionBlock(nb, i); i++; });
  navEl().innerHTML = `<a class="dash-link" href="#home">🏠 Dashboard</a>` + blocks;
  navEl().querySelectorAll("[data-goto]").forEach((el) =>
    el.addEventListener("click", () => { state = { nb: +el.dataset.goto, file: 0 }; show(); }));
  navEl().querySelectorAll(".page").forEach((el) =>
    el.addEventListener("click", () => { state = { nb: +el.dataset.nb, file: +el.dataset.file }; show(); }));
}

function renderDashboard() {
  const tags = (nb) => (nb.tags || [])
    .map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("");
  const link = (nb) => nb.repo
    ? `<a class="card-repo" href="${escapeHtml(nb.repo)}" target="_blank" rel="noopener">repo ↗</a>`
    : "";
  const card = (nb) => {
    const i = ALL().findIndex((x) => x.id === nb.id);
    return `<div class="card${nb.kind === "platform" ? " platform-card" : ""}" data-nb="${i}">
      <div class="card-name">${nb.kind === "platform" ? "⚙" : "📁"} ${escapeHtml(nb.name)}</div>
      <div class="card-desc">${escapeHtml(nb.description || "")}</div>
      <div class="card-meta"><span class="chip chip-${nb.status}">${escapeHtml(nb.status)}</span> ${tags(nb)} ${link(nb)}</div>
      <div class="card-foot">${nb.files.length} pages · Open →</div></div>`;
  };
  $("#content").innerHTML = `<div class="dash"><h1>Project Dashboard</h1>` +
    `<p class="lead">${DATA.projects.length} project${DATA.projects.length === 1 ? "" : "s"} · platform docs at the end</p>` +
    `<div class="cards">${DATA.projects.map(card).join("")}${DATA.platform ? card(DATA.platform) : ""}</div></div>`;
  document.querySelectorAll(".card").forEach((c) =>
    c.addEventListener("click", () => { state = { nb: +c.dataset.nb, file: 0 }; show(); }));
  document.querySelectorAll(".card-repo").forEach((r) =>
    r.addEventListener("click", (ev) => ev.stopPropagation()));
}

function show() {
  setRail(false); // any navigation from the drawer closes it
  if (state.nb < 0 || !ALL()[state.nb]) {
    state = { nb: -1, file: 0 };
    history.replaceState(null, "", "#home");
    document.title = "Wiki Hub — project dashboard";
    navEl().querySelectorAll(".nb-block").forEach((el) => el.classList.add("collapsed"));
    renderDashboard();
    $("#main").scrollTop = 0;
    return;
  }
  const nb = ALL()[state.nb];
  const file = nb.files[Math.max(0, Math.min(state.file, nb.files.length - 1))];
  document.querySelectorAll(".page").forEach((el) =>
    el.classList.toggle("active", +el.dataset.nb === state.nb && +el.dataset.file === state.file));
  navEl().querySelectorAll(".nb-block").forEach((el) =>
    el.classList.toggle("collapsed", +el.dataset.nb !== state.nb));
  history.replaceState(null, "", `#p/${nb.id}/${state.file}`);
  document.title = `${file.title} — ${nb.name}`;
  const icon = nb.kind === "platform" ? "⚙" : "📁";
  $("#content").innerHTML = `<div class="crumb">${icon} ${escapeHtml(nb.name)} / ` +
    `${escapeHtml(prettySec(file.section))} / ${escapeHtml(file.title)}</div>` +
    marked.parse(file.body, { gfm: true, breaks: false });
  $("#main").scrollTop = 0;
  const active = navEl().querySelector(".page.active");
  if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
  wireAnchors();
  collapseTables();
}

/* markdown links stay inside the SPA when they point at bundled pages */
function wireAnchors() {
  document.querySelectorAll("#content a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (href.endsWith(".md")) {
      a.href = "#"; a.addEventListener("click", (ev) => {
        ev.preventDefault();
        gotoFile(href.replace(/^\.\//, ""));
      });
    } else if (href.startsWith("http")) {
      a.target = "_blank"; a.rel = "noopener";
    }
  });
}

/* any "###" heading directly followed by a table collapses into a
   <details> block (heading = toggle, closed by default) */
function collapseTables() {
  const c = $("#content");
  [...c.children].forEach((el) => {
    if (el.tagName !== "H3") return;
    const tbl = el.nextElementSibling;
    if (!tbl || tbl.tagName !== "TABLE") return;
    const det = document.createElement("details");
    det.className = "coll";
    const sum = document.createElement("summary");
    det.appendChild(sum);
    c.insertBefore(det, el);   // anchor BEFORE moving children in
    sum.appendChild(el);       // heading moves into the summary
    det.appendChild(tbl);      // table moves inside the closed block
  });
}

function gotoFile(path) {
  const nb = ALL()[state.nb];
  if (!nb) return;
  const idx = nb.files.findIndex((f) => f.path === path || f.path.endsWith("/" + path));
  if (idx < 0) {
    const any = ALL().flatMap((n, i) => n.files.map((f, j) => ({ i, j, p: f.path })))
      .find((f) => f.p === path || f.p.endsWith("/" + path));
    if (any) { state = { nb: any.i, file: any.j }; show(); }
    return;
  }
  state = { nb: state.nb, file: idx }; show();
}

function filterNav(q) {
  document.querySelectorAll(".nb-block").forEach((blk) => {
    const i = +blk.dataset.nb;
    const items = [...blk.querySelectorAll(".page")];
    let visible = 0;
    items.forEach((it) => {
      const f = ALL()[i].files[+it.dataset.file];
      const hit = !q || (f.title + " " + f.path + " " + f.body).toLowerCase().includes(q);
      it.classList.toggle("hidden", !hit);
      if (hit) visible++;
    });
    blk.classList.toggle("collapsed", q ? visible === 0 : state.nb !== i);
    blk.classList.toggle("hidden", q ? visible === 0 : false);
    items.forEach((it) => {
      const f = ALL()[i].files[+it.dataset.file];
      it.innerHTML = q ? highlight(f.title, q) : escapeHtml(f.title);
    });
  });
}

function highlight(text, q) {
  if (!q) return escapeHtml(text);
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return escapeHtml(text);
  return escapeHtml(text.slice(0, i)) + "<mark>" + escapeHtml(text.slice(i, i + q.length)) + "</mark>" +
    escapeHtml(text.slice(i + q.length));
}

function escapeHtml(s) {
  return (s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* mobile rail: hidden by default; the topbar icon toggles it (≤820px).
   Desktop ignores .rail-open — the acting CSS lives inside the media query. */
const setRail = (open) => {
  document.body.classList.toggle("rail-open", open);
  $("#rail-toggle").setAttribute("aria-expanded", open ? "true" : "false");
};
$("#rail-toggle").addEventListener("click",
  () => setRail(!document.body.classList.contains("rail-open")));
$("#rail-backdrop").addEventListener("click", () => setRail(false));
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") setRail(false); });

init();
