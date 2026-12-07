/* =====================================================================
   Take it Easy.lk — ORDERS page  (stand-alone: orders.html + orders.css + orders.js)
   Your Google Sheet Web App link lives in  ../js/config.js  (shared with the shop, not here).
   What is inside, top to bottom:
     1) helpers      2) Google Sheet (api)      3) state + loading data
     4) menu badge, refresh + auto-refresh      5) login
     6) ORDERS: money rules, filters, table, order panel, click events
   ===================================================================== */
const url = String(window.TIE_API_URL || (typeof API_URL !== "undefined" ? API_URL : "")).trim();   // from ../js/config.js

/* ---------------------------------------------------------------------
   1) HELPERS
   --------------------------------------------------------------------- */
const $ = (s, r = document) => r.querySelector(s);                         // find ONE element
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));   // makes text safe for HTML
const num = v => Number(v) || 0;                                           // any value -> number (blank/text = 0)
const money = n => "LKR " + Math.round(num(n)).toLocaleString("en-US");   // 1500 -> "LKR 1,500"
const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} };
const ssGet = k => { try { return sessionStorage.getItem(k) } catch (e) { return null } };
const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v) } catch (e) {} };

// ico("plus") gives the HTML for the picture resource/svg/plus.svg (hidden if the file is missing)
function ico(name, extraClass) {
  if (extraClass == undefined) extraClass = "";
  return '<img class="icon ' + extraClass + '" src="resource/svg/' + name + '.svg" alt="" onerror="this.style.display=\'none\'">';
}

// TOAST: the little message that pops up at the bottom-right then disappears ("ok" = green, "err" = red).
function toast(msg, type = "ok") {
  const t = document.createElement("div"); t.className = "toast " + type;
  t.innerHTML = ico(type === "ok" ? "check" : "alert") + `<span>${esc(msg)}</span>`;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.style.transition = ".3s"; t.style.opacity = 0; t.style.transform = "translateX(20px)"; setTimeout(() => t.remove(), 300) }, type === "ok" ? 2600 : 5200);
}
// CONFIRM BOX: "Are you sure?" pop-up. await confirmBox(...) -> true (red button) or false (Cancel).
function confirmBox(title, text, okLabel = "Remove") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4><p>${esc(text)}</p><div class="button-row"><button class="btn" data-v="0">Cancel</button><button class="btn danger" data-v="1">${esc(okLabel)}</button></div></div>`;
    d.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b || e.target === d) { d.remove(); res(!!b && b.dataset.v === "1") } });
    document.body.appendChild(d);
  });
}

/* ---------------------------------------------------------------------
   2) GOOGLE SHEET  (browser -> Apps Script -> Sheet)
   api() is THE ONLY PLACE that talks to Google. POST uses "text/plain" so the browser skips the CORS pre-flight check.
   --------------------------------------------------------------------- */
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
   3) STATE + LOADING DATA
   S = the page's MEMORY.  pw = admin password (only while logged in) · orders = all orders from the Sheet
   couriers = courier list (only used to build tracking links) · tab = "orders" (this page has one tab)
   --------------------------------------------------------------------- */
const S = { pw: "", tab: "orders", orders: [], couriers: [], lastSync: null, refreshing: false, timer: null, cBusy: 0, saving: false };

// applyData(): puts what the Sheet returned into memory. A new order has no status = "To be processed".
function applyData(a) {
  S.orders = a.orders || [];
  S.orders.forEach(o => { if (!o.Status || o.Status === "To be processed") o.Status = "To be processed" });
  if (!S.cBusy) S.couriers = a.couriers || [];
}
// loadAll(): first read after login.
async function loadAll() {
  const a = await api({ action: "getAdminAll", password: S.pw });
  applyData(a); S.oKnown = new Set(S.orders.map(o => o.OrderID));
}

// closeDrawer(): closes the slide-in order panel.
function closeDrawer() {
  S.openId = null;
  const dr = $("#drawer"); dr.classList.remove("on", "wide"); dr.setAttribute("aria-hidden", "true"); $("#darkOverlay").classList.remove("on"); return true;
}
$("#darkOverlay").addEventListener("click", () => closeDrawer());
document.addEventListener("keydown", e => { if (e.key === "Escape" && S.openId) closeDrawer() });   // Esc closes the panel

/* ---------------------------------------------------------------------
   4) MENU BADGE + REFRESH + AUTO-REFRESH
   --------------------------------------------------------------------- */
// renderNav(): the number on the Orders menu button = orders "To be processed"
function renderNav() {
  const waiting = S.orders.filter(o => o.Status === "To be processed").length;
  $("#ordersBadge").textContent = waiting;
  $("#ordersBadge").classList.toggle("hidden", waiting === 0);
}
// render(): redraws the orders page + the badge
function render() { fillOrders(); renderNav() }

const REFRESH_MS = 30000;
// The little dot in the sidebar: green = connected, orange blinking = syncing, red = offline.
function setConn(state, msg) {
  $("#connectionDot").className = "dot" + (state === "sync" ? " sync" : state === "err" ? " err" : "");
  $("#connectionText").textContent = msg || (state === "sync" ? "Syncing…" : state === "err" ? "Connection problem" : "Connected to Google Sheet");
}
function markSynced() { S.lastSync = new Date() }
const typingInView = () => { const a = document.activeElement; return !!a && a !== document.body && $("main").contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) };

// syncNow() = ask the Sheet for the latest orders and update the page (skips if a refresh/save is already running).
async function syncNow(manual = false) {
  if (S.refreshing || S.saving || S.cBusy) return;
  S.refreshing = true; setConn("sync");
  const rb = $("#refreshButton"); rb.disabled = true; rb.innerHTML = ico("refresh", "spin") + " Refresh";
  try {
    const a = await api({ action: "getAdminAll", password: S.pw });
    const oldOrders = JSON.stringify(S.orders);
    applyData(a);
    const newOrders = S.orders.filter(o => !S.oKnown.has(o.OrderID)); S.oKnown = new Set(S.orders.map(o => o.OrderID));
    newOrders.forEach(o => S.newIds.add(o.OrderID));
    const ordersChanged = oldOrders !== JSON.stringify(S.orders);   // nothing new = nothing redrawn (no lag)
    if (ordersChanged && !typingInView() && document.activeElement !== $("#orderSearchInput")) {
      const open = S.orders.find(x => x.OrderID === S.openId), oldOpen = JSON.parse(oldOrders).find(x => x.OrderID === S.openId);
      render();
      if (open && JSON.stringify(open) !== JSON.stringify(oldOpen) && !$("#drawer").contains(document.activeElement)) openOrder(S.openId, true);   // redraw the panel only if THIS order changed
    } else renderNav();
    markSynced(); setConn("ok");
    if (newOrders.length) toast(newOrders.length === 1 ? `New order ${newOrders[0].OrderID} from ${newOrders[0].CustomerName}` : `${newOrders.length} new orders arrived`);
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
   5) LOGIN  (the password is checked by Code.gs, it is never stored in this code)
   --------------------------------------------------------------------- */
// Hide the login screen, show the app, draw the orders, start the auto-refresh clock.
function enter() {
  $("#login").classList.add("hidden"); $("#app").classList.remove("hidden");
  $("#logoutButton").innerHTML = ico("out"); markSynced(); setConn("ok"); render(); startTimer();
}
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); const err = $("#loginError"), btn = $("#loginButton"); err.textContent = "";
  if (!url) { err.textContent = "Web App link is missing. Open js/config.js and paste it there."; return }
  S.pw = $("#passwordInput").value; btn.disabled = true; btn.innerHTML = ico("spin", "spin") + " Signing in…";
  try { await loadAll(); ssSet("tie_admin_pw", S.pw); enter() }
  catch (ex) { err.textContent = ex.message }
  finally { btn.disabled = false; btn.textContent = "Sign in" }
});
$("#logoutButton").addEventListener("click", () => { ssSet("tie_admin_pw", null); location.reload() });
(async function resume() {            // stays signed in for this browser tab only (same key as admin.html)
  const pw = ssGet("tie_admin_pw"); if (!pw || !url) return;
  S.pw = pw; try { await loadAll(); enter() } catch (e) { ssSet("tie_admin_pw", null) }
})();

/* 
    ORDERS  —  sheet tab: Orders  (rows are created by the shop)
    */


const STATUSES = ["To be processed", "Order Accept", "Ready", "Hand over to courier", "Delivered", "Delivery Failed", "Declined"];
const SCOL = { "Declined": "var(--s-declined)", "To be processed": "var(--s-placed)", "Order Accept": "var(--s-accept)", "Ready": "var(--s-ready)", "Hand over to courier": "var(--s-hand)", "Delivered": "var(--s-delivered)", "Delivery Failed": "var(--s-failed)" };
Object.assign(S, { oq: "", oPay: "All", oCourier: "All", oSort: "new", openId: null, newIds: new Set(), oKnown: new Set() });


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
//  cuntry code and phone

const toWhatsapp = n => { let d = String(n || "").replace(/\D/g, "");
   if (!d) return "";
    if (d.startsWith("00")) d = d.slice(2); 
    if (d.startsWith("0")) d = "94" + d.slice(1);
    else if (d.length === 9) d = "94" + d;
    return d.length >= 9 ? d : "" };


// date text 
const parseDate = s => { const d = new Date(String(s || "").replace(" ", "T"));
   return isNaN(d) ? null : d };

//  "YYYY-MM-DD"
const dayKey = s => String(s || "").slice(0, 10);

// order date 
const fmtDate = s => { const d = parseDate(s);
   return d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : esc(s) 
    };

// how long ago 
const ago = s => { const d = parseDate(s);
   if (!d) return ""; 
   const m = Math.round((Date.now() - d) / 60000);
   if (m < 1) return "just now";
   if (m < 60) return m + "m ago"; if (m < 1440) return Math.round(m / 60) + "h ago"; 
   return Math.round(m / 1440) + "d ago" };



const statusForSheet = st => st === "To be processed" ? "" : st;

async function saveOrderFields(orderId, fields, okMsg = "Order updated") {

  const o = S.orders.find(x => x.OrderID === orderId); if (!o) return false;
  S.cBusy++;
  try {
    const send = Object.assign({}, fields);
     if (send.Status !== undefined) send.Status = statusForSheet(send.Status);

    await api({ action: "updateOrder", password: S.pw, orderId, fields: send });
    Object.assign(o, fields); markSynced();

    if (okMsg) toast(okMsg);
    return true;
  } catch (e) { toast(e.message, "err"); return false }
  finally { S.cBusy--; render(); if (S.openId === orderId) openOrder(orderId, true) }
}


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


//  fill the order page
function fillOrders() {
 
  const names = [...new Set(S.orders.map(o => o.CourierName).filter(Boolean))];

  if (!names.includes(S.oCourier)) S.oCourier = "All";
  let options = '<option value="All">All couriers</option>';

  names.forEach(n => { options += `<option>${esc(n)}</option>` });
  $("#orderCourierSelect").innerHTML = options;
  $("#orderCourierSelect").value = S.oCourier;


  //  order rows ===========================================================|
  const list = oFiltered();
  let rows = "";

  list.forEach(o => {

    const c = costs(o);
    const pay = o.PaymentMethod || "COD";
    const nItems = c.items.reduce((sum, i) => sum + num(i.qty), 0);
    const isNew = S.newIds.has(o.OrderID);

   
    rows += `
      <tr class="order-table-row ${isNew ? "new" : ""}" data-open="${esc(o.OrderID)}">
          <td class="mono"><b><span data-copy="${esc(o.OrderID)}" title="Click to copy">${esc(o.OrderID)}</span></b> ${isNew ? '<span class="tag new">New</span>' : ""}</td>
          <td>${esc(o.CustomerName)}</td>
          <td>${fmtDate(o.Date)}</td>
          <td>${esc(o.District || o.Address)}</td>
          <td>${nItems}</td>
          <td>${esc(o.CourierName || "—")}</td>
          <td>${esc(pay)}</td>
          <td><b>${money(o.Total)}</b></td>
    </tr>`;
  });

  $("#orderList").innerHTML = rows;

  
  $("#ordersEmptyMessage").classList.toggle("hidden", list.length > 0);
  $("#ordersEmptyTitle").textContent = S.orders.length ? "No orders match" : "No orders yet";
  $("#ordersEmptyText").textContent = S.orders.length ? "Try clearing the search or filters." : "New orders from your shop will appear here.";
  const countLine = $("#orderCountLine"); if (countLine) countLine.textContent = list.length + " of " + S.orders.length + " orders shown";   // (the count line is optional in orders.html)
}


/*  order panel (slides in from the right)  */

function trackLink(o) {
  if (!o.TrackingNumber) return "";
  const c = S.couriers.find(x => x.Name === o.CourierName);
  return c && c.TrackingURL ? c.TrackingURL + encodeURIComponent(o.TrackingNumber) : "";
}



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


function openOrder(id, keep = false) {
  const o = S.orders.find(x => x.OrderID === id); if (!o) return closeDrawer(true);

  S.openId = id; S.newIds.delete(id);

  const c = costs(o), wa = hatsapp(o.WhatsApp || o.Phone), tl = trackLink(o);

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
      <div class="key-value"><span>Address</span><span>${esc(o.Address)}${o.District ? ", " + esc(o.District) : ""}</span></div></div>
    <div class="drawer-section"><h5>Items</h5>
      ${c.items.map(i => `<div class="order-item"><div><b>${esc(i.name)}</b><small>Qty ${num(i.qty)} × ${money(i.price)} · cost ${money(i.cost)}</small></div><div><b>${money(num(i.price) * num(i.qty))}</b></div></div>`).join("") || '<p class="muted">No item details</p>'}</div>
    <div class="drawer-section"><h5>Money</h5>
      <div class="key-value"><span>Courier (${esc(o.CourierName || "—")})</span><span>${money(o.CourierFee)}</span></div>
      ${num(o.Discount) > 0 ? `<div class="key-value"><span>Voucher ${esc(o.CouponCode)}</span><span class="neg">− ${money(o.Discount)}</span></div>` : ""}
      <div class="key-value total"><span>Customer total</span><span>${money(o.Total)}</span></div>
      ${num(o.KokoSurcharge) > 0 ? `<div class="key-value"><span>Koko service charge</span><span>+ ${money(o.KokoSurcharge)}</span></div>` : ""}
      <div style="height:10px"></div>
      ${c.mode === "declined" ? `<p class="muted">Declined — not counted in income.</p>` : `
        ${c.mode === "normal" ? `<div class="key-value"><span>Revenue received</span><span>${money(c.revenue)}</span></div><div class="key-value"><span>Items cost</span><span class="neg">− ${money(c.itemsCost)}</span></div>` : `<div class="key-value"><span>Failed delivery fee</span><span class="neg">− ${money(c.delivery)}</span></div>`}
        ${c.koko ? `<div class="key-value"><span>Koko fee</span><span class="neg">− ${money(c.koko)}</span></div>` : ""}
        ${c.extra ? `<div class="key-value"><span>Additional cost</span><span class="neg">− ${money(c.extra)}</span></div>` : ""}
        <div class="key-value total"><span>${c.profit < 0 ? "Net loss" : "Net profit"}</span><span class="${c.profit < 0 ? "neg" : "pos"}">${money(c.profit)}</span></div>`}
    </div>
  </div>
  <div class="drawer-footer"><button class="btn danger small" data-oact="del" style="margin-left:auto">${ico("trash")} Delete</button></div>`;
  drawer.classList.add("on"); drawer.setAttribute("aria-hidden", "false"); $("#darkOverlay").classList.add("on");
  if (keep && prevScroll) $(".drawer-body", drawer).scrollTop = prevScroll;
}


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
  const cp = t.closest("[data-copy]");                       // click order ID = copy it
  if (cp) {
    const id = cp.dataset.copy;
    (navigator.clipboard ? navigator.clipboard.writeText(id) : Promise.reject()).then(() => toast("Copied " + id), () => toast("Copy blocked by browser", "err"));
    return;
  }
  const open = t.closest("[data-open]"); if (open && !t.closest("a")) openOrder(open.dataset.open);
});
document.addEventListener("input", e => {
  if (e.target.id !== "orderSearchInput") return;
  S.oq = e.target.value; fillOrders();
});
document.addEventListener("change", e => {
  const d = e.target.dataset || {};
  if (d.of) { S[d.of] = e.target.value; render(); return }
  if (d.extra) saveOrderFields(d.extra, { AdditionalCost: Math.max(0, num(e.target.value)) }, "Additional cost saved");
});
