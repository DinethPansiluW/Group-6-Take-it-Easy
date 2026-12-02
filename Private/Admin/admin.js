/* =====================================================================
   Take it Easy.lk — Admin  (Items · Couriers · Coupons)
   Your Google Sheet Web App link lives in  config.js  (not here).
   ===================================================================== */
const url = (typeof API_URL !== "undefined" ? API_URL : "").trim();

/* ---------------------------------------------------------------------
   1) HELPERS
   --------------------------------------------------------------------- */
// SHORTCUTS
// $("#id")  = find ONE element on the page (same as document.querySelector).
// esc()     = makes text safe before putting it into HTML. If a customer/item name
//             contains <script> or <b>, esc() turns it into harmless plain text.
// num()     = turns anything into a number (blank / text becomes 0).
// money()   = 1500 -> "LKR 1,500".   lsGet/lsSet/ssGet/ssSet = safe browser storage
//             (wrapped in try/catch because some browsers block storage).
// safeImg() = only allows real image links (https://… or data:image/…).
const $ = (s, r = document) => r.querySelector(s);
// esc(): makes text safe for HTML (turns < > & " into harmless symbols).
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
// num(): turns any value into a number; blank or text becomes 0.
const num = v => Number(v) || 0;
// money(): formats a number as a price, e.g. 1500 -> "LKR 1,500".
const money = n => "LKR " + Math.round(num(n)).toLocaleString("en-US");
// lsGet / lsSet: read and write the browser's saved settings (localStorage) without crashing if blocked.
const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} };
// ssGet / ssSet: same idea but kept only while this browser tab is open (sessionStorage, used for the login).
const ssGet = k => { try { return sessionStorage.getItem(k) } catch (e) { return null } };
const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v) } catch (e) {} };
// safeImg(): only lets real image links through (https://... or data:image/...).
const safeImg = u => /^(https?:\/\/|data:image\/)/i.test(String(u || "")) ? u : "";

// ICONS: small drawings (SVG paths). ico("plus") gives the HTML for the "+" icon.
const IC = {
  box:'<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  tag:'<path d="M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V3h9.8L20 10.2a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2Z"/><circle cx="16" cy="14.5" r="1.2"/>',
  truck:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  refresh:'<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
  out:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>', plus:'<path d="M12 5v14M5 12h14"/>', check:'<path d="m5 12 5 5L20 7"/>',
  trash:'<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  img:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  alert:'<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>', spin:'<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
  pin:'<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  ticket:'<path d="M3 6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a2 2 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-6Z"/><path d="M14 5v2M14 11v2M14 17v2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trend:'<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  save:'<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:'<path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.6 19 2 12 2 12a18 18 0 0 1 5.1-5.9M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M1 1l22 22"/>',
  weight:'<path d="M6 7h12l2 13H4L6 7Z"/><circle cx="12" cy="4.5" r="1.8"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2a3 2.2 0 0 0-5 0c0 3 5 1.6 5 4.6a3 2.2 0 0 1-5 0M12 6.5v11"/>',
  chat:'<path d="M21 12a8 8 0 0 1-11.7 7L3 21l2-5.2A8 8 0 1 1 21 12Z"/>',
  print:'<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  dl:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'
};
const ico = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24">${IC[n] || ""}</svg>`;
document.querySelectorAll("[data-i]").forEach(el => el.innerHTML = ico(el.dataset.i));

// TOAST: the little message that pops up at the bottom-right then disappears.
// type "ok" = green tick, "err" = red warning (stays a bit longer).
function toast(msg, type = "ok") {
  const t = document.createElement("div"); t.className = "toast " + type;
  t.innerHTML = ico(type === "ok" ? "check" : "alert") + `<span>${esc(msg)}</span>`;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.style.transition = ".3s"; t.style.opacity = 0; t.style.transform = "translateX(20px)"; setTimeout(() => t.remove(), 300) }, type === "ok" ? 2600 : 5200);
}
// CONFIRM BOX: a nicer "Are you sure?" pop-up. Returns a Promise:
//   await confirmBox(...)  ->  true if they pressed the red button, false if Cancel.
function confirmBox(title, text, okLabel = "Remove") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4><p>${esc(text)}</p><div class="acts"><button class="btn" data-v="0">Cancel</button><button class="btn danger" data-v="1">${esc(okLabel)}</button></div></div>`;
    d.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b || e.target === d) { d.remove(); res(!!b && b.dataset.v === "1") } });
    document.body.appendChild(d);
  });
}
// Turns a time into "just now", "5m ago", "2h ago" (used for "Synced … ago").
const agoTxt = d => { const s = Math.round((Date.now() - d) / 1000); if (s < 10) return "just now"; if (s < 60) return s + "s ago"; const m = Math.round(s / 60); if (m < 60) return m + "m ago"; const h = Math.round(m / 60); return h < 24 ? h + "h ago" : Math.round(h / 24) + "d ago" };

/* ---------------------------------------------------------------------
   2) GOOGLE SHEET  (browser -> Apps Script -> Sheet)
   POST uses "text/plain" so the browser skips the CORS pre-flight check.
   --------------------------------------------------------------------- */
// api() = THE ONLY PLACE that talks to Google.
//   browser --(fetch POST, JSON)--> Apps Script (Code.gs) --> Google Sheet
// payload example: { action:"saveTable", password:"…", table:"items", rows:[…] }
// Code.gs answers { ok:true, ... } or { ok:false, error:"message" }; we turn errors into
// exceptions so the rest of the code can use try/catch.
async function api(payload) {
  if (!url) throw new Error("Web App link is missing. Open config.js and paste it there.");
  let res;
  try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) }); }
  catch (e) { throw new Error("Could not reach Google. Check your internet connection and the link."); }
  let data;
  try { data = await res.json(); }
  catch (e) { throw new Error("Unexpected reply. Is the Web App deployed with 'Who has access: Anyone'?"); }
  if (!data.ok) throw new Error(data.error || "Server error");
  return data;
}

/* ---------------------------------------------------------------------
   3) STATE + ITEM HELPERS
   --------------------------------------------------------------------- */
// "Low stock" warning appears when quantity is this number or less.
const LOW_STOCK = 5;
// S = the app's MEMORY (state). Everything the page needs to remember lives here.
//   pw        admin password (kept only while logged in)
//   items     all products read from the Sheet          cats   saved category names
//   tab       which left-menu tab is open               q / cat  search text / category chip
//   d         the item being edited in the side panel   dirty  true = unsaved changes
//   known     set of item IDs we already saw (to detect items added by someone else)
//   fresh     IDs to highlight briefly                  timer  the auto-refresh clock
const S = { pw: "", items: [], cats: [], tab: "items", q: "", cat: "All", d: null, dirty: false, saving: false, addingCat: false,
            known: new Set(), fresh: new Set(), lastSync: null, refreshing: false, timer: null,
            couriers: [], rates: [], coupons: [], orders: [], cTab: "couriers", cFilter: "All", rFilter: "All", cpEdit: null, cBusy: 0 };   // couriers / coupons tabs (see sections 11 and 12)

// Puts everything the Sheet returned into memory. Used after login and on every refresh.
// Couriers/areas are skipped while you are typing in them or a save is running, so a refresh never wipes your edit.
const typingInView = () => { const a = document.activeElement; return !!a && a !== document.body && $("#view").contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) };
// applyData(): takes the data read from the Google Sheet and stores it in the app memory (S):
// // items, saved categories, orders, couriers, areas and coupons.
function applyData(a) {
  S.items = normItems(a.items || []); S.cats = catsFromConfig(a.config); S.orders = a.orders || [];
  S.cChanged = false;
  if (!S.cBusy && !(S.tab === "couriers" && typingInView())) {
    const before = JSON.stringify([S.couriers, S.rates]);
    S.couriers = normCouriers(a.couriers); S.rates = normRates(a.areas); S.cChanged = before !== JSON.stringify([S.couriers, S.rates]);
  }
  if (!S.cBusy) S.coupons = normCoupons(a.coupons);
}

// Sheet rows can be a bit inconsistent (Images may be text, SubVariants may be an array).
// normItems() cleans every row so the rest of the code can rely on one shape:
//   Images = array of links,  SubVariants = JSON text.
function normItems(rows) {
  return (rows || []).map(i => {
    const it = Object.assign({}, i);
    if (!Array.isArray(it.Images)) it.Images = it.Images ? [it.Images] : [];
    if (it.ImageURL && !it.Images.includes(it.ImageURL)) it.Images.unshift(it.ImageURL);
    if (Array.isArray(it.SubVariants)) it.SubVariants = JSON.stringify(it.SubVariants);
    if (!it.SubVariants) it.SubVariants = "[]";
    return it;
  });
}
// "Variants" (sizes/colours) are stored in ONE Sheet cell as JSON text.
// varsOf(item) turns that text back into a real array (or [] if empty/broken).
const varsOf = it => { try { const v = JSON.parse(it.SubVariants || "[]"); return Array.isArray(v) ? v : [] } catch (e) { return [] } };
// Total stock: if the item has variants add up their quantities, else use Stock.
const stockOf = it => { const v = varsOf(it); return v.length ? v.reduce((s, x) => s + num(x.qty), 0) : num(it.Stock) };
// Coloured label: green "N in stock", yellow "Low", red "Out of stock".
const stockBadge = n => n <= 0 ? '<span class="sb out">Out of stock</span>' : n <= LOW_STOCK ? `<span class="sb low">Low · ${n}</span>` : `<span class="sb ok">${n} in stock</span>`;
// <img> if there is a valid photo, otherwise the grey picture icon.
const imgTag = (u, alt = "") => safeImg(u) ? `<img src="${esc(u)}" alt="${esc(alt)}" loading="lazy">` : ico("img");

// categories = ones saved in the Sheet's Config tab (CATEGORIES) + ones already used by items
// CATEGORIES
// Categories come from two places: (1) the Config tab row "CATEGORIES" (so a new category
// exists before any item uses it) and (2) categories already used by items.
// allCats() merges both, removes duplicates and sorts A-Z.
const catsFromConfig = cfg => { const r = (cfg || []).find(x => x.Key === "CATEGORIES"); if (!r) return []; try { const a = JSON.parse(r.Value); return Array.isArray(a) ? a.map(String).filter(Boolean) : [] } catch (e) { return [] } };
// allCats(): the full list of categories = saved ones + ones used by items, trimmed, no duplicates, A-Z.
const allCats = () => [...new Set([...S.cats, ...S.items.map(i => i.Category)].map(c => String(c == null ? "" : c).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/* ---------------------------------------------------------------------
   4) LEFT MENU  (only Items is built — the others show "In development")
   --------------------------------------------------------------------- */
// LEFT MENU. Items, Couriers and Coupons are built. Orders and Income are still "Soon"
// (a teammate adds their code in render() below).
const TABS = [
  { id: "orders",   name: "Orders",   icon: "box" },
  { id: "items",    name: "Items",    icon: "tag" },
  { id: "income",   name: "Income",   icon: "wallet" },
  { id: "couriers", name: "Couriers", icon: "truck" },
  { id: "coupons",  name: "Coupons",  icon: "ticket" }
];
// Draws the left menu buttons; the active tab gets the highlighted style.
function renderNav() {
  $("#nav").innerHTML = TABS.map(t => `<button class="nav-btn ${t.id === S.tab ? "active" : ""}" data-tab="${t.id}">${ico(t.icon)}<span class="nm">${esc(t.name)}</span>${t.id === "orders" && S.orders.filter(o => o.Status === "Placed").length ? `<span class="badge" title="Orders waiting to be accepted">${S.orders.filter(o => o.Status === "Placed").length}</span>` : ""}</button>`).join("");
}
// Switch tab: close any open panel, update the title, redraw the page.
function showTab(id) {
  S.tab = id; S.cpEdit = null; S.selected.clear(); renderNav(); closeDrawer(true);
  $("#csvBtn").classList.toggle("hidden", id !== "orders" && id !== "income");
  $("#pageTitle").textContent = TABS.find(t => t.id === id).name;
  render(); window.scrollTo(0, 0);
}
// render() = REDRAW THE PAGE. Puts the HTML for the current tab inside <div id="view">.
// It keeps your scroll position so the page doesn't jump when auto-refresh redraws.
function render() {
  const keep = window.scrollY;
  $("#view").innerHTML = S.tab === "items" ? vItems() : S.tab === "couriers" ? vCouriers() : S.tab === "coupons" ? vCoupons()
    : S.tab === "orders" ? vOrders() : vIncome();
  renderNav();
  if (S.tab === "coupons") initCoupons();
  window.scrollTo(0, keep);
}

/* ---------------------------------------------------------------------
   5) ITEMS PAGE
   --------------------------------------------------------------------- */
// vItems() builds the Items page HTML as a string:
//   4 stat cards -> search + Add button -> category chips -> grid of item cards.
// Filtering: an item is shown if it matches the chosen chip AND the search text.
function vItems() {
  const cats = allCats(), q = S.q.trim().toLowerCase();
  const list = S.items.filter(i => (S.cat === "All" || String(i.Category || "").trim() === S.cat) && (!q || [i.ID, i.Name, i.Category].join(" ").toLowerCase().includes(q)));
  const units = S.items.reduce((s, i) => s + stockOf(i), 0);
  const value = S.items.reduce((s, i) => { const v = varsOf(i); return s + (v.length ? v.reduce((a, x) => a + num(x.qty) * num(x.cost || i.Cost), 0) : num(i.Stock) * num(i.Cost)) }, 0);
  const low = S.items.filter(i => { const n = stockOf(i); return n > 0 && n <= LOW_STOCK }).length, out = S.items.filter(i => stockOf(i) <= 0).length;
  const st = (l, v, sub, cls = "") => `<div class="glass kpi ${cls}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`;
  return `<div class="istats">
      ${st("Products", S.items.length, cats.length + " categories")}
      ${st("Units in stock", units.toLocaleString("en-US"), "all variants")}
      ${st("Stock value (cost)", "<small>LKR</small>" + Math.round(value).toLocaleString("en-US"), "what your stock cost you")}
      ${st("Needs attention", low + out, low + " low · " + out + " out", low + out ? "loss" : "")}
    </div>
    <div class="toolbar"><div class="search">${ico("search")}<input class="inp" id="iq" placeholder="Search items by name, ID or category…" value="${esc(S.q)}"></div>
      <button class="btn primary" data-act="new">${ico("plus")} Add item</button></div>
    <div class="icats"><button class="chip ${S.cat === "All" ? "on" : ""}" data-icat="All"><i></i>All <b>${S.items.length}</b></button>
      ${cats.map(c => `<span class="cwrap ${S.cat === c ? "on" : ""}"><button class="chip" data-icat="${esc(c)}"><i></i>${esc(c)} <b>${S.items.filter(i => String(i.Category || "").trim() === c).length}</b></button><span class="cact"><button type="button" class="cbtn" data-cact="edit" data-c="${esc(c)}" title="Rename category" aria-label="Rename category ${esc(c)}">${ico("pencil")}</button><button type="button" class="cbtn del" data-cact="del" data-c="${esc(c)}" title="Remove category" aria-label="Remove category ${esc(c)}">${ico("trash")}</button></span></span>`).join("")}</div>
    <div class="igrid">
      <div class="addcard" data-act="new"><div>${ico("plus")}Add new item<div class="meta" style="font-weight:500;margin-top:4px">Photos, price, stock &amp; variants</div></div></div>
      ${list.map(i => { const v = varsOf(i), p = num(i.Price), m = p ? Math.round((p - num(i.Cost)) / p * 100) : 0;
        return `<div class="glass icard ${S.fresh.has(i.ID) ? "fresh" : ""}" data-item="${esc(i.ID)}"><div class="ithumb">${imgTag(i.Images[0], i.Name)}${v.length ? `<span class="vc">${v.length} variants</span>` : ""}</div>
          <div class="ibody"><div class="meta mono">${esc(i.ID)} · ${esc(i.Category || "—")}</div><div class="nm">${esc(i.Name)}</div><div>${stockBadge(stockOf(i))}</div>
          <div class="pr"><b>${money(i.Price)}${v.length ? "+" : ""}</b><span class="meta ${m < 0 ? "neg" : "pos"}">${m}% margin</span></div></div></div>`; }).join("")}
    </div>${list.length ? "" : `<div class="glass empty" style="margin-top:14px">${ico("tag")}<div><b>No items match</b></div></div>`}`;
}

/* ---------------------------------------------------------------------
   6) ITEM EDITOR  (slide-in panel: add / edit / remove)
   --------------------------------------------------------------------- */
// ITEM EDITOR (the panel that slides in from the right)
// openEditor(id)   id given  -> edit that item;  null -> blank form for a NEW item.
// It makes a COPY of the item in S.d (the "draft"), so nothing changes in the real list
// until you press Save.
function openEditor(id) {
  const it = id ? S.items.find(x => x.ID === id) : null;
  S.addingCat = false;
  S.d = it ? { isNew: false, ID: it.ID, Name: it.Name || "", Category: it.Category || "", Price: it.Price, Cost: it.Cost, Weight_g: it.Weight_g, Stock: it.Stock, Description: it.Description || "",
                Images: [...it.Images], vars: varsOf(it).map(v => ({ name: v.name || "", price: v.price, cost: v.cost, qty: v.qty, weight: v.weight, image: v.image || "" })) }
          : { isNew: true, ID: "", Name: "", Category: S.cat !== "All" ? S.cat : "", Price: "", Cost: "", Weight_g: 350, Stock: 1, Description: "", Images: [], vars: [] };
  S.dirty = false; paintEditor();
}
// paintEditor() writes the panel's HTML once. After that, small parts (photos, variants,
// category, profit box) are updated separately so typing never loses focus.
function paintEditor() {
  const d = S.d, dr = $("#drawer");
  dr.classList.add("wide");
  dr.innerHTML = `
  <div class="dr-head"><div style="flex:1;min-width:0"><div class="ed-hero"><span class="pill mono" id="idPill">${d.ID ? esc(d.ID) : "Item number · auto"}</span><span class="dirty" id="dirtyTag">● Unsaved changes</span></div>
      <h3 id="edTitle" style="margin-top:6px">${d.isNew ? "Add new item" : esc(d.Name || "Edit item")}</h3></div>
    <button class="icon-btn" data-act="close" title="Close">${ico("x")}</button></div>
  <div class="dr-body">
    <div class="sec"><h5>Basic details</h5>
      <div class="field"><label>Item name *</label><input class="inp" data-d="Name" maxlength="120" placeholder="e.g. Wireless Earbuds Pro" value="${esc(d.Name)}"></div>
      <div class="two" style="margin-top:12px">
        <div class="field"><label>Category</label><div id="catArea"></div></div>
        <div class="field"><label>Item number</label><input class="inp mono" id="idIn" value="${esc(d.ID)}" placeholder="Generated when you save" disabled></div>
      </div>
      <div class="field" style="margin-top:12px"><label>Description</label><textarea class="inp" data-d="Description" placeholder="What makes this item great?">${esc(d.Description)}</textarea></div></div>

    <div class="sec"><h5>Pricing &amp; stock</h5>
      <div class="three">
        <div class="field"><label>Selling price (LKR) *</label><input class="inp" type="number" min="0" inputmode="decimal" data-d="Price" value="${esc(d.Price)}"></div>
        <div class="field"><label>Your cost (LKR)</label><input class="inp" type="number" min="0" inputmode="decimal" data-d="Cost" value="${esc(d.Cost)}"></div>
        <div class="field"><label id="stockLbl">Stock</label><input class="inp" type="number" min="0" inputmode="numeric" data-d="Stock" id="stockIn" value="${esc(d.Stock)}"></div>
      </div>
      <div class="calc" id="calc"></div>
      <div class="field" style="max-width:200px;margin-top:12px"><label>Weight (grams)</label><input class="inp" type="number" min="0" data-d="Weight_g" value="${esc(d.Weight_g)}"></div>
      <p class="hint">Customers never see your cost. Weight is used for delivery cost. The item number is created automatically and a Google Drive folder “<span class="mono">number_name</span>” keeps its photos.</p></div>

    <div class="sec"><h5>Photos <span class="faint" style="text-transform:none;letter-spacing:0">· first photo is the main image</span></h5>
      <div class="drop" id="drop" tabindex="0" role="button">${ico("img")}<b>Drop photos here or click to upload</b><span class="hint">JPG / PNG / WebP · resized automatically · saved in this item's Drive folder</span></div>
      <div class="thumbs" id="thumbs"></div>
      <div class="urlrow"><input class="inp" id="imgUrl" placeholder="…or paste an image link (https://…)"><button class="btn" data-act="addurl">Add</button></div></div>

    <div class="sec"><h5>Variants <span class="faint" style="text-transform:none;letter-spacing:0">· sizes, colours, models (optional)</span></h5>
      <div id="vars"></div>
      <div class="qa"><button class="btn sm" data-act="addvar">${ico("plus")} Add variant</button></div>
      <p class="hint" id="varHint"></p></div>
  </div>
  <div class="dr-foot">
    <button class="btn primary" data-act="save" id="saveBtn">${ico("check")} ${d.isNew ? "Add item" : "Save changes"}</button>
    ${d.isNew ? "" : `<button class="btn" data-act="dup">${ico("copy")} Duplicate</button><button class="btn danger" data-act="remove" style="margin-left:auto">${ico("trash")} Remove item</button>`}
  </div>`;
  dr.classList.add("on"); dr.setAttribute("aria-hidden", "false"); $("#scrim").classList.add("on");
  renderCat(); renderThumbs(); renderVars(); calc(); bindDrop();
}
// dirty() = remember "there are unsaved changes" (shows the orange tag, enables the warning).
const dirty = () => { S.dirty = true; const t = $("#dirtyTag"); if (t) t.classList.add("on") };
// Close the panel. If there are unsaved changes it asks first (unless force = true).
function closeDrawer(force) {
  if (!force && S.d && S.dirty && !confirm("Discard unsaved changes?")) return false;
  S.d = null; S.dirty = false; S.addingCat = false; S.openId = null;
  const dr = $("#drawer"); dr.classList.remove("on", "wide"); dr.setAttribute("aria-hidden", "true"); $("#scrim").classList.remove("on"); return true;
}

/* --- category dropdown + "add new category" --- */
// CATEGORY DROPDOWN: a <select> with every category + "＋ Add new category…".
// When "adding" mode is on, a small box (name + Add/Cancel) appears under it.
function renderCat() {
  const d = S.d, cats = allCats(); if (d.Category && !cats.includes(d.Category)) cats.push(d.Category);
  $("#catArea").innerHTML = `<select class="inp" id="catSel"><option value="">Select category…</option>
      ${cats.map(c => `<option value="${esc(c)}" ${c === d.Category ? "selected" : ""}>${esc(c)}</option>`).join("")}
      <option value="__new">＋ Add new category…</option></select>
    ${S.addingCat ? `<div class="newcat"><input class="inp" id="newCat" maxlength="40" placeholder="New category name"><button class="btn primary sm" data-act="catadd">Add</button><button class="btn sm" data-act="catcancel">Cancel</button></div>` : ""}`;
  if (S.addingCat) $("#newCat").focus();
}
// renameCategoryTo(): renames a category everywhere (every item that uses it + the saved category list). Used by the pencil on the Items page chips.
async function renameCategoryTo(old, to) {
  to = String(to || "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!to) return toast("Type a category name", "err");
  if (to === old) return;
  const merge = allCats().some(c => c !== old && c.toLowerCase() === to.toLowerCase());
  if (merge && !(await confirmBox("Merge into “" + to + "”?", "“" + to + "” already exists. Items from “" + old + "” will move into it.", "Merge"))) return;
  await catApi({ action: "renameCategory", from: old, to }, old, to, "Category renamed");
}
// removeCategory(): asks for confirmation, then removes the category. Items are kept, they just become uncategorised.
async function removeCategory(name) {
  if (!name) return;
  const n = S.items.filter(x => String(x.Category || "").trim() === name).length;
  if (!(await confirmBox("Remove category “" + name + "”?", n ? n + " item(s) use it. They will NOT be deleted — they just become uncategorised." : "No items use it.", "Remove"))) return;
  await catApi({ action: "deleteCategory", name }, name, "", "Category removed");
}
// chipAction(): the pencil / trash buttons that appear when you hover a category chip on the Items page.
async function chipAction(kind, name) {
  if (kind === "edit") {
    const v = await formDialog("Rename category", [{ label: "Category name", value: name }], "Rename"); if (!v) return;
    await renameCategoryTo(name, v[0]);
  } else if (kind === "del") await removeCategory(name);
}
function catApi(payload, from, to, okMsg) {
  // 1) change the page at once (same rule as Code.gs: merging into an existing category keeps ITS spelling)
  const low = x => String(x).toLowerCase(), list = allCats(), same = list.find(c => c !== from && low(c) === low(to));
  if (same) to = same;
  S.items.forEach(x => { if (String(x.Category || "").trim() === from) x.Category = to });
  const seen = new Set(); S.cats = list.map(c => c === from ? to : c).filter(c => c && !seen.has(low(c)) && seen.add(low(c)));
  if (S.d && S.d.Category === from) S.d.Category = to;                         // the item being edited follows the change
  if (S.cat === from) S.cat = to || "All";
  toast(okMsg); render(); if (S.d) renderCat();
  // 2) save in the background; the server's answer is only used to confirm
  return queueSave(async () => {
    try { await api(Object.assign({ password: S.pw }, payload)) }
    catch (e) { throw new Error(/Unknown action/i.test(e.message) ? "Code.gs on Google is old — paste the new Code.gs and Deploy > Manage deployments > New version" : e.message) }
  });
}
// Adds a new category:
//  1) if it already exists (any capital/small letters) -> just select it
//  2) otherwise select it now, then SAVE it to the Sheet's Config tab (key CATEGORIES).
// Config is read first and sent back unchanged except our row, so WhatsApp number,
// Koko %, etc. are never lost.
async function addCategory() {
  const name = ($("#newCat").value || "").trim().replace(/\s+/g, " ");
  if (!name) return toast("Type a category name", "err");
  const existing = allCats().find(c => c.toLowerCase() === name.toLowerCase());
  S.addingCat = false;
  if (existing) { S.d.Category = existing; dirty(); renderCat(); return toast("“" + existing + "” already exists — selected it") }
  S.cats.push(name); S.d.Category = name; dirty(); renderCat(); toast("Category “" + name + "” added");
  try {                                  // remember it in the Sheet (Config tab) even before an item uses it
    const cfg = ((await api({ action: "getAdminAll", password: S.pw })).config || []).map(r => ({ Key: r.Key, Value: r.Value }));
    const merged = [...new Set([...catsFromConfig(cfg), ...S.cats])], row = cfg.find(r => r.Key === "CATEGORIES");
    if (row) row.Value = JSON.stringify(merged); else cfg.push({ Key: "CATEGORIES", Value: JSON.stringify(merged) });
    await api({ action: "saveTable", password: S.pw, table: "config", rows: cfg });
    S.cats = merged; render();
  } catch (e) { toast("Category will be stored when you save the item (" + e.message + ")", "err") }
}

/* --- photos --- */
// PHOTOS: small previews of added photos. First one = "MAIN" (the shop image).
function renderThumbs() {
  $("#thumbs").innerHTML = S.d.Images.map((u, i) => `<div class="th">${imgTag(u)}${i === 0 ? '<span class="main">MAIN</span>' : `<button type="button" class="mk" data-act="main" data-i="${i}">Make main</button>`}<button type="button" class="x" data-act="delimg" data-i="${i}" title="Remove photo">${ico("x")}</button></div>`).join("");
}
// Reads a chosen photo and shrinks it to max 1000px (JPEG) so uploads are fast.
// Result is a "data:image/jpeg;base64,…" text. Code.gs later uploads it to Google Drive
// and stores only the Drive link in the Sheet.
function fileToDataUrl(file, max = 1000, q = 0.82) {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onerror = rej;
    r.onload = () => {
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return res(r.result);
      const img = new Image(); img.onerror = () => res(r.result);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", q));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
// Takes the chosen/dropped files, keeps only images, converts each one, then calls cb(list).
async function takeFiles(files, cb) {
  const imgs = [...files].filter(f => /^image\//.test(f.type)); if (!imgs.length) return toast("Please choose image files", "err");
  const out = []; for (const f of imgs) { try { out.push(await fileToDataUrl(f)) } catch (e) {} }
  if (out.length) cb(out);
}
// Opens the computer's "choose a photo" window (creates a hidden <input type=file>).
function pickFiles(multiple, cb) { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = multiple; i.onchange = () => takeFiles(i.files, cb); i.click() }
// Makes the dashed box accept clicks, keyboard and drag-and-drop of photos.
function bindDrop() {
  const z = $("#drop"); if (!z) return;
  const add = imgs => { S.d.Images.push(...imgs); dirty(); renderThumbs() };
  z.addEventListener("click", () => pickFiles(true, add));
  z.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); z.click() } });
  ["dragenter", "dragover"].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.classList.add("over") }));
  ["dragleave", "drop"].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.classList.remove("over") }));
  z.addEventListener("drop", e => takeFiles(e.dataTransfer.files, add));
}

/* --- variants + live profit --- */
// VARIANTS: one row per option (name, price, cost, qty, weight, photo).
function renderVars() {
  $("#vars").innerHTML = S.d.vars.map((v, i) => `<div class="vrow">
    <div class="vimg" data-act="vimg" data-i="${i}" title="Variant photo">${safeImg(v.image) ? `<img src="${esc(v.image)}" alt="">` : ico("img")}</div>
    <div class="field"><label>Name</label><input class="inp" data-v="${i}.name" value="${esc(v.name)}" placeholder="Medium / White"></div>
    <div class="field"><label>Price</label><input class="inp" type="number" min="0" data-v="${i}.price" value="${esc(v.price)}"></div>
    <div class="field"><label>Cost</label><input class="inp" type="number" min="0" data-v="${i}.cost" value="${esc(v.cost)}"></div>
    <div class="field"><label>Qty</label><input class="inp" type="number" min="0" data-v="${i}.qty" value="${esc(v.qty)}"></div>
    <div class="field"><label>Weight g</label><input class="inp" type="number" min="0" data-v="${i}.weight" value="${esc(v.weight)}"></div>
    <button class="icon-btn" data-act="delvar" data-i="${i}" title="Remove variant">${ico("trash")}</button></div>`).join("");
  $("#varHint").textContent = S.d.vars.length ? "Customers must choose a variant. Stock is the total of all variants." : "No variants? Leave empty — the item uses the price and stock above.";
}
// Sum of all variant quantities (whole numbers, never below 0).
const totalQty = () => S.d.vars.reduce((s, v) => s + Math.max(0, Math.floor(num(v.qty))), 0);
// Live profit box: profit = price - cost, margin = profit / price, markup = profit / cost.
// Also locks the Stock box when variants exist (stock becomes the variants' total).
function calc() {
  const d = S.d, el = $("#calc"); if (!d || !el) return;
  const p = num(d.Price), c = num(d.Cost), profit = p - c, m = p ? Math.round(profit / p * 100) : 0;
  el.innerHTML = `<div><span>Profit per unit</span><b class="${profit < 0 ? "neg" : "pos"}">${money(profit)}</b></div><div><span>Margin</span><b class="${m < 0 ? "neg" : m >= 15 ? "pos" : ""}">${m}%</b></div><div><span>Markup</span><b>${c ? Math.round(profit / c * 100) : 0}%</b></div>`;
  const st = $("#stockIn"), hasV = d.vars.length > 0; st.disabled = hasV; if (hasV) st.value = totalQty();
  $("#stockLbl").textContent = hasV ? "Stock (auto)" : "Stock";
}

/* --- editor events (delegated on the panel) --- */
// EDITOR EVENTS (listening on the panel):
//  "input"  fires on every keystroke: copies what you typed into the draft S.d
//           (data-d="Name" -> S.d.Name,  data-v="0.price" -> S.d.vars[0].price).
//  "change" fires when the dropdown changes.
const dr = $("#drawer");
dr.addEventListener("input", e => {
  const t = e.target; if (!S.d) return;
  if (t.dataset.d) { S.d[t.dataset.d] = t.value; t.classList.remove("bad"); if (t.dataset.d === "Name" && !S.d.isNew) $("#edTitle").textContent = t.value || "Edit item" }
  else if (t.dataset.v) { const [i, f] = t.dataset.v.split("."); S.d.vars[+i][f] = t.value; t.classList.remove("bad") }
  else return;
  dirty(); calc();
});
dr.addEventListener("change", e => {
  if (e.target.id !== "catSel" || !S.d) return;
  if (e.target.value === "__new") { S.addingCat = true; renderCat(); return }
  S.d.Category = e.target.value; dirty();
});
dr.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "newCat") { e.preventDefault(); addCategory() } if (e.key === "Enter" && e.target.id === "imgUrl") { e.preventDefault(); addUrl() } });
// Adds a photo from a pasted web link.
function addUrl() { const u = $("#imgUrl").value.trim(); if (!safeImg(u)) return toast("Enter a valid http(s) image link", "err"); S.d.Images.push(u); $("#imgUrl").value = ""; dirty(); renderThumbs() }

// All BUTTON CLICKS inside the app go through here. Each button has data-act="…".
// e.g. data-act="save" -> save();  data-act="remove" -> removeItem().
// Returns true if the click was handled.
function itemAction(a, el) {
  const d = S.d, i = Number(el.dataset.i);
  if (a === "new") { if (closeDrawer()) openEditor(null); return true }
  if (a === "close") { closeDrawer(); return true }
  if (!d) return false;
  if (a === "catadd") addCategory();
  else if (a === "catcancel") { S.addingCat = false; renderCat() }
  else if (a === "addurl") addUrl();
  else if (a === "delimg") { d.Images.splice(i, 1); dirty(); renderThumbs() }
  else if (a === "main") { const [m] = d.Images.splice(i, 1); d.Images.unshift(m); dirty(); renderThumbs() }
  else if (a === "addvar") { d.vars.push({ name: "", price: d.Price || 0, cost: d.Cost || 0, qty: 1, weight: d.Weight_g || 350, image: "" }); dirty(); renderVars(); calc() }
  else if (a === "delvar") { d.vars.splice(i, 1); dirty(); renderVars(); calc() }
  else if (a === "vimg") pickFiles(false, imgs => { d.vars[i].image = imgs[0]; dirty(); renderVars() });
  else if (a === "save") save();
  else if (a === "remove") removeItem(d.ID);
  else if (a === "dup") { const c = JSON.parse(JSON.stringify(d)); c.isNew = true; c.ID = ""; c.Name += " (copy)"; S.d = c; paintEditor(); dirty() }
  else return false;
  return true;
}

/* ---------------------------------------------------------------------
   7) SAVE / REMOVE  ->  Google Sheet "Items" tab + Google Drive folder
   Code.gs does the work for ONE item at a time (saveItem / deleteItem), so saving
   never overwrites other items. For a NEW item Code.gs creates the item number
   (the primary key), makes the Drive folder "<number>_<name>" and uploads the photos
   into it. It answers with the saved item + the full item list.
   --------------------------------------------------------------------- */
// Highlights a wrong field in red, focuses it and shows a message.
function bad(sel, msg) { const el = document.querySelector(sel); if (el) { el.classList.add("bad"); el.focus() } toast(msg, "err"); return false }
// Checks the form BEFORE sending: name, price, variant names/prices must be OK.
function validate() {
  const d = S.d;
  if (!d.Name.trim()) return bad('[data-d="Name"]', "Item name is required");
  if (d.Price === "" || num(d.Price) <= 0) return bad('[data-d="Price"]', "Enter a selling price");
  for (let i = 0; i < d.vars.length; i++) {
    if (!String(d.vars[i].name).trim()) return bad(`[data-v="${i}.name"]`, "Every variant needs a name");
    if (num(d.vars[i].price) <= 0) return bad(`[data-v="${i}.price"]`, "Every variant needs a price");
  }
  const names = d.vars.map(v => String(v.name).trim().toLowerCase());
  if (new Set(names).size !== names.length) return bad("#vars", "Variant names must be different");
  return true;
}
// SAVE button: validate -> build the row -> show "Uploading…" -> saveItem -> close panel.
// New item: ID is sent empty and the server answers with the generated number.
async function save() {
  const d = S.d; if (!d || S.saving || !validate()) return;
  const vars = d.vars.map(v => ({ name: String(v.name).trim(), price: num(v.price), cost: num(v.cost), qty: Math.max(0, Math.floor(num(v.qty))), weight: num(v.weight), image: v.image || "" }));
  const row = { ID: d.isNew ? "" : String(d.ID).trim(), Name: d.Name.trim(), Category: d.Category.trim(), Price: num(d.Price), Cost: num(d.Cost), Weight_g: num(d.Weight_g) || 350,
    Stock: vars.length ? vars.reduce((s, v) => s + v.qty, 0) : Math.max(0, Math.floor(num(d.Stock))), Description: d.Description.trim(),
    ImageURL: d.Images[0] || "", Images: d.Images, SubVariants: JSON.stringify(vars) };
  const btn = $("#saveBtn"); S.saving = true; btn.disabled = true;
  btn.innerHTML = ico("spin", "spin") + (d.Images.concat(vars.map(v => v.image)).some(u => String(u).startsWith("data:image/")) ? " Uploading photos to Drive…" : " Saving…");
  try {
    const wasNew = d.isNew;
    const res = await api({ action: "saveItem", password: S.pw, item: row });
    S.items = normItems(res.items || []); S.known = new Set(S.items.map(i => i.ID)); markSynced();
    const id = res.item.ID;
    if (row.Category && !S.cats.includes(row.Category) && !S.items.some(i => i.ID !== id && i.Category === row.Category)) S.cats = S.cats.filter(c => c !== row.Category);
    S.fresh = new Set([id]); setTimeout(() => S.fresh.clear(), 3000);
    toast(wasNew ? "Item " + id + " added" : "Item " + id + " saved"); closeDrawer(true); render();
  } catch (e) { toast(e.message, "err"); btn.disabled = false; btn.innerHTML = ico("check") + " Try again" }
  finally { S.saving = false }
}
// REMOVE ITEM: ask for confirmation, then Code.gs deletes the row and moves its Drive folder to the bin.
async function removeItem(id) {
  const it = S.items.find(x => x.ID === id);
  if (!(await confirmBox("Remove “" + (it ? it.Name : id) + "”?", "It will be deleted from your Google Sheet and the shop, and its Drive folder moves to the Drive bin. Old orders keep their own copy of the details."))) return;
  try { const res = await api({ action: "deleteItem", password: S.pw, id }); S.items = normItems(res.items || []); S.known = new Set(S.items.map(i => i.ID)); markSynced(); toast("Item removed"); closeDrawer(true); render() }
  catch (e) { toast(e.message, "err") }
}

/* ---------------------------------------------------------------------
   8) CONNECTION + AUTO-REFRESH  (every 30s; never touches what you are typing)
   --------------------------------------------------------------------- */
// AUTO-REFRESH + CONNECTION STATUS
// Every 30 seconds the page re-reads the Sheet. New items from other people appear,
// categories/IDs stay up to date. What you are typing is never touched.
const REFRESH_MS = 30000;
// The little dot in the sidebar: green = connected, orange blinking = syncing, red = offline.
function setConn(state, msg) {
  $("#connDot").className = "dot" + (state === "sync" ? " sync" : state === "err" ? " err" : "");
  $("#connTxt").textContent = msg || (state === "sync" ? "Syncing…" : state === "err" ? "Connection problem" : "Connected to Google Sheet");
}
// Remember "last synced now" and update the "Synced … ago" text.
function markSynced() { S.lastSync = new Date(); tickSync() }
// tickSync(): updates the small "Synced 2m ago" text in the top bar (runs every 15 seconds).
function tickSync() { $("#syncTxt").textContent = S.lastSync ? "Synced " + agoTxt(S.lastSync) : "" }
setInterval(tickSync, 15000);

// syncNow() = ask the Sheet for the latest data and update the page.
// It skips if a refresh/save is already running (so two requests never collide).
async function syncNow(manual = false) {
  if (S.refreshing || S.saving || S.cBusy) return;
  S.refreshing = true; setConn("sync");
  const rb = $("#refreshBtn"); rb.disabled = true; rb.innerHTML = ico("refresh", "spin") + " Refresh";
  try {
    const a = await api({ action: "getAdminAll", password: S.pw });
    const added = normItems(a.items || []).filter(i => !S.known.has(i.ID)).map(i => i.ID);
    applyData(a); const items = S.items; S.known = new Set(items.map(i => i.ID));
    const newOrders = S.orders.filter(o => !S.oKnown.has(o.OrderID)); S.oKnown = new Set(S.orders.map(o => o.OrderID));
    newOrders.forEach(o => S.newIds.add(o.OrderID));
    if (added.length) { S.fresh = new Set(added); setTimeout(() => S.fresh.clear(), 3000) }
    if (S.tab === "items" && document.activeElement !== $("#iq")) render();
    else if (S.tab === "couriers" && S.cChanged && !S.cBusy && !typingInView()) { render(); if (S.cTab === "districts") updateExample() }
    else if (S.tab === "coupons") renderCpGrid();
    else if ((S.tab === "orders" || S.tab === "income") && !typingInView() && document.activeElement !== $("#oq")) { render(); if (S.openId && !$("#drawer").contains(document.activeElement)) openOrder(S.openId, true) }
    else renderNav();
    if (S.d && $("#catSel") && !S.addingCat && !S.cBusy) renderCat();
    markSynced(); setConn("ok");
    if (added.length) toast(added.length === 1 ? "New item " + added[0] + " was added" : added.length + " new items were added");
    else if (newOrders.length) toast(newOrders.length === 1 ? `New order ${newOrders[0].OrderID} from ${newOrders[0].CustomerName}` : `${newOrders.length} new orders arrived`);
    else if (manual) toast("Up to date");
  } catch (e) {
    const pw = /password|attempts/i.test(e.message);
    setConn("err", pw ? "Password no longer valid" : "Offline — will retry");
    if (manual || pw) toast(e.message, "err");
  } finally { S.refreshing = false; rb.disabled = false; rb.innerHTML = ico("refresh") + " Refresh" }
}
// Starts/stops the 30-second clock according to the Auto-refresh switch.
function startTimer() { clearInterval(S.timer); S.timer = null; if ($("#autoRef").checked) S.timer = setInterval(() => { if (!document.hidden) syncNow() }, REFRESH_MS) }
if (lsGet("tie_autoref") === "0") $("#autoRef").checked = false;
$("#autoRef").addEventListener("change", e => { lsSet("tie_autoref", e.target.checked ? "1" : "0"); startTimer(); toast(e.target.checked ? "Auto-refresh on (every 30s)" : "Auto-refresh off") });
$("#refreshBtn").innerHTML = ico("refresh") + " Refresh";
$("#refreshBtn").addEventListener("click", () => syncNow(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.pw && $("#autoRef").checked && (!S.lastSync || Date.now() - S.lastSync > 10000)) syncNow() });

/* ---------------------------------------------------------------------
   9) PAGE EVENTS
   --------------------------------------------------------------------- */
// PAGE EVENTS: one click listener for the whole page (called "event delegation").
// It checks WHAT was clicked: a menu tab, a category chip, an action button, or an item card.
document.addEventListener("click", e => {
  const t = e.target;
  const tab = t.closest("[data-tab]"); if (tab) { if (tab.dataset.tab !== S.tab && (!S.d || closeDrawer())) showTab(tab.dataset.tab); return }
  const ca = t.closest("[data-cact]"); if (ca) { chipAction(ca.dataset.cact, ca.dataset.c); return }
  const chip = t.closest("[data-icat]"); if (chip) { S.cat = chip.dataset.icat; render(); return }
  const act = t.closest("[data-act]"); if (act && itemAction(act.dataset.act, act)) return;
  const card = t.closest("[data-item]"); if (card && closeDrawer()) openEditor(card.dataset.item);
});
document.addEventListener("input", e => { if (e.target.id === "iq") { S.q = e.target.value; const p = e.target.selectionStart; render(); const q = $("#iq"); q.focus(); q.setSelectionRange(p, p) } });
$("#scrim").addEventListener("click", () => closeDrawer());
document.addEventListener("keydown", e => { if (e.key === "Escape" && (S.d || S.openId)) closeDrawer() });
window.addEventListener("beforeunload", e => { if (S.d && S.dirty) { e.preventDefault(); e.returnValue = "" } });

/* ---------------------------------------------------------------------
   10) LOGIN
   --------------------------------------------------------------------- */
// LOGIN
// loadAll() = first read after login: items + saved categories.
async function loadAll() {
  const a = await api({ action: "getAdminAll", password: S.pw });
  applyData(a); S.known = new Set(S.items.map(i => i.ID)); S.oKnown = new Set(S.orders.map(o => o.OrderID));
}
// Hide the login screen, show the app, start the auto-refresh clock.
function enter() {
  $("#login").classList.add("hidden"); $("#app").classList.remove("hidden");
  $("#logoutBtn").innerHTML = ico("out"); markSynced(); setConn("ok"); showTab("items"); startTimer();
}
// Sign-in: send the password to Code.gs ("adminLogin"). Code.gs checks it against
// ADMIN_PASS in Script Properties — the password is never stored in this code.
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); const err = $("#loginErr"), btn = $("#loginBtn"); err.textContent = "";
  if (!url) { err.textContent = "Web App link is missing. Open config.js and paste it there."; return }
  S.pw = $("#pw").value; btn.disabled = true; btn.innerHTML = ico("spin", "spin") + " Signing in…";
  try { await api({ action: "adminLogin", password: S.pw }); await loadAll(); ssSet("tie_admin_pw", S.pw); enter() }
  catch (ex) { err.textContent = ex.message }
  finally { btn.disabled = false; btn.textContent = "Sign in" }
});
$("#logoutBtn").addEventListener("click", () => { if (S.d && S.dirty && !confirm("Leave without saving?")) return; S.dirty = false; ssSet("tie_admin_pw", null); location.reload() });
// Keeps you signed in while this browser TAB stays open (sessionStorage is cleared
// when the tab closes).
(async function resume() {            // stays signed in for this browser tab only
  const pw = ssGet("tie_admin_pw"); if (!pw || !url) return;
  S.pw = pw; try { await loadAll(); enter() } catch (e) { ssSet("tie_admin_pw", null) }
})();

/* =====================================================================
   11) COURIERS TAB  —  Courier Management + District Management
   Sheet tabs:  Couriers  (Name · TrackingURL · Status, plus any other columns you already have)
                Areas     (AreaName · CourierName · Price1Kg · BaseKg · ExtraPerKg)  = one row per courier + district
   Delivery cost of a parcel = Price1Kg  +  (kg above BaseKg, rounded UP)  x  ExtraPerKg
   Everything on this page comes from the Google Sheet. Other columns of a row are kept when it is saved.
   ===================================================================== */
const DISTRICTS = ["Ampara", "Anuradhapura", "Badulla", "Batticaloa", "Colombo", "Galle", "Gampaha", "Hambantota", "Jaffna", "Kalutara", "Kandy", "Kegalle", "Kilinochchi",
  "Kurunegala", "Mannar", "Matale", "Matara", "Monaragala", "Mullaitivu", "Nuwara Eliya", "Polonnaruwa", "Puttalam", "Ratnapura", "Trincomalee", "Vavuniya"];
const courierOn = c => String(c.Status == null || c.Status === "" ? "Active" : c.Status).toLowerCase() !== "inactive";
const rateCost = (price, base, extra, kg) => num(price) + Math.max(0, Math.ceil(kg - num(base))) * num(extra);

/* ---------- normalisers (Sheet rows -> clean objects; unknown columns are kept) ---------- */
function normCouriers(rows) {
  return (rows || []).filter(r => r && r.Name).map(r => Object.assign({}, r, { Name: String(r.Name).trim(), TrackingURL: String(r.TrackingURL || "").trim(), Status: courierOn(r) ? "Active" : "Inactive" }));
}
function normRates(rows) {
  return (rows || []).filter(r => r && r.AreaName && r.CourierName).map(r => Object.assign({}, r, {
    AreaName: String(r.AreaName).trim(), CourierName: String(r.CourierName).trim(), Price1Kg: num(r.Price1Kg), BaseKg: num(r.BaseKg) > 0 ? num(r.BaseKg) : 1, ExtraPerKg: num(r.ExtraPerKg) }));
}

/* ---------- saving ---------- */
// The Sheet tab is replaced with our list. S.cBusy stops the 30-second auto-refresh from
// overwriting the list while a save is still travelling.
const tableRows = t => (t === "couriers" ? S.couriers : S.rates).map(x => Object.assign({}, x));
// saveTbl(): saves one or more tables (couriers / areas) to the Google Sheet and shows "Saved" or an error.
// The page updates FIRST (instant), then the save runs in the background. Saves run one after another
// (never in parallel) and always send the newest list. If a save fails, an error shows and the page reloads the real data.
let saveChain = Promise.resolve();
function queueSave(job) {
  S.cBusy++;
  const p = saveChain.then(job);
  saveChain = p.catch(() => {});
  return p.then(() => { markSynced(); return true }, e => { toast(e.message, "err"); setTimeout(() => syncNow(), 600); return false }).finally(() => { S.cBusy-- });
}
function saveTbl(...tables) { return queueSave(async () => { for (const t of tables) await api({ action: "saveTable", password: S.pw, table: t, rows: tableRows(t) }) }) }

/* ---------- small form dialog (inputs + drop-downs) ---------- */
function formDialog(title, fields, ok = "Save") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<form class="box"><h4>${esc(title)}</h4><div class="dform">${fields.map((f, i) => `<div class="field"><label>${esc(f.label)}</label>${f.type === "select"
      ? `<select class="inp" name="f${i}">${f.options.map(o => `<option ${o === f.value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : `<input class="inp" name="f${i}" type="${f.type || "text"}" ${f.min != null ? `min="${f.min}"` : ""} ${f.step ? `step="${f.step}"` : ""} value="${esc(f.value)}">`}</div>`).join("")}</div>
      <div class="acts"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">${esc(ok)}</button></div></form>`;
    d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-cancel]")) { d.remove(); res(null) } });
    d.querySelector("form").addEventListener("submit", e => { e.preventDefault(); const f = e.target; const v = fields.map((_, i) => f.elements["f" + i].value.trim()); d.remove(); res(v) });
    document.body.appendChild(d); d.querySelector("input,select").focus();
  });
}

/* ---------- page ---------- */
function vCouriers() {
  const on = S.cTab, tab = (id, ic, l) => `<button class="subtab ${on === id ? "on" : ""}" data-cx="ctab" data-val="${id}">${ico(ic)}${l}</button>`;
  return `<div class="subtabs">${tab("couriers", "truck", "Courier Management")}${tab("districts", "pin", "District Management")}</div>` + (on === "couriers" ? paneCouriers() : paneDistricts());
}

// COURIER MANAGEMENT: add form + list (with Show All / Active / Inactive filter)
function paneCouriers() {
  const f = S.cFilter, list = S.couriers.map((c, i) => ({ c, i })).filter(x => f === "All" || (f === "Active") === courierOn(x.c));
  const rows = list.map(({ c, i }, n) => `<tr class="${courierOn(c) ? "" : "off"}">
      <td class="mono">${n + 1}</td>
      <td><div class="cname"><span class="av">${esc(c.Name.charAt(0).toUpperCase())}</span><b>${esc(c.Name)}</b></div></td>
      <td>${c.TrackingURL ? `<a class="lnk" href="${esc(c.TrackingURL)}" target="_blank" rel="noopener">${esc(c.TrackingURL)}</a>` : `<span class="muted">—</span>`}</td>
      <td><span class="status ${courierOn(c) ? "s-active" : "s-disabled"}"><i></i>${courierOn(c) ? "Active" : "Inactive"}</span></td>
      <td class="acts-td"><button class="ab edit" data-cx="editcourier" data-i="${i}" title="Edit" aria-label="Edit ${esc(c.Name)}">${ico("edit")}</button>
        <button class="ab del" data-cx="delcourier" data-i="${i}" title="Delete" aria-label="Delete ${esc(c.Name)}">${ico("trash")}</button>
        <button class="ab eye" data-cx="togglecourier" data-i="${i}" title="${courierOn(c) ? "Set inactive" : "Set active"}" aria-label="Toggle ${esc(c.Name)} active">${ico(courierOn(c) ? "eye" : "eyeoff")}</button></td></tr>`).join("");
  return `<section class="glass panel">
      <h3>${ico("plus")}Add New Courier</h3>
      <form class="addbox courier-form" data-cxform="addcourier" autocomplete="off">
        <div class="field"><label>Courier Name *</label><div class="inwrap">${ico("truck")}<input name="name" maxlength="40" placeholder="e.g. Lanka Post" required></div></div>
        <div class="field"><label>Tracking URL (Optional)</label><div class="inwrap">${ico("link")}<input name="track" type="url" placeholder="e.g. https://www.lankapost.lk"></div></div>
        <div class="field"><label>Status</label><label class="switch"><input type="checkbox" name="active" data-cxsw checked><i></i><span>Active</span></label></div>
        <button class="btn primary" type="submit">${ico("save")}Save Courier</button>
      </form>
    </section>
    <section class="glass panel">
      <div class="phead"><h3>${ico("list")}Courier List</h3>
        <select class="inp slim" data-cxf="cFilter" aria-label="Filter couriers">${["All", "Active", "Inactive"].map(o => `<option value="${o}" ${f === o ? "selected" : ""}>${o === "All" ? "Show All" : o}</option>`).join("")}</select></div>
      <div class="tbl-wrap"><table class="ctable">
        <thead><tr><th>#</th><th>Courier Name</th><th>Tracking URL</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="5" class="muted" style="text-align:center;padding:30px">${S.couriers.length ? "No couriers match this filter." : "No couriers yet — add your first courier above."}</td></tr>`}</tbody>
      </table></div>
    </section>`;
}

// DISTRICT MANAGEMENT: connect a courier to a district with its prices + the list of all connections
function paneDistricts() {
  const active = S.couriers.filter(courierOn), extra = [...new Set(S.rates.map(r => r.AreaName))].filter(a => !DISTRICTS.includes(a)).sort();
  const f = S.rFilter, list = S.rates.map((r, i) => ({ r, i })).filter(x => f === "All" || x.r.CourierName === f)
    .sort((a, b) => a.r.CourierName.localeCompare(b.r.CourierName) || a.r.AreaName.localeCompare(b.r.AreaName));
  const rows = list.map(({ r, i }) => `<tr><td><b>${esc(r.CourierName)}</b></td><td>${esc(r.AreaName)}</td><td>${r.BaseKg} kg</td><td>${money(r.Price1Kg)}</td><td>${money(r.ExtraPerKg)}</td>
      <td class="acts-td"><button class="ab edit" data-cx="editrate" data-i="${i}" title="Edit" aria-label="Edit rate">${ico("edit")}</button>
        <button class="ab del" data-cx="delrate" data-i="${i}" title="Delete" aria-label="Delete rate">${ico("trash")}</button></td></tr>`).join("");
  return `<div class="dgrid">
    <section class="glass panel">
      <h3>${ico("pin")}Connect Courier to District</h3>
      <form class="addbox" data-cxform="connect" autocomplete="off">
        <div class="fgrid g-2">
          <div class="field"><label>Courier Service *</label><div class="inwrap">${ico("truck")}<select name="courier" required>${active.length ? active.map(c => `<option>${esc(c.Name)}</option>`).join("") : '<option value="">— add an active courier first —</option>'}</select></div></div>
          <div class="field"><label>District *</label><div class="inwrap">${ico("pin")}<select name="district" required>${DISTRICTS.concat(extra).map(d => `<option>${esc(d)}</option>`).join("")}</select></div></div>
        </div>
        <div class="fgrid g-3">
          <div class="field"><label>Base Weight (KG)</label><div class="inwrap">${ico("weight")}<input name="base" type="number" min="0.1" step="any" value="1"></div></div>
          <div class="field"><label>1KG Price (Rs.) *</label><div class="inwrap">${ico("coin")}<input name="price" type="number" min="0" step="any" placeholder="e.g. 300" required></div></div>
          <div class="field"><label>Extra Price per KG (Rs.)</label><div class="inwrap">${ico("coin")}<input name="extra" type="number" min="0" step="any" placeholder="e.g. 100 (0 = same price for every weight)"></div></div>
        </div>
        <div class="exbox" id="exBox"></div>
        <button class="btn primary" type="submit">${ico("link")}Connect District</button>
      </form>
    </section>
    <section class="glass panel">
      <div class="phead"><h3>${ico("list")}District Rates</h3>
        <select class="inp slim" data-cxf="rFilter" aria-label="Filter by courier"><option value="All">All couriers</option>${S.couriers.map(c => `<option ${f === c.Name ? "selected" : ""}>${esc(c.Name)}</option>`).join("")}</select></div>
      <div class="tbl-wrap"><table class="ctable">
        <thead><tr><th>Courier</th><th>District</th><th>Base</th><th>1KG Price</th><th>Extra / KG</th><th>Actions</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">${S.rates.length ? "No rates for this courier." : "No districts connected yet."}</td></tr>`}</tbody>
      </table></div>
    </section></div>`;
}
// The yellow "Example Calculation" box: 1 / 2 / 3 KG with the numbers typed in the form
function updateExample() {
  const f = document.querySelector('[data-cxform="connect"]'), box = $("#exBox"); if (!f || !box) return;
  const e = f.elements, price = e.price.value, base = num(e.base.value) || 1, extra = num(e.extra.value);
  box.innerHTML = `<div class="exh">${ico("alert")}<b>Example Calculation</b></div>` + (price === "" ? `<div class="meta">Type the 1KG price to see the delivery cost for 1, 2 and 3 KG.</div>`
    : [1, 2, 3].map(kg => `<div class="exr"><span>${kg} KG</span><b>= Rs. ${Math.round(rateCost(price, base, extra, kg)).toLocaleString("en-US")}</b></div>`).join("")
      + `<div class="meta" style="margin-top:6px">Price = 1KG price + (kg above ${base} KG, rounded up) × Extra price per KG${extra > 0 ? "" : `<br><b>⚠ Extra price per KG is empty / 0, so every weight shows the same price. Type e.g. 100 in “Extra Price per KG”.</b>`}</div>`);
}

/* ---------- actions ---------- */
async function addCourier(f) {
  const e = f.elements, name = e.name.value.trim().replace(/\s+/g, " ");
  if (!name) return toast("Courier name is required", "err");
  if (S.couriers.some(c => c.Name.toLowerCase() === name.toLowerCase())) return toast("That courier already exists", "err");
  S.couriers.push({ Name: name, TrackingURL: e.track.value.trim(), Status: e.active.checked ? "Active" : "Inactive" });
  render(); toast("Courier added"); saveTbl("couriers");
}
async function editCourier(i) {
  const c = S.couriers[i], v = await formDialog("Edit courier", [{ label: "Courier name", value: c.Name }, { label: "Tracking URL (optional)", type: "url", value: c.TrackingURL }, { label: "Status", type: "select", options: ["Active", "Inactive"], value: courierOn(c) ? "Active" : "Inactive" }]);
  if (!v) return;
  const name = v[0].replace(/\s+/g, " ");
  if (!name) return toast("Courier name is required", "err");
  if (S.couriers.some((x, k) => k !== i && x.Name.toLowerCase() === name.toLowerCase())) return toast("That courier already exists", "err");
  const old = c.Name; c.Name = name; c.TrackingURL = v[1]; c.Status = v[2];
  S.rates.forEach(r => { if (r.CourierName === old) r.CourierName = name });                  // the district rates follow the new name
  render(); saveTbl(...(old === name ? ["couriers"] : ["couriers", "areas"]));
}
function toggleCourier(i) { const c = S.couriers[i]; c.Status = courierOn(c) ? "Inactive" : "Active"; render(); saveTbl("couriers") }
async function deleteCourier(i) {
  const c = S.couriers[i], n = S.rates.filter(r => r.CourierName === c.Name).length;
  if (!(await confirmBox("Delete " + c.Name + "?", n ? "Its " + n + " district rate(s) will be deleted too. Old orders keep their courier name." : "Old orders keep their courier name."))) return;
  S.couriers.splice(i, 1); S.rates = S.rates.filter(r => r.CourierName !== c.Name); render(); saveTbl("couriers", "areas");
}
async function connectDistrict(f) {
  const e = f.elements, courier = e.courier.value, area = e.district.value, price = num(e.price.value), base = num(e.base.value) || 1, extra = Math.max(0, num(e.extra.value));
  if (!courier) return toast("Add an active courier first (Courier Management tab)", "err");
  if (e.price.value === "" || price < 0) return toast("Enter the 1KG price", "err");
  if (S.rates.some(r => r.CourierName === courier && r.AreaName.toLowerCase() === area.toLowerCase())) return toast(courier + " is already connected to " + area + " — edit it in the table", "err");
  S.rates.push({ AreaName: area, CourierName: courier, Price1Kg: price, BaseKg: base, ExtraPerKg: extra });
  S.rFilter = "All"; render(); toast(courier + " → " + area + " connected"); saveTbl("areas");
}
async function editRate(i) {
  const r = S.rates[i], v = await formDialog(r.CourierName + " → " + r.AreaName, [{ label: "Base weight (KG)", type: "number", min: 0.1, step: "any", value: r.BaseKg }, { label: "1KG price (Rs.)", type: "number", min: 0, step: "any", value: r.Price1Kg }, { label: "Extra price per KG (Rs.)", type: "number", min: 0, step: "any", value: r.ExtraPerKg }]);
  if (!v) return;
  r.BaseKg = num(v[0]) || 1; r.Price1Kg = Math.max(0, num(v[1])); r.ExtraPerKg = Math.max(0, num(v[2])); render(); saveTbl("areas");
}
async function deleteRate(i) {
  const r = S.rates[i]; if (!(await confirmBox("Delete this rate?", r.CourierName + " → " + r.AreaName + " will be removed."))) return;
  S.rates.splice(i, 1); render(); saveTbl("areas");
}

/* ---------- events (only react to data-cx…, so Items is untouched) ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-cx]"); if (!b || S.tab !== "couriers") return;
  const a = b.dataset.cx, i = Number(b.dataset.i);
  if (a === "ctab") { S.cTab = b.dataset.val; render(); if (S.cTab === "districts") updateExample() }
  else if (a === "editcourier") editCourier(i);
  else if (a === "togglecourier") toggleCourier(i);
  else if (a === "delcourier") deleteCourier(i);
  else if (a === "editrate") editRate(i);
  else if (a === "delrate") deleteRate(i);
});
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-cxform]"); if (!f || S.tab !== "couriers") return; e.preventDefault();
  if (f.dataset.cxform === "addcourier") addCourier(f); else if (f.dataset.cxform === "connect") connectDistrict(f);
});
["input", "change", "keyup"].forEach(ev => document.addEventListener(ev, e => { if (S.tab === "couriers" && e.target.closest && e.target.closest('[data-cxform="connect"]')) updateExample() }));
document.addEventListener("change", e => {
  const t = e.target; if (S.tab !== "couriers") return;
  if (t.dataset.cxf) { S[t.dataset.cxf] = t.value; render(); if (S.cTab === "districts") updateExample(); return }
  if (t.dataset.cxsw !== undefined) t.parentElement.querySelector("span").textContent = t.checked ? "Active" : "Inactive";
});

/* =====================================================================
   12) COUPONS TAB  —  sheet tab: Coupons
   TIME DURATION: Permanent = no end date (never expires).
                  Limited time = "Valid until" required (date, quick buttons or custom length).
   "Valid from" is optional in both modes (blank = starts immediately).
   ===================================================================== */
const p2 = n => String(n).padStart(2, "0");
// toLocalInput(): converts a date into the "YYYY-MM-DDTHH:MM" text a date/time input box needs.
const toLocalInput = v => { if (!v) return ""; const d = new Date(v); return isNaN(d) ? "" : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}` };

// normCoupons(): cleans the Coupons rows from the Sheet (upper-case code, valid type, numbers, dates, Active flag).
function normCoupons(rows) {
  return (rows || []).filter(r => r && r.Code).map(r => ({
    Code: String(r.Code).toUpperCase(), Type: ["percent", "fixed", "freeship"].includes(r.Type) ? r.Type : "percent",
    Value: num(r.Value), MinOrder: num(r.MinOrder), Payment: r.Payment || "ALL", Start: toLocalInput(r.Start), End: toLocalInput(r.End),
    Active: !(r.Active === false || String(r.Active).toLowerCase() === "false" || r.Active === 0 || r.Active === "0")
  }));
}
// saveCouponsTbl(): saves the whole coupons list to the Google Sheet and shows "Saved" or an error.
function saveCouponsTbl() {
  return queueSave(() => api({ action: "saveTable", password: S.pw, table: "coupons",
    rows: S.coupons.map(c => ({ Code: c.Code, Type: c.Type, Value: c.Value, MinOrder: c.MinOrder, Payment: c.Payment, Start: c.Start, End: c.End, Active: c.Active })) }));
}

/* ---------- status / labels ---------- */
const cpStatus = c => {
  if (!c.Active) return ["Disabled", "s-disabled"];
  const now = Date.now(), s = c.Start ? new Date(c.Start).getTime() : null, e = c.End ? new Date(c.End).getTime() : null;
  if (s && now < s) return ["Scheduled", "s-scheduled"];
  if (e && now > e) return ["Expired", "s-expired"];
  return ["Active", "s-active"];
};
// cpLabel(): short text for what a coupon gives, e.g. "10% off", "LKR 500 off" or "Free delivery".
const cpLabel = c => c.Type === "percent" ? c.Value + "% off" : c.Type === "fixed" ? money(c.Value) + " off" : "Free delivery";
// fmtLocal(): formats a date/time for display, e.g. "05 Dec 2026 · 10:30".
const fmtLocal = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) + " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) };
// cpWhen(): works out a coupon's time status (permanent, not started, active with time left, or expired) for the label and chip.
function cpWhen(c) {
  const s = c.Start ? new Date(c.Start).getTime() : null, e = c.End ? new Date(c.End).getTime() : null, now = Date.now();
  if (!e) return { text: s ? "From " + fmtLocal(c.Start) + " · no end date" : "Permanent · no time limit", chip: s && now < s ? "starts in " + countdown(s - now) : "Permanent", perm: true, at: s && now < s ? s : 0, mode: "start" };
  const text = `${s ? fmtLocal(c.Start) : "Now"} → ${fmtLocal(c.End)}`;
  if (s && now < s) return { text, chip: "starts in " + countdown(s - now), at: s, mode: "start" };
  if (now < e) return { text, chip: countdown(e - now) + " left", at: e, mode: "end" };
  return { text, chip: "Expired", expired: true };
}
// countdown(): "2d 03h 14m 05s" (days are left out when 0). Used for the live timer on coupon cards.
function countdown(ms) {
  let t = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60;
  return (d ? d + "d " : "") + (d || h ? p2(h) + "h " : "") + p2(m) + "m " + p2(sc) + "s";
}
// Live timer: every second the countdown text on each coupon card is updated. When a coupon starts or expires the cards are redrawn.
setInterval(() => {
  if (S.tab !== "coupons" || document.hidden) return;
  const tags = document.querySelectorAll("#cpGrid [data-at]"); if (!tags.length) return;
  let redraw = false;
  tags.forEach(el => {
    const left = Number(el.dataset.at) - Date.now();
    if (left <= 0) { redraw = true; return }
    el.textContent = (el.dataset.mode === "start" ? "starts in " : "") + countdown(left) + (el.dataset.mode === "end" ? " left" : "");
    el.classList.toggle("urgent", el.dataset.mode === "end" && left < 3600000);
  });
  if (redraw) renderCpGrid();
}, 1000);
// cpUsed(): the orders that used this coupon code (declined orders are not counted).
const cpUsed = c => S.orders.filter(o => String(o.CouponCode || "").toUpperCase() === c.Code && o.Status !== "Declined");

/* ---------- page ---------- */
function vCoupons() {
  return `<section class="glass panel">
    <h3>${ico("ticket")}<span id="cpTitle">Coupon / Voucher Codes</span><small>Percentage · Fixed · Min order · Free delivery · Time duration</small></h3>
    <form class="addbox" id="cpForm" data-cxform="coupon" autocomplete="off">
      <div class="fgrid g-3">
        <div class="field"><label>Coupon Code *</label><input class="inp mono" name="code" placeholder="COUPON CODE (E.G. SAVE10)" maxlength="20" required></div>
        <div class="field"><label>Discount Type</label>
          <select class="inp" name="type" id="cpType"><option value="percent">Percentage Discount (%)</option><option value="fixed">Fixed Amount (LKR)</option><option value="freeship">Free Delivery</option></select></div>
        <div class="field" id="cpValWrap"><label id="cpValLbl">Discount Value</label><input class="inp" name="value" type="number" min="0" step="any" placeholder="e.g. 10 or 200"></div>
        <div class="field"><label>Min Order Amount (LKR)</label><input class="inp" name="min" type="number" min="0" placeholder="e.g. 2000 (blank = none)"></div>
        <div class="field"><label>Payment Methods</label>
          <select class="inp" name="pay"><option value="ALL">Valid for ALL payment methods</option><option value="COD">Cash on Delivery only</option><option value="Bank Transfer">Bank Transfer only</option><option value="Koko">Koko only</option></select></div>
      </div>

      <div class="durbox">
        <div class="durhead">${ico("clock")}<b>Time duration</b></div>
        <div class="fgrid g-3">
          <div class="field"><label>Duration</label>
            <select class="inp" name="mode" id="cpMode"><option value="permanent">Permanent (never expires)</option><option value="limited">Limited time</option></select></div>
          <div class="field"><label>Valid from (blank = starts now)</label><input class="inp" name="start" type="datetime-local"></div>
          <div class="field" id="cpEndWrap"><label>Valid until *</label><input class="inp" name="end" type="datetime-local"></div>
        </div>
        <div id="cpQuick" class="quick">
          <span class="meta">Quick set (counted from “Valid from”, or from now):</span>
          <div class="chips flush">
            <button type="button" data-cx="cpq" data-days="1">1 day</button><button type="button" data-cx="cpq" data-days="7">7 days</button>
            <button type="button" data-cx="cpq" data-days="30">30 days</button><button type="button" data-cx="cpq" data-days="90">90 days</button>
          </div>
          <div class="custom"><input class="inp" id="cpN" type="number" min="1" step="1" placeholder="e.g. 12">
            <select class="inp" id="cpUnit"><option value="1">hours</option><option value="24" selected>days</option><option value="168">weeks</option></select>
            <button type="button" class="btn sm" data-cx="cpcustom">Set</button></div>
        </div>
        <div class="meta hint" id="cpDurHint"></div>
      </div>

      <div class="btn-row">
        <button class="btn primary" type="submit">${ico("plus")}<span id="cpSubmit">Create Coupon</span></button>
        <button class="btn hidden" type="button" id="cpCancelBtn" data-cx="cpcancel">Cancel</button>
      </div>
    </form>
  </section>
  <h3 class="sect">All coupons <span class="faint">(<span id="cpCount">0</span>)</span></h3>
  <div class="cpgrid" id="cpGrid"></div>
  <div class="glass empty hidden" id="cpEmpty">${ico("ticket")}<div><b>No coupons yet</b><div class="meta">Create your first voucher above.</div></div></div>`;
}

// called by admin.js right after vCoupons() is on the page
function initCoupons() { S.cpEdit = null; setCouponForm(null); renderCpGrid() }

// Redraws only the list of coupon cards (so a background refresh never wipes the form you are typing in).
function renderCpGrid() {
  const grid = $("#cpGrid"); if (!grid) return;
  $("#cpCount").textContent = S.coupons.length;
  grid.innerHTML = S.coupons.map((c, i) => {
    const [st, cls] = cpStatus(c), n = cpUsed(c).length, w = cpWhen(c);
    return `<article class="glass cpcard ${st !== "Active" ? "dim" : ""}">
      <div class="cptop"><span class="cpcode mono">${esc(c.Code)}</span><span class="status ${cls}"><i></i>${st}</span></div>
      <div class="cpoff">${esc(cpLabel(c))}</div>
      <div class="kv"><span>Min order</span><span>${c.MinOrder ? money(c.MinOrder) : "No minimum"}</span></div>
      <div class="kv"><span>Payment</span><span>${c.Payment === "ALL" ? "All methods" : esc(c.Payment) + " only"}</span></div>
      <div class="kv"><span>Used</span><span>${n} time${n === 1 ? "" : "s"}</span></div>
      <div class="cpwhen">${ico("clock")}<span>${esc(w.text)}</span>${w.chip ? `<span class="tag ${w.perm ? "perm" : ""} ${w.expired ? "gone" : ""} ${w.mode === "end" && w.at - Date.now() < 3600000 ? "urgent" : ""}" ${w.at ? `data-at="${w.at}" data-mode="${w.mode}"` : ""}>${esc(w.chip)}</span>` : ""}</div>
      <div class="cpacts">
        <label class="switch" title="Enable / disable"><input type="checkbox" data-cpon="${i}" ${c.Active ? "checked" : ""}><i></i><span>${c.Active ? "On" : "Off"}</span></label>
        <span class="grow"></span>
        <button class="btn sm" data-cx="editcp" data-i="${i}">${ico("edit")}Edit</button>
        <button class="btn sm danger" data-cx="delcp" data-i="${i}">${ico("trash")}Delete</button>
      </div></article>`;
  }).join("");
  $("#cpEmpty").classList.toggle("hidden", S.coupons.length > 0);
}

// put a coupon into the form (edit) or clear it (new)
function setCouponForm(c) {
  const f = $("#cpForm").elements;
  f.code.value = c ? c.Code : ""; f.code.readOnly = !!c; f.type.value = c ? c.Type : "percent";
  f.value.value = c && c.Value ? c.Value : ""; f.min.value = c && c.MinOrder ? c.MinOrder : "";
  f.pay.value = c ? c.Payment : "ALL"; f.start.value = c ? c.Start : ""; f.end.value = c ? c.End : "";
  f.mode.value = c && c.End ? "limited" : "permanent";
  $("#cpTitle").textContent = c ? "Edit coupon " + c.Code : "Coupon / Voucher Codes";
  $("#cpSubmit").textContent = c ? "Update Coupon" : "Create Coupon";
  $("#cpCancelBtn").classList.toggle("hidden", !c); cpTypeUI(); cpModeUI();
}
// cpTypeUI(): in the coupon form, shows/hides the value box and changes its label (%, LKR, or none for free delivery).
function cpTypeUI() {
  const t = $("#cpType").value;
  $("#cpValWrap").classList.toggle("hidden", t === "freeship");
  $("#cpValLbl").textContent = t === "percent" ? "Discount Value (%)" : "Discount Value (LKR)";
  $("#cpValWrap input").placeholder = t === "percent" ? "e.g. 10" : "e.g. 200";
}
// cpModeUI(): in the coupon form, shows the end-date box only for "limited time" coupons.
function cpModeUI() {
  const lim = $("#cpMode").value === "limited";
  $("#cpEndWrap").classList.toggle("hidden", !lim); $("#cpQuick").classList.toggle("hidden", !lim);
  $("#cpDurHint").textContent = lim ? "The coupon works only between “Valid from” and “Valid until”, then it expires by itself."
                                    : "Permanent: the coupon never expires. You can still switch it Off any time.";
  if (!lim) $("#cpForm").elements.end.value = "";
}
// end = (start or now) + hours
function cpSetEnd(hours) {
  const e = $("#cpForm").elements, base = e.start.value ? new Date(e.start.value) : new Date();
  e.end.value = toLocalInput(new Date(base.getTime() + hours * 3600000));
}

/* ---------- actions ---------- */
async function saveCoupon(f) {
  const e = f.elements, code = e.code.value.trim().toUpperCase(), type = e.type.value, value = num(e.value.value), min = Math.max(0, num(e.min.value));
  const limited = e.mode.value === "limited", start = e.start.value, end = limited ? e.end.value : "", ed = S.cpEdit;
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return toast("Code: 3–20 letters / numbers (no spaces)", "err");
  if (!ed && S.coupons.some(c => c.Code === code)) return toast("Coupon " + code + " already exists", "err");
  if (type === "percent" && (value <= 0 || value > 100)) return toast("Percentage must be between 1 and 100", "err");
  if (type === "fixed" && value <= 0) return toast("Enter a discount amount in LKR", "err");
  if (limited && !end) { e.end.focus(); return toast("Choose “Valid until” (or pick a quick duration), or switch to Permanent", "err") }
  if (start && end && new Date(end) <= new Date(start)) return toast("“Valid until” must be after “Valid from”", "err");
  const rec = { Code: code, Type: type, Value: type === "freeship" ? 0 : value, MinOrder: min, Payment: e.pay.value, Start: start, End: end, Active: true };
  if (ed) { const i = S.coupons.findIndex(c => c.Code === ed); rec.Active = S.coupons[i].Active; S.coupons[i] = rec } else S.coupons.unshift(rec);
  S.cpEdit = null; setCouponForm(null); renderCpGrid(); toast(ed ? "Coupon updated" : "Coupon " + code + " created"); saveCouponsTbl();
}
// deleteCoupon(): asks for confirmation, removes the coupon, saves and redraws the list.
async function deleteCoupon(i) {
  const c = S.coupons[i]; if (!(await confirmBox("Delete coupon " + c.Code + "?", "Customers will no longer be able to use this code. Old orders keep their own record."))) return;
  S.coupons.splice(i, 1); if (S.cpEdit === c.Code) { S.cpEdit = null; setCouponForm(null) }
  renderCpGrid(); saveCouponsTbl();
}

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-cx]"); if (!b || S.tab !== "coupons") return;
  const a = b.dataset.cx, i = Number(b.dataset.i);
  if (a === "cpq") cpSetEnd(Number(b.dataset.days) * 24);
  else if (a === "cpcustom") { const n = num($("#cpN").value); if (n <= 0) return toast("Type a number first", "err"); cpSetEnd(n * Number($("#cpUnit").value)) }
  else if (a === "cpcancel") { S.cpEdit = null; setCouponForm(null) }
  else if (a === "editcp") { S.cpEdit = S.coupons[i].Code; setCouponForm(S.coupons[i]); $("#cpForm").scrollIntoView({ behavior: "smooth", block: "center" }) }
  else if (a === "delcp") deleteCoupon(i);
});
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-cxform]"); if (!f || S.tab !== "coupons") return; e.preventDefault();
  saveCoupon(f);
});
document.addEventListener("change", e => {
  const t = e.target;
  if (S.tab !== "coupons") return;
  if (t.id === "cpType") return cpTypeUI();
  if (t.id === "cpMode") return cpModeUI();
  if (t.dataset.cpon !== undefined) { const c = S.coupons[+t.dataset.cpon]; if (!c) return; c.Active = t.checked; renderCpGrid(); saveCouponsTbl() }
});

/* =====================================================================
   13) ORDERS + INCOME TABS  —  sheet tab: Orders  (rows are created by the shop)
   Money rules (same as the shop's app.js):
      Declined        -> nothing counted
      Delivery Failed -> no income, loss = delivery fee + additional cost
      Others          -> revenue (total - koko fee) - items cost - additional cost
   Writes touch ONE order row (updateOrder / deleteOrder in Code.gs).
   ===================================================================== */
const STATUSES = ["Placed", "Order Accept", "Ready", "Hand over to courier", "Delivered", "Delivery Failed", "Declined"];
const FLOW = ["Placed", "Order Accept", "Ready", "Hand over to courier", "Delivered"];          // normal journey
const SCOL = { "Declined": "var(--s-declined)", "Placed": "var(--s-placed)", "Order Accept": "var(--s-accept)", "Ready": "var(--s-ready)", "Hand over to courier": "var(--s-hand)", "Delivered": "var(--s-delivered)", "Delivery Failed": "var(--s-failed)" };
Object.assign(S, { oq: "", oStatus: "All", oPay: "All", oCourier: "All", oSort: "new", selected: new Set(), openId: null, newIds: new Set(), oKnown: new Set() });

// costs(): works out the money for one order: item cost, courier fee, discount, extra costs and profit, from its saved items.
function costs(o) {
  let items = []; try { items = JSON.parse(o.ItemsJSON || "[]") } catch (e) {}
  if (!Array.isArray(items)) items = [];
  const itemsCostRaw = items.reduce((s, i) => s + num(i.cost) * (num(i.qty) || 1), 0);
  const extraRaw = num(o.AdditionalCost), fee = num(o.CourierFee), total = num(o.Total), koko = num(o.KokoFee);
  if (o.Status === "Declined") return { items, mode: "declined", paid: 0, koko: 0, revenue: 0, itemsCost: 0, delivery: 0, extra: 0, profit: 0, extraRaw };
  if (o.Status === "Delivery Failed") return { items, mode: "failed", paid: 0, koko: 0, revenue: 0, itemsCost: 0, delivery: fee, extra: extraRaw, profit: -(fee + extraRaw), extraRaw };
  const revenue = total - koko;
  return { items, mode: "normal", paid: total, koko, revenue, itemsCost: itemsCostRaw, delivery: 0, extra: extraRaw, profit: revenue - itemsCostRaw - extraRaw, extraRaw };
}
// toWa(): turns a Sri Lankan phone number into the international form WhatsApp links need (94XXXXXXXXX).
const toWa = n => { let d = String(n || "").replace(/\D/g, ""); if (!d) return ""; if (d.startsWith("00")) d = d.slice(2); if (d.startsWith("0")) d = "94" + d.slice(1); else if (d.length === 9) d = "94" + d; return d.length >= 9 ? d : "" };
// parseDate(): safely turns a Sheet date text into a Date (or null if invalid).
const parseDate = s => { const d = new Date(String(s || "").replace(" ", "T")); return isNaN(d) ? null : d };
// dayKey(): the "YYYY-MM-DD" part of a date text, used to group orders by day.
const dayKey = s => String(s || "").slice(0, 10);
// fmtDate(): formats an order date for display, e.g. "05 Dec · 10:30".
const fmtDate = s => { const d = parseDate(s); return d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : esc(s) };
// ago(): how long ago a date was, e.g. "5m ago", "2h ago", "3d ago".
const ago = s => { const d = parseDate(s); if (!d) return ""; const m = Math.round((Date.now() - d) / 60000); if (m < 1) return "just now"; if (m < 60) return m + "m ago"; if (m < 1440) return Math.round(m / 60) + "h ago"; return Math.round(m / 1440) + "d ago" };

/* ---------- writes ---------- */
async function saveOrderFields(orderId, fields, okMsg = "Order updated") {
  const o = S.orders.find(x => x.OrderID === orderId); if (!o) return false;
  S.cBusy++;
  try {
    await api({ action: "updateOrder", password: S.pw, orderId, fields });
    Object.assign(o, fields); markSynced();
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) { toast(e.message, "err"); return false }
  finally { S.cBusy--; render(); if (S.openId === orderId) openOrder(orderId, true) }
}
// setOrderStatus(): changes one order's status (does nothing if it is already that status).
const setOrderStatus = (id, st) => { const o = S.orders.find(x => x.OrderID === id); if (!o || o.Status === st) return Promise.resolve(); return saveOrderFields(id, { Status: st }, `${id} → ${st}`) };
// removeOrder(): asks for confirmation, then permanently deletes the order row from the Google Sheet.
async function removeOrder(id) {
  if (!(await confirmBox("Delete order " + id + "?", "This permanently removes the row from your Google Sheet. This cannot be undone."))) return;
  S.cBusy++;
  try { await api({ action: "deleteOrder", password: S.pw, orderId: id }); S.orders = S.orders.filter(o => o.OrderID !== id); S.selected.delete(id); markSynced(); toast("Order " + id + " deleted"); closeDrawer(true); render() }
  catch (e) { toast(e.message, "err") }
  finally { S.cBusy-- }
}
// bulkStatus(): sets the same status on all ticked orders and reports how many were changed.
async function bulkStatus(st) {
  const ids = [...S.selected]; if (!ids.length) return;
  let ok = 0; S.cBusy++;
  try {
    for (const id of ids) {
      const o = S.orders.find(x => x.OrderID === id); if (!o) continue;
      try { await api({ action: "updateOrder", password: S.pw, orderId: id, fields: { Status: st } }); o.Status = st; ok++ }
      catch (e) { toast(id + ": " + e.message, "err"); break }
    }
  } finally { S.cBusy-- }
  S.selected.clear(); markSynced(); toast(`${ok} order(s) → ${st}`); render();
}

/* ---------- filtering ---------- */
function oFiltered() {
  const q = S.oq.trim().toLowerCase();
  const list = S.orders.filter(o => {
    if (S.oStatus !== "All" && o.Status !== S.oStatus) return false;
    if (S.oPay !== "All" && (o.PaymentMethod || "COD") !== S.oPay) return false;
    if (S.oCourier !== "All" && o.CourierName !== S.oCourier) return false;
    if (q && ![o.OrderID, o.CustomerName, o.Phone, o.WhatsApp, o.Address, o.District, o.TrackingNumber, o.CouponCode].join(" ").toLowerCase().includes(q)) return false;
    return true;
  });
  const t = o => (parseDate(o.Date) || 0).valueOf();
  list.sort((a, b) => S.oSort === "old" ? t(a) - t(b) : S.oSort === "high" ? num(b.Total) - num(a.Total) : t(b) - t(a));
  return list;
}

/* ---------- pages ---------- */
function kpiBlock(list) {
  let rev = 0, ic = 0, other = 0, koko = 0, profit = 0, dec = 0, fail = 0;
  list.forEach(o => { const c = costs(o); rev += c.revenue; ic += c.itemsCost; other += c.delivery + c.extra; koko += c.koko; profit += c.profit; if (c.mode === "declined") dec++; if (c.mode === "failed") fail++ });
  const waiting = list.filter(o => o.Status === "Placed").length;
  const k = (cls, icn, lbl, val, sub) => `<div class="glass kpi ${cls}"><div class="lbl">${ico(icn)}${lbl}</div><div class="val"><small>LKR</small>${Math.round(val).toLocaleString("en-US")}</div><div class="sub">${sub}</div></div>`;
  return `<div class="kpis">
    <div class="glass kpi"><div class="lbl">${ico("box")}Total orders</div><div class="val">${list.length}</div><div class="sub">${waiting} waiting · ${dec} declined · ${fail} failed</div></div>
    ${k("", "wallet", "Revenue received", rev, "after Koko fees")}
    ${k("", "tag", "Items cost", ic, "what you paid suppliers")}
    ${k("", "truck", "Other costs", other, "failed delivery + additional")}
    ${k(profit < 0 ? "loss" : "hero", "trend", "Net profit", profit, koko ? "Koko fees: LKR " + Math.round(koko).toLocaleString("en-US") : "all orders")}
  </div>`;
}
// oPipeline(): the row of status chips (All, Placed, Ready, Delivered...) with an order count on each.
function oPipeline() {
  const counts = {}; S.orders.forEach(o => counts[o.Status] = (counts[o.Status] || 0) + 1);
  return `<div class="pipe">
    <button class="chip ${S.oStatus === "All" ? "on" : ""}" data-ostatus="All" style="--c:var(--accent)"><i></i>All <b>${S.orders.length}</b></button>
    ${STATUSES.map(s => `<button class="chip ${S.oStatus === s ? "on" : ""}" data-ostatus="${esc(s)}" style="--c:${SCOL[s]}"><i></i>${esc(s)} <b>${counts[s] || 0}</b></button>`).join("")}
  </div>`;
}
// oToolbar(): the Orders search box plus courier, payment and date filters.
function oToolbar() {
  const couriers = [...new Set(S.orders.map(o => o.CourierName).filter(Boolean))];
  const pays = [...new Set(S.orders.map(o => o.PaymentMethod || "COD"))];
  return `<div class="toolbar">
    <div class="search">${ico("search")}<input class="inp" id="oq" placeholder="Search order ID, name, phone, address, tracking…" value="${esc(S.oq)}"></div>
    <select class="inp" data-of="oPay"><option value="All">All payments</option>${pays.map(p => `<option ${S.oPay === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>
    <select class="inp" data-of="oCourier"><option value="All">All couriers</option>${couriers.map(c => `<option ${S.oCourier === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <select class="inp" data-of="oSort"><option value="new" ${S.oSort === "new" ? "selected" : ""}>Newest first</option><option value="old" ${S.oSort === "old" ? "selected" : ""}>Oldest first</option><option value="high" ${S.oSort === "high" ? "selected" : ""}>Highest total</option></select>
  </div>`;
}
// vOrders(): draws the whole Orders page (bulk bar, filters, list of order rows).
function vOrders() {
  const list = oFiltered();
  const bulk = S.selected.size ? `<div class="bulk"><strong>${S.selected.size} selected</strong>
      <select class="inp" id="bulkSel" style="width:auto">${STATUSES.map(s => `<option>${esc(s)}</option>`).join("")}</select>
      <button class="btn primary sm" data-oact="bulk">Apply status</button><button class="btn sm" data-oact="clearsel">Clear</button></div>` : "";
  const rows = list.map(o => {
    const c = costs(o), col = SCOL[o.Status] || "var(--muted)", pay = o.PaymentMethod || "COD";
    const nItems = c.items.reduce((s, i) => s + num(i.qty), 0);
    return `<div class="glass row ${S.newIds.has(o.OrderID) ? "new" : ""}" style="--c:${col}" data-open="${esc(o.OrderID)}">
      <input type="checkbox" class="cb" data-sel="${esc(o.OrderID)}" ${S.selected.has(o.OrderID) ? "checked" : ""}>
      <div class="c2"><div class="oid mono">${esc(o.OrderID)} ${S.newIds.has(o.OrderID) ? '<span class="tag new">New</span>' : ""}</div>
        <div class="cust">${esc(o.CustomerName)}</div><div class="meta">${fmtDate(o.Date)} · ${ago(o.Date)}</div></div>
      <div class="c3"><div class="meta">${ico("pin")} ${esc(o.District || o.Address)}</div>
        <div class="meta" style="margin-top:3px">${nItems} item${nItems === 1 ? "" : "s"} · ${esc(o.CourierName || "—")} · <span class="tag ${pay === "Koko" ? "koko" : ""}">${esc(pay)}</span></div></div>
      <div class="c4 amt"><b>${money(o.Total)}</b><span class="meta ${c.profit < 0 ? "neg" : "pos"}">${c.mode === "declined" ? "—" : (c.profit < 0 ? "" : "+") + money(c.profit) + " profit"}</span></div>
      <div class="c5"><span class="status" style="--c:${col}"><i></i>${esc(o.Status)}</span></div>
    </div>`;
  }).join("");
  return kpiBlock(S.orders) + oPipeline() + oToolbar() + bulk +
    `<div class="orders">${rows || `<div class="glass empty">${ico("box")}<div><b>${S.orders.length ? "No orders match" : "No orders yet"}</b></div><div>${S.orders.length ? "Try clearing the search or filters." : "New orders from your shop will appear here."}</div></div>`}</div>
     <p class="meta" style="margin-top:12px">${list.length} of ${S.orders.length} orders shown</p>`;
}

// vIncome(): draws the Income page: totals, profit, 14-day chart and breakdowns from the orders.
function vIncome() {
  const orders = S.orders;
  const local = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const keys = []; for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); keys.push(local(d)) }
  const byDay = Object.fromEntries(keys.map(k => [k, 0]));
  orders.forEach(o => { const k = dayKey(o.Date); if (k in byDay) byDay[k] += costs(o).profit });
  const vals = keys.map(k => byDay[k]), max = Math.max(1, ...vals.map(Math.abs));
  const bars = keys.map((k, i) => { const v = vals[i], h = Math.max(2, Math.abs(v) / max * 100);
    return `<div class="bar"><div class="b ${v < 0 ? "neg" : ""}" style="height:${h}%"><div class="tip">${money(v)}</div></div><span>${k.slice(8)}</span></div>` }).join("");

  const cnt = {}; orders.forEach(o => cnt[o.Status] = (cnt[o.Status] || 0) + 1);
  const stack = STATUSES.map(s => cnt[s] ? `<span style="width:${cnt[s] / orders.length * 100}%;background:${SCOL[s]}" title="${esc(s)}"></span>` : "").join("");
  const legend = STATUSES.filter(s => cnt[s]).map(s => `<div><i style="background:${SCOL[s]}"></i>${esc(s)}<b>${cnt[s]}</b></div>`).join("");

  const pm = {}; orders.forEach(o => { const p = o.PaymentMethod || "COD"; pm[p] = (pm[p] || 0) + costs(o).revenue });
  const pmMax = Math.max(1, ...Object.values(pm));
  const pmHtml = Object.entries(pm).map(([p, v]) => `<div class="rate"><div class="rt"><span>${esc(p)}</span><b>${money(v)}</b></div><div class="meter"><span style="width:${Math.max(0, v) / pmMax * 100}%"></span></div></div>`).join("");

  let tPaid = 0, tKoko = 0, tRev = 0, tIc = 0, tOther = 0, tProfit = 0;
  const rows = orders.slice().sort((a, b) => (parseDate(b.Date) || 0) - (parseDate(a.Date) || 0)).map(o => {
    const c = costs(o); tPaid += c.paid; tKoko += c.koko; tRev += c.revenue; tIc += c.itemsCost; tOther += c.delivery + c.extra; tProfit += c.profit;
    return `<tr><td class="mono"><b>${esc(o.OrderID)}</b></td><td>${esc(o.CustomerName)} ${o.PaymentMethod === "Koko" ? '<span class="tag koko">Koko</span>' : ""}</td>
      <td><span class="status" style="--c:${SCOL[o.Status] || "var(--muted)"}"><i></i>${esc(o.Status)}</span></td>
      <td>${money(c.paid)}</td><td>${c.koko ? "− " + money(c.koko) : "—"}</td><td>${money(c.revenue)}</td><td>${c.itemsCost ? "− " + money(c.itemsCost) : "—"}</td><td>${c.delivery ? "− " + money(c.delivery) : "—"}</td>
      <td>${c.mode === "declined" ? "—" : `<input class="inp" type="number" min="0" value="${c.extraRaw}" data-extra="${esc(o.OrderID)}">`}</td>
      <td class="${c.profit < 0 ? "neg" : "pos"}"><b>${money(c.profit)}</b></td></tr>`;
  }).join("");

  return kpiBlock(orders) + `
  <div class="grid2">
    <div class="glass panel"><h3>${ico("trend")}Profit per day<small>last 14 days</small></h3><div class="bars">${bars}</div></div>
    <div class="glass panel"><h3>Order status mix</h3>${orders.length ? `<div class="stack">${stack}</div><div class="legend">${legend}</div>` : `<p class="muted">No orders yet.</p>`}
      <h3 style="margin-top:22px">Revenue by payment</h3>${pmHtml || '<p class="muted">—</p>'}</div>
  </div>
  <div class="glass tbl-wrap"><table>
    <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Paid</th><th>Koko fee</th><th>Revenue</th><th>Items cost</th><th>Failed fee</th><th>Additional cost</th><th>Net profit</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="10" class="muted" style="text-align:center;padding:40px">No orders yet.</td></tr>`}</tbody>
    <tfoot><tr><td colspan="3">TOTAL</td><td>${money(tPaid)}</td><td>− ${money(tKoko)}</td><td>${money(tRev)}</td><td>− ${money(tIc)}</td><td colspan="2">− ${money(tOther)}</td><td class="${tProfit < 0 ? "neg" : "pos"}">${money(tProfit)}</td></tr></tfoot>
  </table></div>
  <p class="meta" style="margin-top:12px">Declined orders are not counted. Delivery Failed orders count only as a loss (delivery fee + additional cost). Edit "Additional cost" and press Enter to save.</p>`;
}

/* ---------- order panel (slides in from the right) ---------- */
function trackLink(o) {
  if (!o.TrackingNumber) return "";
  const c = S.couriers.find(x => x.Name === o.CourierName);
  return c && c.TrackingURL ? c.TrackingURL + encodeURIComponent(o.TrackingNumber) : "";
}
// waText(o): the ready-made WhatsApp message for an order, different for each status.
function waText(o) {
  const hi = `Hi ${o.CustomerName}, `, id = ` (Order ${o.OrderID})`;
  const t = {
    "Placed": hi + "thanks for your order" + id + " at Take it Easy.lk! We'll confirm it shortly.",
    "Order Accept": hi + "your order" + id + " is confirmed and we're preparing it. Total: " + money(o.Total) + ".",
    "Ready": hi + "your order" + id + " is packed and ready to be sent.",
    "Hand over to courier": hi + "your order" + id + " is with " + (o.CourierName || "the courier") + (o.TrackingNumber ? ". Tracking no: " + o.TrackingNumber : "") + ". It should reach you soon!",
    "Delivered": hi + "your order" + id + " was delivered. Thank you for shopping with Take it Easy.lk!",
    "Delivery Failed": hi + "we couldn't deliver your order" + id + ". Please reply so we can arrange another attempt.",
    "Declined": hi + "sorry, we couldn't accept your order" + id + ". Please contact us for details."
  };
  return t[o.Status] || hi + "regarding your order" + id;
}
// openOrder(): opens the slide-in order panel: customer, items, costs, status buttons, tracking number, WhatsApp, invoice.
function openOrder(id, keep = false) {
  const o = S.orders.find(x => x.OrderID === id); if (!o) return closeDrawer(true);
  S.openId = id; S.newIds.delete(id);
  const c = costs(o), col = SCOL[o.Status] || "var(--muted)", wa = toWa(o.WhatsApp || o.Phone), tl = trackLink(o);
  const flowIdx = FLOW.indexOf(o.Status);
  const steps = FLOW.map((s, i) => `<div class="step ${flowIdx >= 0 && i < flowIdx ? "done" : ""} ${i === flowIdx ? "cur" : ""}" data-set="${esc(s)}" title="Set to ${esc(s)}">${esc(s.replace("Hand over to courier", "With courier").replace("Order Accept", "Accepted"))}</div>`).join("");
  const next = flowIdx >= 0 && flowIdx < FLOW.length - 1 ? FLOW[flowIdx + 1] : null;
  const drawer = $("#drawer"), prevScroll = keep ? ($(".dr-body", drawer) || {}).scrollTop : 0;
  drawer.classList.remove("wide");
  drawer.innerHTML = `
  <div class="dr-head"><div style="flex:1;min-width:0">
      <div class="meta mono">${esc(o.Date || "")}</div><h3 class="mono">${esc(o.OrderID)}</h3>
      <div style="margin-top:8px"><span class="status" style="--c:${col}"><i></i>${esc(o.Status)}</span> <span class="tag ${o.PaymentMethod === "Koko" ? "koko" : ""}">${esc(o.PaymentMethod || "COD")}</span></div></div>
    <button class="icon-btn" data-act="close" title="Close">${ico("x")}</button></div>
  <div class="dr-body">
    <div class="sec"><h5>Progress</h5><div class="steps">${steps}</div>
      <div class="qa">
        ${next ? `<button class="btn primary sm" data-set="${esc(next)}">${ico("check")} Move to “${esc(next)}”</button>` : ""}
        ${o.Status !== "Declined" ? `<button class="btn danger sm" data-set="Declined">Decline</button>` : ""}
        ${o.Status !== "Delivery Failed" ? `<button class="btn danger sm" data-set="Delivery Failed">Delivery failed</button>` : ""}
        ${(o.Status === "Declined" || o.Status === "Delivery Failed") ? `<button class="btn sm" data-set="Placed">Reopen as Placed</button>` : ""}
      </div></div>
    <div class="sec"><h5>Customer</h5>
      <div class="kv"><span>Name</span><span>${esc(o.CustomerName)}</span></div>
      <div class="kv"><span>Phone</span><span><a class="lnk" href="tel:${esc(o.Phone)}">${esc(o.Phone)}</a></span></div>
      ${wa ? `<div class="kv"><span>WhatsApp</span><span><a class="lnk" target="_blank" rel="noopener" href="https://wa.me/${wa}">wa.me/${wa}</a></span></div>` : ""}
      <div class="kv"><span>Address</span><span>${esc(o.Address)}${o.District ? ", " + esc(o.District) : ""}</span></div>
      <div class="qa">
        ${wa ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(waText(o))}" style="text-decoration:none">${ico("chat")} WhatsApp update</a>` : ""}
        <button class="btn sm" data-oact="copyaddr">${ico("copy")} Copy delivery details</button></div></div>
    <div class="sec"><h5>Items</h5>
      ${c.items.map(i => `<div class="item"><div><b>${esc(i.name)}</b><small>Qty ${num(i.qty)} × ${money(i.price)} · cost ${money(i.cost)}</small></div><div><b>${money(num(i.price) * num(i.qty))}</b></div></div>`).join("") || '<p class="muted">No item details</p>'}</div>
    <div class="sec"><h5>Money</h5>
      <div class="kv"><span>Courier (${esc(o.CourierName || "—")})</span><span>${money(o.CourierFee)}</span></div>
      ${num(o.Discount) > 0 ? `<div class="kv"><span>Voucher ${esc(o.CouponCode)}</span><span class="neg">− ${money(o.Discount)}</span></div>` : ""}
      ${num(o.KokoSurcharge) > 0 ? `<div class="kv"><span>Koko service charge</span><span>+ ${money(o.KokoSurcharge)}</span></div>` : ""}
      <div class="kv total"><span>Customer total</span><span>${money(o.Total)}</span></div>
      <div style="height:10px"></div>
      ${c.mode === "declined" ? `<p class="muted">Declined — not counted in income.</p>` : `
        ${c.koko ? `<div class="kv"><span>Koko fee</span><span class="neg">− ${money(c.koko)}</span></div>` : ""}
        ${c.mode === "normal" ? `<div class="kv"><span>Revenue received</span><span>${money(c.revenue)}</span></div><div class="kv"><span>Items cost</span><span class="neg">− ${money(c.itemsCost)}</span></div>` : `<div class="kv"><span>Failed delivery fee</span><span class="neg">− ${money(c.delivery)}</span></div>`}
        ${c.extra ? `<div class="kv"><span>Additional cost</span><span class="neg">− ${money(c.extra)}</span></div>` : ""}
        <div class="kv total"><span>${c.profit < 0 ? "Net loss" : "Net profit"}</span><span class="${c.profit < 0 ? "neg" : "pos"}">${money(c.profit)}</span></div>`}
    </div>
    <div class="sec"><h5>Edit</h5>
      <div class="two">
        <div class="field"><label>Additional cost (LKR)</label><input class="inp" id="dExtra" type="number" min="0" value="${num(o.AdditionalCost)}"></div>
        <div class="field"><label>Tracking number</label><input class="inp mono" id="dTrack" maxlength="100" value="${esc(o.TrackingNumber || "")}" placeholder="e.g. KB123456"></div>
      </div>
      <div class="qa" style="align-items:center"><button class="btn primary sm" data-oact="savefields">Save changes</button>
        ${tl ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(tl)}" style="text-decoration:none">${ico("truck")} Track parcel</a>` : ""}</div></div>
  </div>
  <div class="dr-foot"><button class="btn sm" data-oact="print">${ico("print")} Print invoice</button><button class="btn danger sm" data-oact="del" style="margin-left:auto">${ico("trash")} Delete</button></div>`;
  drawer.classList.add("on"); drawer.setAttribute("aria-hidden", "false"); $("#scrim").classList.add("on");
  if (keep && prevScroll) $(".dr-body", drawer).scrollTop = prevScroll;
}

// printInvoice(): opens a printable invoice window for one order.
function printInvoice(o) {
  const c = costs(o);
  const w = window.open("", "_blank", "width=800,height=900"); if (!w) return toast("Allow pop-ups to print", "err");
  w.document.write(`<!doctype html><title>Invoice ${esc(o.OrderID)}</title><style>
    body{font-family:system-ui,sans-serif;padding:40px;color:#111;max-width:720px;margin:auto}h1{margin:0}table{width:100%;border-collapse:collapse;margin:20px 0}
    td,th{padding:9px;border-bottom:1px solid #ddd;text-align:left}th:last-child,td:last-child{text-align:right}.r{text-align:right}.m{color:#666;font-size:13px}.t{font-size:18px;font-weight:700}</style>
    <h1>Take it Easy.lk</h1><p class="m">Invoice / Packing slip</p><hr>
    <p><b>Order:</b> ${esc(o.OrderID)}<br><b>Date:</b> ${esc(o.Date)}<br><b>Payment:</b> ${esc(o.PaymentMethod)}</p>
    <p><b>Ship to</b><br>${esc(o.CustomerName)}<br>${esc(o.Address)}${o.District ? ", " + esc(o.District) : ""}<br>Phone: ${esc(o.Phone)}</p>
    <table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>
    ${c.items.map(i => `<tr><td>${esc(i.name)}</td><td>${num(i.qty)}</td><td>${money(i.price)}</td><td>${money(num(i.price) * num(i.qty))}</td></tr>`).join("")}</table>
    <p class="r">Delivery (${esc(o.CourierName)}): ${money(o.CourierFee)}</p>
    ${num(o.Discount) > 0 ? `<p class="r">Voucher ${esc(o.CouponCode)}: − ${money(o.Discount)}</p>` : ""}
    ${num(o.KokoSurcharge) > 0 ? `<p class="r">Koko service charge: ${money(o.KokoSurcharge)}</p>` : ""}
    <p class="r t">Total: ${money(o.Total)}</p>
    ${o.PaymentMethod === "COD" ? `<p class="r"><b>Collect on delivery: ${money(o.Total)}</b></p>` : ""}
    <script>onload=()=>print()<\/script>`);
  w.document.close();
}
// exportCsv(): downloads the shown orders as a CSV file (opens in Excel / Sheets).
function exportCsv() {
  const list = S.tab === "orders" ? oFiltered() : S.orders;
  const cols = ["OrderID", "Date", "CustomerName", "Phone", "WhatsApp", "Address", "District", "PaymentMethod", "CourierName", "CourierFee", "Discount", "KokoSurcharge", "Total", "AdditionalCost", "TrackingNumber", "Status"];
  const cell = v => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"' };
  const rows = [cols.concat(["ItemsCost", "NetProfit"]).map(cell).join(",")].concat(list.map(o => { const c = costs(o); return cols.map(k => cell(o[k])).concat([cell(c.itemsCost), cell(c.profit)]).join(",") }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" }));
  a.download = "orders-" + new Date().toISOString().slice(0, 10) + ".csv"; a.click(); URL.revokeObjectURL(a.href);
  toast(list.length + " orders exported");
}

/* ---------- events (only react to their own data-… names, so Items is untouched) ---------- */
document.addEventListener("click", e => {
  const t = e.target, onTab = S.tab === "orders" || S.tab === "income";
  const setb = t.closest("[data-set]"); if (setb && S.openId) { setOrderStatus(S.openId, setb.dataset.set); return }
  if (!onTab) return;
  const sel = t.closest("[data-sel]"); if (sel) { sel.checked ? S.selected.add(sel.dataset.sel) : S.selected.delete(sel.dataset.sel); render(); return }
  const chip = t.closest("[data-ostatus]"); if (chip) { S.oStatus = chip.dataset.ostatus; render(); return }
  const act = t.closest("[data-oact]");
  if (act) {
    const a = act.dataset.oact, o = S.orders.find(x => x.OrderID === S.openId);
    if (a === "bulk") return bulkStatus($("#bulkSel").value);
    if (a === "clearsel") { S.selected.clear(); return render() }
    if (!o) return;
    if (a === "del") return removeOrder(o.OrderID);
    if (a === "print") return printInvoice(o);
    if (a === "savefields") return saveOrderFields(o.OrderID, { AdditionalCost: Math.max(0, num($("#dExtra").value)), TrackingNumber: $("#dTrack").value.trim().slice(0, 100) }, "Saved");
    if (a === "copyaddr") {
      const txt = `${o.CustomerName}\n${o.Phone}\n${o.Address}${o.District ? ", " + o.District : ""}\nCOD: ${o.PaymentMethod === "COD" ? money(o.Total) : "Paid"}`;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Copied"), () => toast("Copy blocked by browser", "err")); return;
    }
  }
  const open = t.closest("[data-open]"); if (open && !t.closest("a")) openOrder(open.dataset.open);
});
document.addEventListener("input", e => {
  if (e.target.id !== "oq") return;
  S.oq = e.target.value; const p = e.target.selectionStart; render(); const q = $("#oq"); q.focus(); q.setSelectionRange(p, p);
});
document.addEventListener("change", e => {
  const d = e.target.dataset || {};
  if (d.of) { S[d.of] = e.target.value; render(); return }
  if (d.extra) saveOrderFields(d.extra, { AdditionalCost: Math.max(0, num(e.target.value)) }, "Additional cost saved");
});
$("#csvBtn").innerHTML = ico("dl") + " Export CSV";
$("#csvBtn").addEventListener("click", exportCsv);
