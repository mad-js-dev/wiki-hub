/* Wiki Hub SPA — client-side only. Loads content.json (fused by
   wiki-hub-build.py), renders Markdown with vendored marked.js. */
let DATA = null;
let state = { nb: 0, file: -1 };

const $ = (sel) => document.querySelector(sel);
const navEl = () => $("#nav");

async function init() {
  try {
    DATA = await (await fetch("content.json", { cache: "no-store" })).json();
  } catch (e) {
    $("#content").innerHTML = "<div class='empty'>content.json failed to load</div>";
    return;
  }
  $("#meta").textContent = `fused ${DATA.generated_at_utc} · ${DATA.notebooks.length} notebooks · ` +
    `${DATA.notebooks.reduce((a, n) => a + n.files.length, 0)} pages`;
  renderNav();
  if (location.hash.startsWith("#p/")) {
    const [, n, f] = location.hash.split("/");
    const nb = DATA.notebooks.findIndex((x) => x.id === n);
    if (nb >= 0) { state = { nb, file: parseInt(f, 10) || 0 }; }
  }
  show();
  $("#search").addEventListener("input", () => filterNav($("#search").value.trim().toLowerCase()));
}

function renderNav() {
  navEl().innerHTML = DATA.notebooks.map((nb, i) => `
    <div class="nb-block" data-nb="${i}">
      <div class="nb-title" data-goto="${i}">📕 ${escapeHtml(nb.name)}</div>
      <div class="nb-desc">${escapeHtml(nb.description || "")}</div>
      ${nb.files.map((f, j) =>
        `<a class="page" data-nb="${i}" data-file="${j}" href="#p/${nb.id}/${j}">${escapeHtml(f.title)}</a>`
      ).join("")}
    </div>`).join("");
  navEl().querySelectorAll("[data-goto]").forEach((el) =>
    el.addEventListener("click", () => { state = { nb: +el.dataset.goto, file: 0 }; show(); }));
  navEl().querySelectorAll(".page").forEach((el) =>
    el.addEventListener("click", () => { state = { nb: +el.dataset.nb, file: +el.dataset.file }; show(); }));
}

function show() {
  const nb = DATA.notebooks[state.nb];
  const file = nb.files[Math.max(0, Math.min(state.file, nb.files.length - 1))];
  document.querySelectorAll(".page").forEach((el) =>
    el.classList.toggle("active", +el.dataset.nb === state.nb && +el.dataset.file === state.file));
  document.body.style.fontFamily = getComputedStyle(document.body).fontFamily;
  history.replaceState(null, "", `#p/${nb.id}/${state.file}`);
  document.title = `${file.title} — ${nb.name}`;
  const block = navEl().querySelector(`.block-${state.nb} .page.active, .page.active`);
  if (block && block.scrollIntoView) block.scrollIntoView({ block: "nearest" });
  const crumb = `${nb.name} / ${file.path}`;
  $("#content").innerHTML = `<div class="crumb">📕 ${crumb}</div>` +
    marked.parse(file.body, { gfm: true, breaks: false });
  $("#main").scrollTop = 0;
  wireAnchors();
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

function gotoFile(path) {
  const nb = DATA.notebooks[state.nb];
  const idx = nb.files.findIndex((f) => f.path === path || f.path.endsWith("/" + path));
  if (idx < 0) { const any = DATA.notebooks.flatMap((n, i) => n.files.map((f, j) => ({ i, j, p: f.path }))).find(f => f.p === path || f.p.endsWith("/" + path));
    if (any) { state = { nb: any.i, file: any.j }; show(); } return; }
  state = { nb: state.nb, file: idx }; show();
}

function filterNav(q) {
  document.querySelectorAll(".nb-block").forEach((blk) => {
    const items = [...blk.querySelectorAll(".page")];
    let visible = 0;
    items.forEach((it) => {
      const nb = DATA.notebooks[+it.dataset.nb], f = nb.files[+it.dataset.file];
      const hit = !q || (f.title + " " + f.path + " " + f.body).toLowerCase().includes(q);
      it.classList.toggle("hidden", !hit);
      if (hit) visible++;
    });
    blk.classList.toggle("hidden", q ? visible === 0 : false);
    if (q) blk.querySelectorAll(".page").forEach((it) => {
      const f = DATA.notebooks[+it.dataset.nb].files[+it.dataset.file];
      it.innerHTML = highlight(f.title, q);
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

init();
