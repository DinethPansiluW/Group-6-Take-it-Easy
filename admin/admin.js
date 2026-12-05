/* =====================================================================
   Take it Easy.lk — Admin  (Items · Couriers · Coupons)
   Your Google Sheet Web App link lives in  js/config.js  (shared with the shop, not here).
   ===================================================================== */
const url = String(window.TIE_API_URL || (typeof API_URL !== "undefined" ? API_URL : "")).trim();   // from ../js/config.js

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

// ICONS: every icon is a small picture file inside the folder resource/svg.
// ico("plus") gives the HTML for resource/svg/plus.svg
function ico(name, extraClass) {
  if (extraClass == undefined) {
    extraClass = "";
  }
  return '<img class="icon ' + extraClass + '" src="resource/svg/' + name + '.svg" alt="" onerror="this.style.display=\'none\'">';   // if the .svg file is missing, hide the icon (no broken-image box)
}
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
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4><p>${esc(text)}</p><div class="button-row"><button class="btn" data-v="0">Cancel</button><button class="btn danger" data-v="1">${esc(okLabel)}</button></div></div>`;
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
  if (!url) throw new Error("Web App link is missing. Open js/config.js and paste it there.");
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
            couriers: [], areas: [], coupons: [], orders: [], cTab: "companies", aq: "", cpEdit: null, cBusy: 0 };   // couriers / coupons tabs (see sections 11 and 12)

// Puts everything the Sheet returned into memory. Used after login and on every refresh.
// Couriers/areas are skipped while you are typing in them or a save is running, so a refresh never wipes your edit.
const typingInView = () => { const a = document.activeElement; return !!a && a !== document.body && $("main").contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) };
// applyData(): takes the data read from the Google Sheet and stores it in the app memory (S):
// // items, saved categories, orders, couriers, areas and coupons.
function applyData(a) {
  S.items = normItems(a.items || []); S.cats = catsFromConfig(a.config); S.orders = a.orders || [];
  S.orders.forEach(o => { if (!o.Status || o.Status === "To be processed") o.Status = "To be processed" });   // a new order has no status yet = "To be processed"
  S.cChanged = false;
  if (!S.cBusy && !(S.tab === "couriers" && typingInView())) {
    const before = JSON.stringify([S.couriers, S.areas]);
    S.couriers = normCouriers(a.couriers); S.areas = normAreas(a.areas);
    S.cChanged = before !== JSON.stringify([S.couriers, S.areas]);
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
const stockBadge = n => n <= 0 ? '<span class="stock-badge out">Out of stock</span>' : n <= LOW_STOCK ? `<span class="stock-badge low">Low · ${n}</span>` : `<span class="stock-badge ok">${n} in stock</span>`;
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
   4) LEFT MENU + SWITCHING TABS
   The menu buttons and the pages are written in admin.html.
   Here we only show the chosen page and fill it with data.
   --------------------------------------------------------------------- */
const TAB_NAMES = { orders: "Orders", income: "Income", items: "Items", couriers: "Couriers", coupons: "Coupons" };

// renderNav(): highlights the chosen menu button and shows the number of orders "To be processed"
function renderNav() {
  document.querySelectorAll(".menu-button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === S.tab);
  });
  const waiting = S.orders.filter(o => o.Status === "To be processed").length;
  $("#ordersBadge").textContent = waiting;
  $("#ordersBadge").classList.toggle("hidden", waiting === 0);
}

// showTab(): shows the page of the chosen tab and hides the others
function showTab(id) {
  S.tab = id;
  S.cpEdit = null;
  closeDrawer(true);
  $("#pageTitle").textContent = TAB_NAMES[id];
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("hidden", page.id !== "page-" + id);
  });
  if (id === "coupons") setCouponForm(null);
  render();
  window.scrollTo(0, 0);
}

// render(): fills the page of the current tab with the latest data
function render() {
  if (S.tab === "items") fillItems();
  else if (S.tab === "orders") fillOrders();
  else if (S.tab === "income") fillIncome();
  else if (S.tab === "couriers") fillCouriers();
  else if (S.tab === "coupons") renderCpGrid();
  renderNav();
}

/* ---------------------------------------------------------------------
   5) ITEMS PAGE   (layout is in admin.html -> #page-items)
   --------------------------------------------------------------------- */
function fillItems() {
  const cats = allCats();
  const search = S.q.trim().toLowerCase();

  // 1) the 4 numbers at the top
  let units = 0, value = 0, low = 0, out = 0;
  S.items.forEach(item => {
    const stock = stockOf(item);
    const variants = varsOf(item);
    units += stock;
    if (variants.length) {
      variants.forEach(v => { value += num(v.qty) * num(v.cost || item.Cost) });
    } else {
      value += num(item.Stock) * num(item.Cost);
    }
    if (stock <= 0) out++;
    else if (stock <= LOW_STOCK) low++;
  });
  $("#itemsProductCount").textContent = S.items.length;
  $("#itemsCategoryCount").textContent = cats.length + " categories";
  $("#itemsUnitsInStock").textContent = units.toLocaleString("en-US");
  $("#itemsStockValue").textContent = Math.round(value).toLocaleString("en-US");
  $("#itemsNeedAttention").textContent = low + out;
  $("#itemsNeedAttentionNote").textContent = low + " low · " + out + " out";
  $("#itemsNeedAttentionCard").classList.toggle("loss", low + out > 0);

  // 2) category buttons
  $("#itemsAllCount").textContent = S.items.length;
  $('#page-items [data-icat="All"]').classList.toggle("on", S.cat === "All");
  let chips = "";
  cats.forEach(c => {
    const count = S.items.filter(i => String(i.Category || "").trim() === c).length;
    chips += `<span class="category-wrapper ${S.cat === c ? "on" : ""}">
      <button class="chip" data-icat="${esc(c)}"><i></i>${esc(c)} <b>${count}</b></button>
      <span class="category-actions">
        <button type="button" class="category-button" data-cact="edit" data-c="${esc(c)}" title="Rename category">${ico("pencil")}</button>
        <button type="button" class="category-button delete" data-cact="del" data-c="${esc(c)}" title="Remove category">${ico("trash")}</button>
      </span></span>`;
  });
  $("#categoryButtons").innerHTML = chips;

  // 3) item cards (only the ones that match the chosen category and the search)
  let cards = "", shown = 0;
  S.items.forEach(item => {
    if (S.cat !== "All" && String(item.Category || "").trim() !== S.cat) return;
    if (search && ![item.ID, item.Name, item.Category].join(" ").toLowerCase().includes(search)) return;
    shown++;
    const variants = varsOf(item);
    const price = num(item.Price);
    const margin = price ? Math.round((price - num(item.Cost)) / price * 100) : 0;
    cards += `<div class="glass item-card ${S.fresh.has(item.ID) ? "fresh" : ""}" data-item="${esc(item.ID)}">
      <div class="item-thumbnail">${imgTag(item.Images[0], item.Name)}${variants.length ? `<span class="variants-label">${variants.length} variants</span>` : ""}</div>
      <div class="item-body">
        <div class="small-note mono">${esc(item.ID)} · ${esc(item.Category || "—")}</div>
        <div class="name-text">${esc(item.Name)}</div>
        <div>${stockBadge(stockOf(item))}</div>
        <div class="price-row"><b>${money(item.Price)}${variants.length ? "+" : ""}</b><span class="small-note ${margin < 0 ? "neg" : "pos"}">${margin}% margin</span></div>
      </div></div>`;
  });
  $("#itemCards").innerHTML = cards;
  $("#itemsEmptyMessage").classList.toggle("hidden", shown > 0);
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
  <div class="drawer-header"><div style="flex:1;min-width:0"><div class="editor-header"><span class="pill mono" id="itemNumberPill">${d.ID ? esc(d.ID) : "Item number · auto"}</span><span class="unsaved-tag" id="unsavedTag">● Unsaved changes</span></div>
      <h3 id="editorTitle" style="margin-top:6px">${d.isNew ? "Add new item" : esc(d.Name || "Edit item")}</h3></div>
    <button class="icon-btn" data-act="close" title="Close">${ico("x")}</button></div>
  <div class="drawer-body">
    <div class="drawer-section"><h5>Basic details</h5>
      <div class="field"><label>Item name *</label><input class="input-box" data-d="Name" maxlength="120" placeholder="e.g. Wireless Earbuds Pro" value="${esc(d.Name)}"></div>
      <div class="two-columns" style="margin-top:12px">
        <div class="field"><label>Category</label><div id="categoryArea"></div></div>
        <div class="field"><label>Item number</label><input class="input-box mono" id="itemNumberInput" value="${esc(d.ID)}" placeholder="Generated when you save" disabled></div>
      </div>
      <div class="field" style="margin-top:12px"><label>Description</label><textarea class="input-box" data-d="Description" placeholder="What makes this item great?">${esc(d.Description)}</textarea></div></div>

    <div class="drawer-section"><h5>Pricing &amp; stock</h5>
      <div class="three-columns">
        <div class="field"><label>Selling price (LKR) *</label><input class="input-box" type="number" min="0" inputmode="decimal" data-d="Price" value="${esc(d.Price)}"></div>
        <div class="field"><label>Your cost (LKR)</label><input class="input-box" type="number" min="0" inputmode="decimal" data-d="Cost" value="${esc(d.Cost)}"></div>
        <div class="field"><label id="stockLabel">Stock</label><input class="input-box" type="number" min="0" inputmode="numeric" data-d="Stock" id="stockInput" value="${esc(d.Stock)}"></div>
      </div>
      <div class="profit-calculator" id="profitCalculator"></div>
      <div class="field" style="max-width:200px;margin-top:12px"><label>Weight (grams)</label><input class="input-box" type="number" min="0" data-d="Weight_g" value="${esc(d.Weight_g)}"></div>
      <p class="hint">Customers never see your cost. Weight is used for delivery cost. The item number is created automatically and a Google Drive folder “<span class="mono">number_name</span>” keeps its photos.</p></div>

    <div class="drawer-section"><h5>Photos <span class="faint" style="text-transform:none;letter-spacing:0">· first photo is the main image</span></h5>
      <div class="drop-zone" id="dropZone" tabindex="0" role="button">${ico("img")}<b>Drop photos here or click to upload</b><span class="hint">JPG / PNG / WebP · resized automatically · saved in this item's Drive folder</span></div>
      <div class="image-thumbs" id="imageThumbs"></div>
      <div class="image-link-row"><input class="input-box" id="imageLinkInput" placeholder="…or paste an image link (https://…)"><button class="btn" data-act="addurl">Add</button></div></div>

    <div class="drawer-section"><h5>Variants <span class="faint" style="text-transform:none;letter-spacing:0">· sizes, colours, models (optional)</span></h5>
      <div id="variantList"></div>
      <div class="quick-actions"><button class="btn small" data-act="addvar">${ico("plus")} Add variant</button></div>
      <p class="hint" id="variantHint"></p></div>
  </div>
  <div class="drawer-footer">
    <button class="btn primary" data-act="save" id="saveButton">${ico("check")} ${d.isNew ? "Add item" : "Save changes"}</button>
    ${d.isNew ? "" : `<button class="btn" data-act="dup">${ico("copy")} Duplicate</button><button class="btn danger" data-act="remove" style="margin-left:auto">${ico("trash")} Remove item</button>`}
  </div>`;
  dr.classList.add("on"); dr.setAttribute("aria-hidden", "false"); $("#darkOverlay").classList.add("on");
  renderCat(); renderThumbs(); renderVars(); calc(); bindDrop();
}
// dirty() = remember "there are unsaved changes" (shows the orange tag, enables the warning).
const dirty = () => { S.dirty = true; const t = $("#unsavedTag"); if (t) t.classList.add("on") };
// Close the panel. If there are unsaved changes it asks first (unless force = true).
function closeDrawer(force) {
  if (!force && S.d && S.dirty && !confirm("Discard unsaved changes?")) return false;
  S.d = null; S.dirty = false; S.addingCat = false; S.openId = null;
  const dr = $("#drawer"); dr.classList.remove("on", "wide"); dr.setAttribute("aria-hidden", "true"); $("#darkOverlay").classList.remove("on"); return true;
}

/* --- category dropdown + "add new category" --- */
// CATEGORY DROPDOWN: a <select> with every category + "＋ Add new category…".
// When "adding" mode is on, a small box (name + Add/Cancel) appears under it.
function renderCat() {
  const d = S.d, cats = allCats(); if (d.Category && !cats.includes(d.Category)) cats.push(d.Category);
  $("#categoryArea").innerHTML = `<select class="input-box" id="categorySelect"><option value="">Select category…</option>
      ${cats.map(c => `<option value="${esc(c)}" ${c === d.Category ? "selected" : ""}>${esc(c)}</option>`).join("")}
      <option value="__new">＋ Add new category…</option></select>
    ${S.addingCat ? `<div class="new-category-box"><input class="input-box" id="newCategoryInput" maxlength="40" placeholder="New category name"><button class="btn primary small" data-act="catadd">Add</button><button class="btn small" data-act="catcancel">Cancel</button></div>` : ""}`;
  if (S.addingCat) $("#newCategoryInput").focus();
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
  const name = ($("#newCategoryInput").value || "").trim().replace(/\s+/g, " ");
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
  $("#imageThumbs").innerHTML = S.d.Images.map((u, i) => `<div class="image-thumb">${imgTag(u)}${i === 0 ? '<span class="main">MAIN</span>' : `<button type="button" class="make-main-button" data-act="main" data-i="${i}">Make main</button>`}<button type="button" class="remove-image-button" data-act="delimg" data-i="${i}" title="Remove photo">${ico("x")}</button></div>`).join("");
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
  const z = $("#dropZone"); if (!z) return;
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
  $("#variantList").innerHTML = S.d.vars.map((v, i) => `<div class="variant-row">
    <div class="variant-image" data-act="vimg" data-i="${i}" title="Variant photo">${safeImg(v.image) ? `<img src="${esc(v.image)}" alt="">` : ico("img")}</div>
    <div class="field"><label>Name</label><input class="input-box" data-v="${i}.name" value="${esc(v.name)}" placeholder="Medium / White"></div>
    <div class="field"><label>Price</label><input class="input-box" type="number" min="0" data-v="${i}.price" value="${esc(v.price)}"></div>
    <div class="field"><label>Cost</label><input class="input-box" type="number" min="0" data-v="${i}.cost" value="${esc(v.cost)}"></div>
    <div class="field"><label>Qty</label><input class="input-box" type="number" min="0" data-v="${i}.qty" value="${esc(v.qty)}"></div>
    <div class="field"><label>Weight g</label><input class="input-box" type="number" min="0" data-v="${i}.weight" value="${esc(v.weight)}"></div>
    <button class="icon-btn" data-act="delvar" data-i="${i}" title="Remove variant">${ico("trash")}</button></div>`).join("");
  $("#variantHint").textContent = S.d.vars.length ? "Customers must choose a variant. Stock is the total of all variants." : "No variants? Leave empty — the item uses the price and stock above.";
}
// Sum of all variant quantities (whole numbers, never below 0).
const totalQty = () => S.d.vars.reduce((s, v) => s + Math.max(0, Math.floor(num(v.qty))), 0);
// Live profit box: profit = price - cost, margin = profit / price, markup = profit / cost.
// Also locks the Stock box when variants exist (stock becomes the variants' total).
function calc() {
  const d = S.d, el = $("#profitCalculator"); if (!d || !el) return;
  const p = num(d.Price), c = num(d.Cost), profit = p - c, m = p ? Math.round(profit / p * 100) : 0;
  el.innerHTML = `<div><span>Profit per unit</span><b class="${profit < 0 ? "neg" : "pos"}">${money(profit)}</b></div><div><span>Margin</span><b class="${m < 0 ? "neg" : m >= 15 ? "pos" : ""}">${m}%</b></div><div><span>Markup</span><b>${c ? Math.round(profit / c * 100) : 0}%</b></div>`;
  const st = $("#stockInput"), hasV = d.vars.length > 0; st.disabled = hasV; if (hasV) st.value = totalQty();
  $("#stockLabel").textContent = hasV ? "Stock (auto)" : "Stock";
}

/* --- editor events (delegated on the panel) --- */
// EDITOR EVENTS (listening on the panel):
//  "input"  fires on every keystroke: copies what you typed into the draft S.d
//           (data-d="Name" -> S.d.Name,  data-v="0.price" -> S.d.vars[0].price).
//  "change" fires when the dropdown changes.
const dr = $("#drawer");
dr.addEventListener("input", e => {
  const t = e.target; if (!S.d) return;
  if (t.dataset.d) { S.d[t.dataset.d] = t.value; t.classList.remove("bad"); if (t.dataset.d === "Name" && !S.d.isNew) $("#editorTitle").textContent = t.value || "Edit item" }
  else if (t.dataset.v) { const [i, f] = t.dataset.v.split("."); S.d.vars[+i][f] = t.value; t.classList.remove("bad") }
  else return;
  dirty(); calc();
});
dr.addEventListener("change", e => {
  if (e.target.id !== "categorySelect" || !S.d) return;
  if (e.target.value === "__new") { S.addingCat = true; renderCat(); return }
  S.d.Category = e.target.value; dirty();
});
dr.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "newCategoryInput") { e.preventDefault(); addCategory() } if (e.key === "Enter" && e.target.id === "imageLinkInput") { e.preventDefault(); addUrl() } });
// Adds a photo from a pasted web link.
function addUrl() { const u = $("#imageLinkInput").value.trim(); if (!safeImg(u)) return toast("Enter a valid http(s) image link", "err"); S.d.Images.push(u); $("#imageLinkInput").value = ""; dirty(); renderThumbs() }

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
  if (new Set(names).size !== names.length) return bad("#variantList", "Variant names must be different");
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
  const btn = $("#saveButton"); S.saving = true; btn.disabled = true;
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
  $("#connectionDot").className = "dot" + (state === "sync" ? " sync" : state === "err" ? " err" : "");
  $("#connectionText").textContent = msg || (state === "sync" ? "Syncing…" : state === "err" ? "Connection problem" : "Connected to Google Sheet");
}
// Remember the time of the last sync (the "Synced … ago" text was removed from the top bar).
function markSynced() { S.lastSync = new Date() }

// syncNow() = ask the Sheet for the latest data and update the page.
// It skips if a refresh/save is already running (so two requests never collide).
async function syncNow(manual = false) {
  if (S.refreshing || S.saving || S.cBusy) return;
  S.refreshing = true; setConn("sync");
  const rb = $("#refreshButton"); rb.disabled = true; rb.innerHTML = ico("refresh", "spin") + " Refresh";
  try {
    const a = await api({ action: "getAdminAll", password: S.pw });
    const oldItems = JSON.stringify(S.items), oldOrders = JSON.stringify(S.orders);
    const added = normItems(a.items || []).filter(i => !S.known.has(i.ID)).map(i => i.ID);
    applyData(a); const items = S.items; S.known = new Set(items.map(i => i.ID));
    const newOrders = S.orders.filter(o => !S.oKnown.has(o.OrderID)); S.oKnown = new Set(S.orders.map(o => o.OrderID));
    newOrders.forEach(o => S.newIds.add(o.OrderID));
    if (added.length) { S.fresh = new Set(added); setTimeout(() => S.fresh.clear(), 3000) }
    const itemsChanged = oldItems !== JSON.stringify(S.items), ordersChanged = oldOrders !== JSON.stringify(S.orders);   // nothing new = nothing redrawn (no lag)
    if (S.tab === "items") { if (itemsChanged && document.activeElement !== $("#itemSearchInput")) render(); }
    else if (S.tab === "couriers" && S.cChanged && !S.cBusy && !typingInView()) render();
    else if (S.tab === "coupons") renderCpGrid();
    else if (S.tab === "orders") {
      if (ordersChanged && !typingInView() && document.activeElement !== $("#orderSearchInput")) {
        const open = S.orders.find(x => x.OrderID === S.openId), oldOpen = JSON.parse(oldOrders).find(x => x.OrderID === S.openId);
        render();
        if (open && JSON.stringify(open) !== JSON.stringify(oldOpen) && !$("#drawer").contains(document.activeElement)) openOrder(S.openId, true);   // redraw the panel only if THIS order changed
      } else renderNav();
    }
    else renderNav();
    if (S.d && $("#categorySelect") && !S.addingCat && !S.cBusy) renderCat();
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
function startTimer() { clearInterval(S.timer); S.timer = null; if ($("#autoRefreshSwitch").checked) S.timer = setInterval(() => { if (!document.hidden) syncNow() }, REFRESH_MS) }
if (lsGet("tie_autoref") === "1") $("#autoRefreshSwitch").checked = true;   // default is OFF
$("#autoRefreshSwitch").addEventListener("change", e => { lsSet("tie_autoref", e.target.checked ? "1" : "0"); startTimer(); toast(e.target.checked ? "Auto-refresh on (every 30s)" : "Auto-refresh off") });
$("#refreshButton").innerHTML = ico("refresh") + " Refresh";
$("#refreshButton").addEventListener("click", () => syncNow(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.pw && $("#autoRefreshSwitch").checked && (!S.lastSync || Date.now() - S.lastSync > 10000)) syncNow() });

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
document.addEventListener("input", e => { if (e.target.id === "itemSearchInput") { S.q = e.target.value; fillItems() } });
$("#darkOverlay").addEventListener("click", () => closeDrawer());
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
  $("#logoutButton").innerHTML = ico("out"); markSynced(); setConn("ok"); showTab("orders"); startTimer();
}
// Sign-in: send the password to Code.gs ("adminLogin"). Code.gs checks it against
// ADMIN_PASS in Script Properties — the password is never stored in this code.
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); const err = $("#loginError"), btn = $("#loginButton"); err.textContent = "";
  if (!url) { err.textContent = "Web App link is missing. Open js/config.js and paste it there."; return }
  S.pw = $("#passwordInput").value; btn.disabled = true; btn.innerHTML = ico("spin", "spin") + " Signing in…";
  try { await loadAll(); ssSet("tie_admin_pw", S.pw); enter() }
  catch (ex) { err.textContent = ex.message }
  finally { btn.disabled = false; btn.textContent = "Sign in" }
});
$("#logoutButton").addEventListener("click", () => { if (S.d && S.dirty && !confirm("Leave without saving?")) return; S.dirty = false; ssSet("tie_admin_pw", null); location.reload() });
// Keeps you signed in while this browser TAB stays open (sessionStorage is cleared
// when the tab closes).
(async function resume() {            // stays signed in for this browser tab only
  const pw = ssGet("tie_admin_pw"); if (!pw || !url) return;
  S.pw = pw; try { await loadAll(); enter() } catch (e) { ssSet("tie_admin_pw", null) }
})();

/* =====================================================================
   11) COURIERS TAB  —  two small pages: Companies and Areas & Prices
   Google Sheet tabs:
     Couriers : Name, TrackingURL, Status, AdditionalCostKg, COD_Fee
     Areas    : AreaName, Prices, InShop      (Prices = {"slpost":200} = 1st kg price of each courier)
   Delivery cost = area price + extra kg x extra kg cost + COD fee (only for Cash on Delivery)
   Every change shows at once and is saved to the Sheet in the background.
   ===================================================================== */

/* ---------- small helpers ---------- */
const cleanName = v => String(v || "").replace(/\s+/g, " ").trim();
const sameName = (a, b) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
const okUrl = u => !u || /^https?:\/\/\S+$/i.test(u);
const courierOn = c => c.Status !== "Inactive";
const shopOn = v => String(v).toLowerCase() !== "no";

// Make rows from the Sheet clean (numbers are numbers, Prices is an object)
function normCouriers(rows) {
  const list = [];
  (rows || []).forEach(r => {
    if (!cleanName(r.Name)) return;
    list.push({ Name: cleanName(r.Name), TrackingURL: r.TrackingURL || "", Status: r.Status === "Inactive" ? "Inactive" : "Active",
      AdditionalCostKg: num(r.AdditionalCostKg), COD_Fee: num(r.COD_Fee) });
  });
  return list;
}
function normAreas(rows) {
  const list = [];
  (rows || []).forEach(r => {
    if (!cleanName(r.AreaName)) return;
    let prices = {};
    try { prices = JSON.parse(r.Prices || "{}") } catch (e) { }
    list.push({ AreaName: cleanName(r.AreaName), Prices: prices, InShop: shopOn(r.InShop) ? "Yes" : "No" });
  });
  return list;
}

/* ---------- saving ---------- */
// queueSave runs saves one after another. S.cBusy stops the auto-refresh while a save is running.
let saveChain = Promise.resolve();
function queueSave(job) {
  S.cBusy++;
  const p = saveChain.then(job);
  saveChain = p.catch(() => { });
  return p.then(() => { markSynced(); return true }, e => { toast(e.message, "err"); setTimeout(() => syncNow(), 600); return false }).finally(() => { S.cBusy-- });
}
// Send the whole list of couriers or areas to the Sheet
function saveTbl(table) {
  const rows = S[table].map(r => Object.assign({}, r));
  if (table === "areas") rows.forEach(r => { r.Prices = JSON.stringify(r.Prices) });
  return queueSave(() => api({ action: "saveTable", password: S.pw, table: table, rows: rows }));
}

/* ---------- small form dialog (used by Edit buttons) ---------- */
function formDialog(title, fields, ok = "Save") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<form class="box"><h4>${esc(title)}</h4><div class="drawer-form">${fields.map((f, i) => `<div class="field"><label>${esc(f.label)}</label>
      <input class="input-box" name="f${i}" type="${f.type || "text"}" ${f.min != null ? `min="${f.min}"` : ""} step="${f.step || "any"}" ${f.required ? "required" : ""} value="${esc(f.value == null ? "" : f.value)}"></div>`).join("")}</div>
      <div class="button-row"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">${esc(ok)}</button></div></form>`;
    d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-cancel]")) { d.remove(); res(null) } });
    d.querySelector("form").addEventListener("submit", e => { e.preventDefault(); const f = e.target; const v = fields.map((_, i) => f.elements["f" + i].value.trim()); d.remove(); res(v) });
    document.body.appendChild(d); d.querySelector("input").focus();
  });
}

/* =====================================================================  PAGES  */
/* ---------- 1) Companies ---------- */
function companyCard(c, i) {
  const on = courierOn(c);
  const box = (key, type, cls = "") => `<input class="input-box ${cls}" type="${type}" min="0" step="any" value="${esc(c[key])}" data-cx="cfield" data-i="${i}" data-k="${key}">`;
  // one table row per courier company (the function name stays the same so the rest of the code does not change)
  return `<tr class="${on ? "" : "off"}">
    <td><span class="courier-number">#${i + 1}</span></td>
    <td><b>${esc(c.Name)}</b></td>
    <td>${box("AdditionalCostKg", "number", "price")}</td>
    <td>${box("COD_Fee", "number", "price")}</td>
    <td>${box("TrackingURL", "url", "link-input")}</td>
    <td class="acts-td"><button class="btn small" data-cx="editcourier" data-i="${i}">${ico("edit")}Edit</button> <button class="btn small danger" data-cx="delcourier" data-i="${i}">${ico("trash")}Delete</button></td>
  </tr>`;
}
/* ---------- 2) Areas & Prices ---------- */
function areaRows() {
  const q = S.aq.trim().toLowerCase();
  let html = "";
  S.areas.forEach((a, i) => {
    if (q && !a.AreaName.toLowerCase().includes(q)) return;                  // search box
    html += `<tr class="${shopOn(a.InShop) ? "" : "off"}"><td><b>${esc(a.AreaName)}</b></td>`;
    S.couriers.forEach(c => {
      const p = num(a.Prices[c.Name]);
      html += `<td><input class="input-box price ${p ? "" : "zero"}" type="number" min="0" step="any" value="${p}" data-cx="aprice" data-i="${i}" data-c="${esc(c.Name)}"></td>`;
    });
    html += `<td><label class="toggle-switch"><input type="checkbox" data-cx="ashop" data-i="${i}" ${shopOn(a.InShop) ? "checked" : ""}><i></i></label></td>
      <td class="acts-td"><button class="btn small" data-cx="editarea" data-i="${i}">${ico("edit")}Edit</button> <button class="btn small danger" data-cx="delarea" data-i="${i}">${ico("trash")}Delete</button></td></tr>`;
  });
  if (!html) html = `<tr><td colspan="${S.couriers.length + 3}" class="muted" style="text-align:center;padding:30px">${S.areas.length ? "No areas match your search." : "No areas yet — add your first area above."}</td></tr>`;
  return html;
}
// fillCouriers(): fills the Couriers page (layout is in admin.html -> #page-couriers)
function fillCouriers() {
  $("#companyCount").textContent = S.couriers.length;
  $("#areaCount").textContent = S.areas.length;
  document.querySelectorAll(".courier-tab").forEach(pill => pill.classList.toggle("on", pill.dataset.val === S.cTab));
  $("#companiesSection").classList.toggle("hidden", S.cTab !== "companies");
  $("#areasSection").classList.toggle("hidden", S.cTab !== "areas");

  // company cards
  let cards = "";
  S.couriers.forEach((c, i) => { cards += companyCard(c, i) });
  $("#courierGrid").innerHTML = cards;
  $("#courierEmptyMessage").classList.toggle("hidden", S.couriers.length > 0);

  // areas table: one price column for each courier
  let head = "<tr><th>Area name</th>";
  S.couriers.forEach(c => { head += `<th>${esc(c.Name)} <small>(1st kg)</small></th>` });
  $("#areaTableHead").innerHTML = head + "<th>In shop</th><th>Action</th></tr>";
  $("#areaTableBody").innerHTML = areaRows();
}

/* =====================================================================  ACTIONS  */
function addCourier(f) {
  const name = cleanName(f.elements.name.value), track = f.elements.track.value.trim();
  if (!name) return toast("Company name is required", "err");
  if (S.couriers.some(c => sameName(c.Name, name))) return toast("That company already exists", "err");
  if (!okUrl(track)) return toast("Tracking link must start with http:// or https://", "err");
  S.couriers.push({ Name: name, TrackingURL: track, Status: "Active", AdditionalCostKg: num(f.elements.extra.value), COD_Fee: num(f.elements.cod.value) });
  f.reset(); f.elements.extra.value = 0; f.elements.cod.value = 0;       // clear the form
  render(); toast(name + " added — set its prices in Areas & Prices"); saveTbl("couriers");
}
async function editCourier(i) {
  const c = S.couriers[i];
  const v = await formDialog("Edit " + c.Name, [
    { label: "Company name", value: c.Name, required: true },
    { label: "Extra kg cost (Rs.)", type: "number", min: 0, value: c.AdditionalCostKg },
    { label: "COD fee (Rs.)", type: "number", min: 0, value: c.COD_Fee },
    { label: "Tracking link", type: "url", value: c.TrackingURL }]);
  if (!v) return;
  const name = cleanName(v[0]);
  if (!name) return toast("Company name is required", "err");
  if (S.couriers.some((x, k) => k !== i && sameName(x.Name, name))) return toast("That company already exists", "err");
  if (!okUrl(v[3])) return toast("Tracking link must start with http:// or https://", "err");
  const oldName = c.Name;
  c.Name = name; c.AdditionalCostKg = num(v[1]); c.COD_Fee = num(v[2]); c.TrackingURL = v[3];
  if (oldName !== name) S.areas.forEach(a => { a.Prices[name] = a.Prices[oldName]; delete a.Prices[oldName] });   // prices follow the new name
  render(); toast("Saved"); saveTbl("couriers"); if (oldName !== name) saveTbl("areas");
}
async function deleteCourier(i) {
  const c = S.couriers[i];
  if (!(await confirmBox("Delete " + c.Name + "?", "Its prices in every area will be deleted too. Old orders keep their courier name."))) return;
  S.couriers.splice(i, 1);
  S.areas.forEach(a => { delete a.Prices[c.Name] });
  render(); toast(c.Name + " deleted"); saveTbl("couriers"); saveTbl("areas");
}
function addArea(f) {
  const name = cleanName(f.elements.name.value);
  if (!name) return toast("Area name is required", "err");
  if (S.areas.some(a => sameName(a.AreaName, name))) return toast("That area already exists", "err");
  S.areas.push({ AreaName: name, Prices: {}, InShop: "Yes" });
  f.reset();
  render(); toast(name + " added — type its courier prices in the table"); saveTbl("areas");
}
async function editArea(i) {
  const a = S.areas[i];
  const v = await formDialog("Edit area", [{ label: "Area name", value: a.AreaName, required: true }]);
  if (!v) return;
  const name = cleanName(v[0]);
  if (!name) return toast("Area name is required", "err");
  if (S.areas.some((x, k) => k !== i && sameName(x.AreaName, name))) return toast("That area already exists", "err");
  a.AreaName = name; render(); toast("Saved"); saveTbl("areas");
}
async function deleteArea(i) {
  if (!(await confirmBox("Delete " + S.areas[i].AreaName + "?", "Its courier prices will be removed."))) return;
  S.areas.splice(i, 1); render(); toast("Area deleted"); saveTbl("areas");
}

/* =====================================================================  EVENTS  */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-cx]");
  if (!b || S.tab !== "couriers" || b.tagName === "INPUT") return;
  const action = b.dataset.cx, i = Number(b.dataset.i);
  if (action === "ctab") { S.cTab = b.dataset.val; render() }
  else if (action === "editcourier") editCourier(i);
  else if (action === "delcourier") deleteCourier(i);
  else if (action === "editarea") editArea(i);
  else if (action === "delarea") deleteArea(i);
});
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-cxform]");
  if (!f || S.tab !== "couriers") return;
  e.preventDefault();
  if (f.dataset.cxform === "addcourier") addCourier(f); else addArea(f);
});
document.addEventListener("input", e => {
  if (S.tab === "couriers" && e.target.id === "areaSearchInput") { S.aq = e.target.value; $("#areaTableBody").innerHTML = areaRows() }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (S.tab !== "couriers" || !t.dataset || !t.dataset.cx) return;
  const action = t.dataset.cx, i = Number(t.dataset.i);
  if (action === "cfield") {                                                    // extra kg cost, COD fee, tracking link
    const c = S.couriers[i], key = t.dataset.k;
    if (key === "TrackingURL") {
      if (!okUrl(t.value.trim())) { toast("Tracking link must start with http:// or https://", "err"); t.value = c.TrackingURL; return }
      c.TrackingURL = t.value.trim();
    } else { c[key] = Math.max(0, num(t.value)); t.value = c[key] }
    saveTbl("couriers");
  }
  else if (action === "ctoggle") { S.couriers[i].Status = t.checked ? "Active" : "Inactive"; render(); saveTbl("couriers") }
  else if (action === "aprice") {                                               // price of one courier in one area
    const price = Math.max(0, num(t.value));
    S.areas[i].Prices[t.dataset.c] = price; t.value = price; t.classList.toggle("zero", !price); saveTbl("areas");
  }
  else if (action === "ashop") { S.areas[i].InShop = t.checked ? "Yes" : "No"; t.closest("tr").classList.toggle("off", !t.checked); saveTbl("areas") }
});

/* =====================================================================
   12) COUPONS TAB  —  sheet tab: Coupons
   Coupons have no time limit: they work until you switch them Off or delete them.
   ===================================================================== */
const p2 = n => String(n).padStart(2, "0");

// normCoupons(): cleans the Coupons rows from the Sheet (upper-case code, valid type, numbers, dates, Active flag).
function normCoupons(rows) {
  return (rows || []).filter(r => r && r.Code).map(r => ({
    Code: String(r.Code).toUpperCase(), Type: ["percent", "fixed", "freeship"].includes(r.Type) ? r.Type : "percent",
    Value: num(r.Value), MinOrder: num(r.MinOrder), Payment: r.Payment || "ALL", Start: "", End: "",
    Active: !(r.Active === false || String(r.Active).toLowerCase() === "false" || r.Active === 0 || r.Active === "0")
  }));
}
// saveCouponsTbl(): saves the whole coupons list to the Google Sheet and shows "Saved" or an error.
function saveCouponsTbl() {
  return queueSave(() => api({ action: "saveTable", password: S.pw, table: "coupons",
    rows: S.coupons.map(c => ({ Code: c.Code, Type: c.Type, Value: c.Value, MinOrder: c.MinOrder, Payment: c.Payment, Start: c.Start, End: c.End, Active: c.Active })) }));
}

/* ---------- status / labels ---------- */
// cpLabel(): short text for what a coupon gives, e.g. "10% off", "LKR 500 off" or "Free delivery".
const cpLabel = c => c.Type === "percent" ? c.Value + "% off" : c.Type === "fixed" ? money(c.Value) + " off" : "Free delivery";
// Redraws only the coupon list (so a background refresh never wipes the form you are typing in).
function renderCpGrid() {
  const list = $("#couponGrid"); if (!list) return;
  $("#couponCount").textContent = S.coupons.length;
  list.closest(".area-table-card").classList.toggle("hidden", !S.coupons.length);   // hide the whole table when there are no coupons
  // one table row per coupon
  list.innerHTML = S.coupons.map((c, i) => `<tr class="${c.Active ? "" : "off"}">
      <td class="mono"><b>${esc(c.Code)}</b></td>
      <td>${esc(cpLabel(c))}</td>
      <td>${c.MinOrder ? money(c.MinOrder) : "No minimum"}</td>
      <td>${c.Payment === "ALL" ? "All methods" : esc(c.Payment) + " only"}</td>
      <td><label class="switch" title="Enable / disable"><input type="checkbox" data-cpon="${i}" ${c.Active ? "checked" : ""}><i></i><span>${c.Active ? "On" : "Off"}</span></label></td>
      <td class="acts-td"><button class="btn small" data-cx="editcp" data-i="${i}">${ico("edit")}Edit</button> <button class="btn small danger" data-cx="delcp" data-i="${i}">${ico("trash")}Delete</button></td>
    </tr>`).join("");
  $("#couponEmptyMessage").classList.toggle("hidden", S.coupons.length > 0);
}

// put a coupon into the form (edit) or clear it (new)
function setCouponForm(c) {
  const f = $("#couponForm").elements;
  f.code.value = c ? c.Code : ""; f.code.readOnly = !!c; f.type.value = c ? c.Type : "percent";
  f.value.value = c && c.Value ? c.Value : ""; f.min.value = c && c.MinOrder ? c.MinOrder : "";
  f.pay.value = c ? c.Payment : "ALL";
  $("#couponTitle").textContent = c ? "Edit coupon " + c.Code : "Coupon / Voucher Codes";
  $("#couponSubmitText").textContent = c ? "Update Coupon" : "Create Coupon";
  $("#couponCancelButton").classList.toggle("hidden", !c); cpTypeUI();
}
// cpTypeUI(): in the coupon form, shows/hides the value box and changes its label (%, LKR, or none for free delivery).
function cpTypeUI() {
  const t = $("#couponType").value;
  $("#couponValueField").classList.toggle("hidden", t === "freeship");
  $("#couponValueLabel").textContent = t === "percent" ? "Discount Value (%)" : "Discount Value (LKR)";
  $("#couponValueField input").placeholder = t === "percent" ? "e.g. 10" : "e.g. 200";
}
/* ---------- actions ---------- */
async function saveCoupon(f) {
  const e = f.elements, code = e.code.value.trim().toUpperCase(), type = e.type.value, value = num(e.value.value), min = Math.max(0, num(e.min.value));
  const ed = S.cpEdit;
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return toast("Code: 3–20 letters / numbers (no spaces)", "err");
  if (!ed && S.coupons.some(c => c.Code === code)) return toast("Coupon " + code + " already exists", "err");
  if (type === "percent" && (value <= 0 || value > 100)) return toast("Percentage must be between 1 and 100", "err");
  if (type === "fixed" && value <= 0) return toast("Enter a discount amount in LKR", "err");
  const rec = { Code: code, Type: type, Value: type === "freeship" ? 0 : value, MinOrder: min, Payment: e.pay.value, Start: "", End: "", Active: true };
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
  if (a === "cpcancel") { S.cpEdit = null; setCouponForm(null) }
  else if (a === "editcp") { S.cpEdit = S.coupons[i].Code; setCouponForm(S.coupons[i]); $("#couponForm").scrollIntoView({ behavior: "smooth", block: "center" }) }
  else if (a === "delcp") deleteCoupon(i);
});
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-cxform]"); if (!f || S.tab !== "coupons") return; e.preventDefault();
  saveCoupon(f);
});
document.addEventListener("change", e => {
  const t = e.target;
  if (S.tab !== "coupons") return;
  if (t.id === "couponType") return cpTypeUI();
  if (t.dataset.cpon !== undefined) { const c = S.coupons[+t.dataset.cpon]; if (!c) return; c.Active = t.checked; renderCpGrid(); saveCouponsTbl() }
});

/* =====================================================================
   13) ORDERS TAB  —  sheet tab: Orders  (rows are created by the shop)
   Money rules (same as the shop's app.js):
      Declined        -> nothing counted
      Delivery Failed -> no income, loss = delivery fee + additional cost
      Others          -> revenue (total - koko fee) - items cost - additional cost
   Writes touch ONE order row (updateOrder / deleteOrder in Code.gs).
   ===================================================================== */
const STATUSES = ["To be processed", "Order Accept", "Ready", "Hand over to courier", "Delivered", "Delivery Failed", "Declined"];
const SCOL = { "Declined": "var(--s-declined)", "To be processed": "var(--s-placed)", "Order Accept": "var(--s-accept)", "Ready": "var(--s-ready)", "Hand over to courier": "var(--s-hand)", "Delivered": "var(--s-delivered)", "Delivery Failed": "var(--s-failed)" };
Object.assign(S, { oq: "", oPay: "All", oCourier: "All", oSort: "new", openId: null, newIds: new Set(), oKnown: new Set() });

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
// "To be processed" is saved as an EMPTY status in the Sheet (the same as a new order)
const statusForSheet = st => st === "To be processed" ? "" : st;
async function saveOrderFields(orderId, fields, okMsg = "Order updated") {
  const o = S.orders.find(x => x.OrderID === orderId); if (!o) return false;
  S.cBusy++;
  try {
    const send = Object.assign({}, fields); if (send.Status !== undefined) send.Status = statusForSheet(send.Status);
    await api({ action: "updateOrder", password: S.pw, orderId, fields: send });
    Object.assign(o, fields); markSynced();
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) { toast(e.message, "err"); return false }
  finally { S.cBusy--; render(); if (S.openId === orderId) openOrder(orderId, true) }
}
// removeOrder(): asks for confirmation, then permanently deletes the order row from the Google Sheet.
async function removeOrder(id) {
  if (!(await confirmBox("Delete order " + id + "?", "This permanently removes the row from your Google Sheet. This cannot be undone."))) return;
  S.cBusy++;
  try { await api({ action: "deleteOrder", password: S.pw, orderId: id }); S.orders = S.orders.filter(o => o.OrderID !== id); markSynced(); toast("Order " + id + " deleted"); closeDrawer(true); render() }
  catch (e) { toast(e.message, "err") }
  finally { S.cBusy-- }
}
/* ---------- filtering ---------- */
function oFiltered() {
  const q = S.oq.trim().toLowerCase();
  const list = S.orders.filter(o => {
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
// fillOrders(): fills the Orders page (layout is in admin.html -> #page-orders)
function fillOrders() {
  // 1) the courier drop-down (courier names found in the orders)
  const names = [...new Set(S.orders.map(o => o.CourierName).filter(Boolean))];
  if (!names.includes(S.oCourier)) S.oCourier = "All";
  let options = '<option value="All">All couriers</option>';
  names.forEach(n => { options += `<option>${esc(n)}</option>` });
  $("#orderCourierSelect").innerHTML = options;
  $("#orderCourierSelect").value = S.oCourier;

  // 2) the order rows
  const list = oFiltered();
  let rows = "";
  list.forEach(o => {
    const c = costs(o);
    const pay = o.PaymentMethod || "COD";
    const nItems = c.items.reduce((sum, i) => sum + num(i.qty), 0);
    const isNew = S.newIds.has(o.OrderID);
    // one table row per order; clicking the row opens the order panel (data-open)
    rows += `<tr class="order-table-row ${isNew ? "new" : ""}" data-open="${esc(o.OrderID)}">
      <td class="mono"><b><span data-copy="${esc(o.OrderID)}" title="Click to copy">${esc(o.OrderID)}</span></b> ${isNew ? '<span class="tag new">New</span>' : ""}</td>
      <td>${esc(o.CustomerName)}</td>
      <td>${fmtDate(o.Date)}</td>
      <td>${esc(o.District || o.Address)}</td>
      <td>${nItems}</td>
      <td>${esc(o.CourierName || "—")}</td>
      <td>${esc(pay)}</td>
      <td><b>${money(o.Total)}</b></td>
      <td><span class="${c.profit < 0 ? "neg" : "pos"}">${c.mode === "declined" ? "—" : (c.profit < 0 ? "" : "+") + money(c.profit)}</span></td>
      <td><select class="input-box status-select" data-ostatus="${esc(o.OrderID)}">${STATUSES.map(s => `<option ${s === o.Status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td><input class="input-box mono track-input" data-otrack="${esc(o.OrderID)}" maxlength="100" value="${esc(o.TrackingNumber || "")}" placeholder="Tracking no."></td>
    </tr>`;
  });
  $("#orderList").innerHTML = rows;

  // 3) "no orders" message + the small count line
  $("#ordersEmptyMessage").classList.toggle("hidden", list.length > 0);
  $("#ordersEmptyTitle").textContent = S.orders.length ? "No orders match" : "No orders yet";
  $("#ordersEmptyText").textContent = S.orders.length ? "Try clearing the search or filters." : "New orders from your shop will appear here.";
  $("#orderCountLine").textContent = list.length + " of " + S.orders.length + " orders shown";
}

/* ---------- income page: a simple table, one row per order ---------- */
// fillIncome(): fills the Income table (layout is in admin.html -> #page-income). Declined orders are skipped.
function fillIncome() {
  const list = S.orders.filter(o => o.Status !== "Declined")
    .sort((a, b) => (parseDate(b.Date) || 0).valueOf() - (parseDate(a.Date) || 0).valueOf());   // newest first
  const total = { paid: 0, koko: 0, items: 0, other: 0, profit: 0 };
  let rows = "";
  list.forEach(o => {
    const c = costs(o), other = c.delivery + c.extra;            // other costs = courier fee (failed delivery) + additional cost
    total.paid += c.paid; total.koko += c.koko; total.items += c.itemsCost; total.other += other; total.profit += c.profit;
    rows += `<tr><td class="mono"><b>${esc(o.OrderID)}</b></td><td>${fmtDate(o.Date)}</td><td>${esc(o.CustomerName)}</td><td>${esc(o.Status)}</td>
      <td class="num">${money(c.paid)}</td><td class="num">${money(c.koko)}</td><td class="num">${money(c.itemsCost)}</td><td class="num">${money(other)}</td>
      <td class="num"><b class="${c.profit < 0 ? "neg" : "pos"}">${money(c.profit)}</b></td></tr>`;
  });
  $("#incomeTableBody").innerHTML = rows || `<tr><td colspan="9" class="muted" style="text-align:center;padding:30px">No orders yet.</td></tr>`;
  $("#totalPaid").textContent = money(total.paid);
  $("#totalKokoFee").textContent = money(total.koko);
  $("#totalItemsCost").textContent = money(total.items);
  $("#totalOtherCosts").textContent = money(total.other);
  $("#totalNetProfit").textContent = money(total.profit);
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
    "To be processed": hi + "thanks for your order" + id + " at Take it Easy.lk! We'll confirm it shortly.",
    "Order Accept": hi + "your order" + id + " is confirmed and we're preparing it. Total: " + money(o.Total) + ".",
    "Ready": hi + "your order" + id + " is packed and ready to be sent.",
    "Hand over to courier": hi + "your order" + id + " is with " + (o.CourierName || "the courier") + (o.TrackingNumber ? ". Tracking no: " + o.TrackingNumber : "") + ". It should reach you soon!",
    "Delivered": hi + "your order" + id + " was delivered. Thank you for shopping with Take it Easy.lk!",
    "Delivery Failed": hi + "we couldn't deliver your order" + id + ". Please reply so we can arrange another attempt.",
    "Declined": hi + "sorry, we couldn't accept your order" + id + ". Please contact us for details."
  };
  return t[o.Status] || hi + "regarding your order" + id;
}
// openOrder(): opens the slide-in order panel: customer, items, costs, tracking number, WhatsApp, invoice.
function openOrder(id, keep = false) {
  const o = S.orders.find(x => x.OrderID === id); if (!o) return closeDrawer(true);
  S.openId = id; S.newIds.delete(id);
  const c = costs(o), wa = toWa(o.WhatsApp || o.Phone), tl = trackLink(o);
  const drawer = $("#drawer"), prevScroll = keep ? ($(".drawer-body", drawer) || {}).scrollTop : 0;
  drawer.classList.remove("wide");
  drawer.innerHTML = `
  <div class="drawer-header"><div style="flex:1;min-width:0">
      <div class="small-note mono">${esc(o.Date || "")}</div><h3 class="mono"><span data-copy="${esc(o.OrderID)}" title="Click to copy" style="cursor:pointer">${esc(o.OrderID)}</span></h3>
      <div style="margin-top:8px"><span class="tag ${o.PaymentMethod === "Koko" ? "koko" : ""}">${esc(o.PaymentMethod || "COD")}</span></div></div>
    <button class="icon-btn" data-act="close" title="Close">${ico("x")}</button></div>
  <div class="drawer-body">
    <div class="drawer-section"><h5>Customer</h5>
      <div class="key-value"><span>Name</span><span>${esc(o.CustomerName)}</span></div>
      <div class="key-value"><span>Phone</span><span><a class="link-text" href="tel:${esc(o.Phone)}">${esc(o.Phone)}</a></span></div>
      ${wa ? `<div class="key-value"><span>WhatsApp</span><span><a class="link-text" target="_blank" rel="noopener" href="https://wa.me/${wa}">wa.me/${wa}</a></span></div>` : ""}
      <div class="key-value"><span>Address</span><span>${esc(o.Address)}${o.District ? ", " + esc(o.District) : ""}</span></div>
      <div class="quick-actions">
        ${wa ? `<a class="btn small" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(waText(o))}" style="text-decoration:none">${ico("chat")} WhatsApp update</a>` : ""}
        <button class="btn small" data-oact="copyaddr">${ico("copy")} Copy delivery details</button></div></div>
    <div class="drawer-section"><h5>Items</h5>
      ${c.items.map(i => `<div class="order-item"><div><b>${esc(i.name)}</b><small>Qty ${num(i.qty)} × ${money(i.price)} · cost ${money(i.cost)}</small></div><div><b>${money(num(i.price) * num(i.qty))}</b></div></div>`).join("") || '<p class="muted">No item details</p>'}</div>
    <div class="drawer-section"><h5>Money</h5>
      <div class="key-value"><span>Courier (${esc(o.CourierName || "—")})</span><span>${money(o.CourierFee)}</span></div>
      ${num(o.Discount) > 0 ? `<div class="key-value"><span>Voucher ${esc(o.CouponCode)}</span><span class="neg">− ${money(o.Discount)}</span></div>` : ""}
      ${num(o.KokoSurcharge) > 0 ? `<div class="key-value"><span>Koko service charge</span><span>+ ${money(o.KokoSurcharge)}</span></div>` : ""}
      <div class="key-value total"><span>Customer total</span><span>${money(o.Total)}</span></div>
      <div style="height:10px"></div>
      ${c.mode === "declined" ? `<p class="muted">Declined — not counted in income.</p>` : `
        ${c.koko ? `<div class="key-value"><span>Koko fee</span><span class="neg">− ${money(c.koko)}</span></div>` : ""}
        ${c.mode === "normal" ? `<div class="key-value"><span>Revenue received</span><span>${money(c.revenue)}</span></div><div class="key-value"><span>Items cost</span><span class="neg">− ${money(c.itemsCost)}</span></div>` : `<div class="key-value"><span>Failed delivery fee</span><span class="neg">− ${money(c.delivery)}</span></div>`}
        ${c.extra ? `<div class="key-value"><span>Additional cost</span><span class="neg">− ${money(c.extra)}</span></div>` : ""}
        <div class="key-value total"><span>${c.profit < 0 ? "Net loss" : "Net profit"}</span><span class="${c.profit < 0 ? "neg" : "pos"}">${money(c.profit)}</span></div>`}
    </div>
    <div class="drawer-section"><h5>Edit</h5>
      <div class="two-columns">
        <div class="field"><label>Additional cost (LKR)</label><input class="input-box" id="orderExtraCostInput" type="number" min="0" value="${num(o.AdditionalCost)}"></div>
        <div class="field"><label>Tracking number</label><input class="input-box mono" id="orderTrackingInput" maxlength="100" value="${esc(o.TrackingNumber || "")}" placeholder="e.g. KB123456"></div>
      </div>
      <div class="quick-actions" style="align-items:center"><button class="btn primary small" data-oact="savefields">Save changes</button>
        ${tl ? `<a class="btn small" target="_blank" rel="noopener" href="${esc(tl)}" style="text-decoration:none">${ico("truck")} Track parcel</a>` : ""}</div></div>
  </div>
  <div class="drawer-footer"><button class="btn danger small" data-oact="del" style="margin-left:auto">${ico("trash")} Delete</button></div>`;
  drawer.classList.add("on"); drawer.setAttribute("aria-hidden", "false"); $("#darkOverlay").classList.add("on");
  if (keep && prevScroll) $(".drawer-body", drawer).scrollTop = prevScroll;
}

/* ---------- events (only react to their own data-… names, so Items is untouched) ---------- */
document.addEventListener("click", e => {
  const t = e.target, onTab = S.tab === "orders";
  if (!onTab) return;
  const act = t.closest("[data-oact]");
  if (act) {
    const a = act.dataset.oact, o = S.orders.find(x => x.OrderID === S.openId);
    if (!o) return;
    if (a === "del") return removeOrder(o.OrderID);
    if (a === "savefields") return saveOrderFields(o.OrderID, { AdditionalCost: Math.max(0, num($("#orderExtraCostInput").value)), TrackingNumber: $("#orderTrackingInput").value.trim().slice(0, 100) }, "Saved");
    if (a === "copyaddr") {
      const txt = `${o.CustomerName}\n${o.Phone}\n${o.Address}${o.District ? ", " + o.District : ""}\nCOD: ${o.PaymentMethod === "COD" ? money(o.Total) : "Paid"}`;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Copied"), () => toast("Copy blocked by browser", "err")); return;
    }
  }
  const cp = t.closest("[data-copy]");                       // click an order ID = copy it
  if (cp) {
    const id = cp.dataset.copy;
    (navigator.clipboard ? navigator.clipboard.writeText(id) : Promise.reject()).then(() => toast("Copied " + id), () => toast("Copy blocked by browser", "err"));
    return;
  }
  const open = t.closest("[data-open]"); if (open && !t.closest("a, select, input, button")) openOrder(open.dataset.open);
});
document.addEventListener("input", e => {
  if (e.target.id !== "orderSearchInput") return;
  S.oq = e.target.value; fillOrders();
});
document.addEventListener("change", e => {
  const d = e.target.dataset || {};
  if (d.of) { S[d.of] = e.target.value; render(); return }
  if (d.ostatus) { saveOrderFields(d.ostatus, { Status: e.target.value }, "Status updated"); return }      // status drop-down in the Orders table
  if (d.otrack) { saveOrderFields(d.otrack, { TrackingNumber: e.target.value.trim().slice(0, 100) }, "Tracking saved"); return }   // tracking box in the Orders table
  if (d.extra) saveOrderFields(d.extra, { AdditionalCost: Math.max(0, num(e.target.value)) }, "Additional cost saved");
});
