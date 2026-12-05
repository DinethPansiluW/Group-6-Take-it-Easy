// =====================================================================
//  checkout.js - Cart + Checkout drawer (slides in from the right)
//  Reads the cart from localStorage "tie_cart" (added by the shop page).
//  Steps: 1) Cart -> 2) Delivery & Payment -> 3) Your details -> Success
//  Server calls: getAll, checkCoupon, addOrder (server re-checks all prices)
//  Cart line: { cartKey, id, name, variant, price, cost, weight, image, stock, qty }
// =====================================================================
(function () {
"use strict";
// localStorage key (same key the shop page uses)
const CART_KEY = "tie_cart";
// [value, label] of each payment option
const PAY_METHODS = [
  ["COD", "Cash on Delivery (COD)"],
  ["Bank Transfer", "Bank Transfer"],
  ["Koko", "Koko (pay later)"]
];

// ---- State ----
let cart = [];
let data = { items: [], areas: [], couriers: [], courierPrices: [], config: [] };
let dataReady = false;        // true after server data loaded
let step = "cart";            // cart | delivery | details | success
let appliedCoupon = null;     // { Code, Type, Value, MinOrder, AppliesTo }
let selectedCourier = null;   // { name, fee }
let selectedPay = "COD";      // COD | Bank Transfer | Koko
let placing = false;          // true while the order is being sent

// Short helper: get element by id
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------------
//  Drawer markup (home page ekata inject karanawa)
// ---------------------------------------------------------------------
const DRAWER_HTML = `<div id="coOverlay" class="co-overlay" data-action="close"></div>
<aside id="coDrawer" class="co-drawer" role="dialog" aria-modal="true" aria-label="Cart and checkout" aria-hidden="true">
  <div class="co-drawer-head">
    <strong><i class="fa-solid fa-cart-shopping"></i> Cart &amp; Checkout</strong>
    <button type="button" class="co-close" data-action="close" aria-label="Close">&times;</button>
  </div>
  <div id="coBody" class="co-drawer-body">
<ol class="stepper" id="stepper">
      <li data-step="cart"><span>1</span> Cart</li>
      <li data-step="delivery"><span>2</span> Delivery &amp; Payment</li>
      <li data-step="details"><span>3</span> Your details</li>
    </ol>

    <div id="notice" class="notice hidden"></div>
    
    <!-- EMPTY CART -->
    <section id="emptyState" class="card empty hidden">
      <i class="fa-solid fa-cart-shopping"></i>
      <h2>Your cart is empty</h2>
      <p class="muted-text">Add some products and come back here to checkout.</p>
      <button class="btn btn-primary" data-action="close">Browse products</button>
    </section>

    <div id="layout" class="co-layout hidden">
      <div class="co-left">

        <!-- STEP 1: CART -->
        <section id="stepCart" class="card step hidden">
          <h2><i class="fa-solid fa-cart-shopping"></i> Your shopping cart</h2>
          <div id="cartList"></div>
          <div class="step-actions">
            <button class="btn btn-ghost" data-action="close">Add more items</button>
            <button class="btn btn-primary" data-action="to-delivery">Continue <i class="fa-solid fa-arrow-right"></i></button>
          </div>
        </section>

        <!-- STEP 2: DELIVERY + PAYMENT -->
        <section id="stepDelivery" class="card step hidden">
          <h2><i class="fa-solid fa-truck"></i> Delivery &amp; payment</h2>
          <p class="confirm-note"><i class="fa-solid fa-circle-info"></i> Every order is confirmed by call or WhatsApp before it ships.</p>

          <label class="field-label" for="areaSelect">Delivery area / district</label>
          <select id="areaSelect" class="input"></select>

          <label class="field-label">Courier company</label>
          <div id="courierList"><p class="muted-text">Please select an area first.</p></div>

          <label class="field-label">Payment method</label>
          <div id="payList" class="pay-list"></div>
          <p id="kokoNote" class="koko-note hidden"></p>

          <div class="step-actions">
            <button class="btn btn-ghost" data-action="to-cart"><i class="fa-solid fa-arrow-left"></i> Back</button>
            <button class="btn btn-primary" data-action="to-details">Continue <i class="fa-solid fa-arrow-right"></i></button>
          </div>
        </section>

        <!-- STEP 3: PERSONAL DETAILS -->
        <section id="stepDetails" class="card step hidden">
          <h2><i class="fa-solid fa-user"></i> Your details</h2>

          <label class="field-label" for="custName">Full name</label>
          <input id="custName" class="input" type="text" autocomplete="name" maxlength="120" placeholder="e.g. Nimal Perera" />

          <label class="field-label" for="custPhone">Phone / WhatsApp number</label>
          <input id="custPhone" class="input" type="tel" autocomplete="tel" maxlength="20" placeholder="07X XXX XXXX" />

          <label class="field-label" for="custAddress">Delivery address</label>
          <textarea id="custAddress" class="input" rows="3" maxlength="400" placeholder="House no, street, city"></textarea>

          <div id="reviewBox" class="review"></div>
          <p id="formError" class="form-error hidden"></p>

          <div class="step-actions">
            <button class="btn btn-ghost" data-action="to-delivery"><i class="fa-solid fa-arrow-left"></i> Back</button>
            <button id="placeBtn" class="btn btn-primary" data-action="place-order"><i class="fa-solid fa-lock"></i> Place order</button>
          </div>
        </section>

        <!-- SUCCESS -->
        <section id="stepSuccess" class="card step hidden">
          <div class="success-head">
            <i class="fa-solid fa-circle-check"></i>
            <h2>Order received!</h2>
            <p class="muted-text">Thank you. We have your details and will confirm by call or WhatsApp soon.</p>
          </div>
          <div class="order-id-box">
            <span class="muted-text">Your Order ID</span>
            <strong id="successOrderId"></strong>
            <button id="copyIdBtn" class="btn btn-ghost btn-sm" data-action="copy-id"><i class="fa-regular fa-copy"></i> Copy</button>
          </div>
          <p class="muted-text">Please send your order details to us on WhatsApp (<span id="successSeller"></span>) so we can confirm it faster.</p>
          <textarea id="orderMessage" class="input" rows="9" readonly></textarea>
          <div class="step-actions">
            <button id="copyMsgBtn" class="btn btn-ghost" data-action="copy-msg"><i class="fa-regular fa-copy"></i> Copy message</button>
            <a id="openWaBtn" class="btn btn-primary" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> Send on WhatsApp</a>
          </div>
          <button class="btn btn-ghost back-home" data-action="close">Back to shop</button>
        </section>
      </div>

      <!-- ORDER SUMMARY (always visible) -->
      <aside id="summary" class="card summary">
        <h3>Order summary</h3>
        <div id="summaryLines" class="summary-lines"></div>

        <div class="coupon-box">
          <div class="coupon-row">
            <input id="couponInput" class="input" type="text" placeholder="Voucher code" maxlength="40" />
            <button id="couponBtn" class="btn btn-ghost btn-sm" data-action="apply-coupon">Apply</button>
          </div>
          <p id="couponMsg" class="coupon-msg"></p>
        </div>

        <div class="sum-row"><span>Items total</span><span id="sumItems">LKR 0</span></div>
        <div class="sum-row"><span>Courier fee</span><span id="sumFee">-</span></div>
        <div class="sum-row hidden" id="sumDiscRow"><span>Voucher discount</span><span id="sumDisc" class="neg">- LKR 0</span></div>
        <div class="sum-row hidden" id="sumKokoRow"><span id="sumKokoLabel">Koko service charge</span><span id="sumKoko">LKR 0</span></div>
        <div class="sum-row total"><span>Total</span><span id="sumTotal">LKR 0</span></div>
        <p class="muted-text" id="sumWeight"></p>
      </aside>
    </div>
    </div>
</aside>`;
// Add the drawer to the page and grab its main parts
document.body.insertAdjacentHTML("beforeend", DRAWER_HTML);
const drawerEl = $("coDrawer"), overlayEl = $("coOverlay"), bodyEl = $("coBody");
// Small utilities: scroll to top, money format, lowercase, HTML-escape
const scrollTop = () => bodyEl.scrollTo({ top: 0, behavior: "smooth" });
const money = n => "LKR " + (Number(n) || 0).toLocaleString("en-US");
const lower = s => String(s == null ? "" : s).trim().toLowerCase();
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

// ---------------------------------------------------------------------
//  Small helpers (price / images) -- Code.gs eke salePrice_ ekatama samana
// ---------------------------------------------------------------------
// Placeholder image when a product photo is missing
function sampleImg() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#d3ebe6"/><text x="100" y="125" font-size="80" text-anchor="middle">📦</text></svg>';
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
// Resize Google Drive images, otherwise use the url as is
function displayImageUrl(url, width) {
  const v = String(url || "").trim();
  if (!v) return sampleImg();
  if (/^https?:\/\/lh[0-9]+\.googleusercontent\.com\/d\//i.test(v)) return v.replace(/=w[0-9]+(?:-h[0-9]+)?(?:-[a-z0-9-]+)?$/i, "") + "=w" + (width || 200);
  return v;
}
// Today's date in Sri Lanka time (YYYY-MM-DD)
function tieToday() {
  try { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}
// Is the discount running today? (start/end dates)
function discountOpen(item) {
  const t = tieToday();
  const s = String(item.DiscountStart || "").slice(0, 10), e = String(item.DiscountEnd || "").slice(0, 10);
  return (!s || t >= s) && (!e || t <= e);
}
// Discount price if valid, else normal price
function salePrice(item, base, disc) {
  base = Number(base) || 0; disc = Number(disc) || 0;
  return (disc > 0 && disc < base && discountOpen(item)) ? disc : base;
}
// Variants of an item as an array
function variantsOf(item) {
  try { return typeof item.SubVariants === "string" ? JSON.parse(item.SubVariants || "[]") : (item.SubVariants || []); } catch (e) { return []; }
}
// Read a setting from the server config
function configValue(key, fallback) {
  const row = (data.config || []).find(c => c.Key === key);
  return row && row.Value !== "" && row.Value != null ? row.Value : fallback;
}
// Same as above but as a number
function configNumber(key, fallback) {
  const v = configValue(key, null);
  return v !== null && !isNaN(Number(v)) ? Number(v) : fallback;
}

// ---------------------------------------------------------------------
//  Cart storage
// ---------------------------------------------------------------------
// Read cart from localStorage
function loadCart() {
  let raw = [];
  try { raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch (e) { raw = []; }
  cart = (Array.isArray(raw) ? raw : []).filter(l => l && l.id != null && Number(l.qty) > 0);
}
// Save cart and tell the shop page to update its badge
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
  window.dispatchEvent(new CustomEvent("tie-cart-changed"));     // home.js eke badge / cart eka sync karanna
}

// Server eken aapu aluth data walata cart eka adala karanawa (mila wenas wela / stock iwara wela nam)
// Re-check cart against fresh server data (price, stock, removed items); returns notices
function reconcileCart() {
  const notes = [];
  cart = cart.filter(line => {
    const label = line.name + (line.variant ? ` (${line.variant})` : "");
    const item = data.items.find(i => String(i.ID) === String(line.id));
    if (!item) { notes.push(`${label} is no longer available and was removed from your cart.`); return false; }

    const vs = variantsOf(item);
    let price = salePrice(item, item.Price, item.DiscountPrice);
    let weight = Number(item.Weight_g) || 350;
    let stock = Math.max(0, Math.floor(Number(item.Stock) || 0));
    let image = item.ImageURL || (item.Images && item.Images[0]) || line.image || "";
    if (vs.length) {
      const v = vs.find(x => String(x.name) === String(line.variant));
      if (!v) { notes.push(`${label} is no longer available and was removed from your cart.`); return false; }
      price = salePrice(item, v.price, v.dprice);
      weight = Number(v.weight) || weight;
      stock = Math.max(0, Math.floor(Number(v.qty) || 0));
      if (v.image) image = v.image;
    }
    if (stock <= 0) { notes.push(`${label} is out of stock and was removed from your cart.`); return false; }
    if (Number(line.price) !== price) notes.push(`Price of ${label} is now ${money(price)}.`);
    if (Number(line.qty) > stock) { notes.push(`${label}: only ${stock} in stock, quantity reduced.`); line.qty = stock; }
    Object.assign(line, { name: item.Name, price, weight, image, stock });
    return true;
  });
  saveCart();
  return notes;
}

// Show (or hide) the yellow warning box
function showNotice(lines) {
  const box = $("notice");
  if (!lines || !lines.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.innerHTML = lines.map(l => `<div>⚠ ${esc(l)}</div>`).join("");
  box.classList.remove("hidden");
}

// ---------------------------------------------------------------------
//  Totals  (app.js / Code.gs eke couponDiscount + computeCharges walatama samanai)
// ---------------------------------------------------------------------
// Totals: items, weight, payment label
const itemsTotal = () => cart.reduce((s, l) => s + (Number(l.price) || 0) * (Number(l.qty) || 0), 0);
const cartWeight = () => cart.reduce((s, l) => s + (Number(l.weight) || 350) * (Number(l.qty) || 0), 0);
const payLabel = m => (PAY_METHODS.find(p => p[0] === m) || [m, m])[1];

// Voucher discount; returns { discount, reason } (reason = why it cannot be used)
function couponDiscount(c, items, fee, pay) {
  if (!c) return { discount: 0, reason: "" };
  if (c.Status && c.Status !== "Active") return { discount: 0, reason: "This voucher is not active." };
  const min = Number(c.MinOrder) || 0;
  if (items < min) return { discount: 0, reason: `Minimum order of ${money(min)} is needed for this voucher.` };
  const applies = c.AppliesTo || "All";
  if (applies !== "All" && applies !== pay) return { discount: 0, reason: `This voucher is valid only when you pay with ${payLabel(applies)}.` };
  let d = 0;
  if (c.Type === "percentage") d = Math.round(items * Number(c.Value) / 100);
  else if (c.Type === "fixed") d = Math.min(Number(c.Value) || 0, items);
  else if (c.Type === "free_delivery") d = fee;
  else if (c.Type === "delivery_discount") d = Math.min(Number(c.Value) || 0, fee);
  return { discount: Math.max(0, Math.min(d, items + fee)), reason: "" };
}

// Final numbers: items, courier fee, discount, Koko charge, total
function charges() {
  const items = itemsTotal();
  const fee = selectedCourier ? Number(selectedCourier.fee) || 0 : 0;
  const cd = couponDiscount(appliedCoupon, items, fee, selectedPay);
  const base = items + fee - cd.discount;
  const pct = configNumber("KOKO_SURCHARGE_PERCENT", 14);
  const surcharge = selectedPay === "Koko" ? Math.round(base * pct / 100) : 0;
  return { items, fee, discount: cd.discount, reason: cd.reason, surcharge, pct, total: base + surcharge };
}

// ---------------------------------------------------------------------
//  Rendering
// ---------------------------------------------------------------------
// Show the current step and update stepper + summary
function render() {
  const empty = cart.length === 0 && step !== "success";
  $("emptyState").classList.toggle("hidden", !empty);
  $("layout").classList.toggle("hidden", empty);
  $("stepper").classList.toggle("hidden", empty || step === "success");
  if (empty) return;

  ["cart", "delivery", "details", "success"].forEach(s => {
    const el = $("step" + s[0].toUpperCase() + s.slice(1));
    if (el) el.classList.toggle("hidden", s !== step);
  });
  const order = ["cart", "delivery", "details"];
  document.querySelectorAll("#stepper li").forEach(li => {
    const i = order.indexOf(li.dataset.step), cur = order.indexOf(step);
    li.classList.toggle("active", i === cur);
    li.classList.toggle("done", i < cur);
  });

  if (step === "cart") renderCartList();
  if (step === "delivery") renderDelivery();
  if (step === "details") renderReview();
  renderSummary();
}

// Step 1: cart rows
function renderCartList() {
  $("cartList").innerHTML = cart.map((l, idx) => `
    <div class="cart-row">
      <img class="cart-thumb" src="${esc(displayImageUrl(l.image, 160))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${sampleImg()}'" />
      <div class="cart-meta">
        <strong>${esc(l.name)}</strong>
        ${l.variant ? `<span class="cart-chip">${esc(l.variant)}</span>` : ""}
        <div class="muted-text">${money(l.price)} each &middot; ${Number(l.weight) || 350}g</div>
        <button type="button" class="cart-remove" data-action="remove" data-idx="${idx}"><i class="fa-regular fa-trash-can"></i> Remove</button>
      </div>
      <div class="qty-controls">
        <button type="button" class="qty-btn" data-action="qty" data-idx="${idx}" data-d="-1" aria-label="Less">-</button>
        <strong>${l.qty}</strong>
        <button type="button" class="qty-btn" data-action="qty" data-idx="${idx}" data-d="1" aria-label="More" ${Number(l.qty) >= Number(l.stock || 0) && l.stock ? "disabled" : ""}>+</button>
      </div>
      <div class="line-total">${money(Number(l.price) * Number(l.qty))}</div>
    </div>`).join("");
}

// Step 2: area list, payment methods, Koko note
function renderDelivery() {
  // area dropdown (rebuild only once)
  const sel = $("areaSelect");
  if (!sel.dataset.ready) {
    const areas = (data.areas || []).filter(a => a.Active !== false)
      .sort((a, b) => (Number(a.Position) || 99) - (Number(b.Position) || 99));
    sel.innerHTML = `<option value="">-- Choose area / district --</option>` +
      areas.map(a => `<option value="${esc(a.Name)}">${esc(a.Name)}</option>`).join("");
    sel.dataset.ready = "1";
  }
  // payment methods
  $("payList").innerHTML = PAY_METHODS.map(([v, label]) => `
    <label class="opt-card ${selectedPay === v ? "selected" : ""}">
      <input type="radio" name="pay" value="${esc(v)}" ${selectedPay === v ? "checked" : ""} />
      <span class="grow">${esc(label)}</span>
    </label>`).join("");
  const koko = $("kokoNote");
  koko.classList.toggle("hidden", selectedPay !== "Koko");
  koko.textContent = `Koko adds a ${configNumber("KOKO_SURCHARGE_PERCENT", 14)}% service charge to your total. You will see it before you confirm.`;
  renderCouriers();
}

// Couriers that deliver to the chosen area, with fee by weight (+COD fee)
function courierOptions() {
  const area = $("areaSelect").value;
  if (!area) return [];
  const known = new Set((data.couriers || []).map(c => lower(c.Name)));
  const w = cartWeight();
  return (data.courierPrices || [])
    .filter(p => p.AreaName === area && Number(p.Price1Kg) > 0 && known.has(lower(p.CourierName)))
    .map(p => {
      const c = (data.couriers || []).find(x => lower(x.Name) === lower(p.CourierName)) || {};
      const addKg = Number(c.AdditionalCostKg) || 100;
      const cod = selectedPay === "COD" ? (Number(c.COD_Fee) || 0) : 0;
      const extraKg = w > 1000 ? Math.ceil((w - 1000) / 1000) : 0;
      return { name: p.CourierName, fee: Number(p.Price1Kg) + extraKg * addKg + cod };
    });
}

// Show courier list, keep the old choice if still valid
function renderCouriers() {
  const box = $("courierList");
  const area = $("areaSelect").value;
  if (!area) { selectedCourier = null; box.innerHTML = `<p class="muted-text">Please select an area first.</p>`; return; }
  const opts = courierOptions();
  if (!opts.length) {
    selectedCourier = null;
    box.innerHTML = `<p class="muted-text" style="color:#b91c1c;">Sorry, no courier company delivers to ${esc(area)} right now. Please choose another area.</p>`;
    return;
  }
  // payment / weight wenas unoth fee eka update karala, kalin select karapu courier eka thiyanawa nam eka thiyaganna
  const keep = selectedCourier && opts.find(o => lower(o.name) === lower(selectedCourier.name));
  selectedCourier = keep ? { name: keep.name, fee: keep.fee } : null;
  box.innerHTML = opts.map((o, i) => `
    <label class="opt-card ${selectedCourier && lower(selectedCourier.name) === lower(o.name) ? "selected" : ""}">
      <input type="radio" name="courier" value="${i}" ${selectedCourier && lower(selectedCourier.name) === lower(o.name) ? "checked" : ""} />
      <span class="grow">${esc(o.name)}</span>
      <span class="fee">${money(o.fee)}</span>
    </label>`).join("");
}

// Order summary box (right side / bottom)
function renderSummary() {
  const ch = charges();
  $("summaryLines").innerHTML = cart.map(l =>
    `<div class="sum-line"><span>${esc(l.name)}${l.variant ? " (" + esc(l.variant) + ")" : ""} x${l.qty}</span><span>${money(Number(l.price) * Number(l.qty))}</span></div>`).join("");
  $("sumItems").textContent = money(ch.items);
  $("sumFee").textContent = selectedCourier ? money(ch.fee) : "-";
  $("sumDiscRow").classList.toggle("hidden", !(ch.discount > 0));
  $("sumDisc").textContent = "- " + money(ch.discount);
  $("sumKokoRow").classList.toggle("hidden", selectedPay !== "Koko" || step === "cart");
  $("sumKokoLabel").textContent = `Koko service charge (${ch.pct}%)`;
  $("sumKoko").textContent = money(ch.surcharge);
  $("sumTotal").textContent = money(selectedPay === "Koko" && step === "cart" ? ch.total - ch.surcharge : ch.total);
  $("sumWeight").textContent = `Total weight: ${cartWeight()} g`;
  renderCouponMessage(ch);
}

// Voucher message (cls: ok / err / warn)
function setCouponMsg(text, cls) {
  const m = $("couponMsg");
  m.textContent = text || "";
  m.className = "coupon-msg " + (cls || "");
}
// Pick the right voucher message for the current state
function renderCouponMessage(ch) {
  if (!appliedCoupon) return setCouponMsg("");
  const c = appliedCoupon, applies = c.AppliesTo || "All";
  if (applies !== "All" && applies !== selectedPay && ch.items >= (Number(c.MinOrder) || 0)) {
    return setCouponMsg(`Voucher ${c.Code} saved. It applies when you choose ${payLabel(applies)}.`, "warn");
  }
  if (ch.reason) return setCouponMsg(ch.reason, "err");
  if (c.Type === "free_delivery" || c.Type === "delivery_discount") {
    return setCouponMsg(selectedCourier ? `Voucher ${c.Code} applied: - ${money(ch.discount)}` : `Voucher ${c.Code} saved. The delivery discount shows once you pick a courier.`, selectedCourier ? "ok" : "warn");
  }
  setCouponMsg(`Voucher ${c.Code} applied: - ${money(ch.discount)}`, "ok");
}

// Step 3: small review of area, courier, payment, total
function renderReview() {
  const ch = charges();
  const area = $("areaSelect").value;
  $("reviewBox").innerHTML = `
    <div><span>Deliver to</span><strong>${esc(area)}</strong></div>
    <div><span>Courier</span><strong>${esc(selectedCourier ? selectedCourier.name : "-")} (${money(ch.fee)})</strong></div>
    <div><span>Payment</span><strong>${esc(payLabel(selectedPay))}</strong></div>
    <div><span>Total to pay</span><strong>${money(ch.total)}</strong></div>
    <div class="muted-text"><span>The final total is confirmed by our server when you place the order.</span></div>`;
}

// ---------------------------------------------------------------------
//  Step navigation
// ---------------------------------------------------------------------
// Move to a step
function goStep(s) {
  step = s;
  $("formError").classList.add("hidden");
  render();
  scrollTop();
}

// Stop if server data has not loaded
function requireData() {
  if (dataReady) return true;
  showNotice(["Could not load delivery data yet. Please check your internet and refresh the page."]);
  return false;
}

// Cart -> Delivery (re-check cart first)
function toDelivery() {
  if (!requireData()) return;
  const notes = reconcileCart();
  showNotice(notes);
  if (!cart.length) return render();
  if (notes.length && step === "cart") { renderCartList(); renderSummary(); return; }   // customer ta wenas kam balanna iduru denawa
  goStep("delivery");
}

// Delivery -> Details (area, courier, voucher must be OK)
function toDetails() {
  if (!$("areaSelect").value) return showNotice(["Please select your delivery area."]);
  if (!selectedCourier) return showNotice(["Please select a courier company."]);
  const ch = charges();
  if (appliedCoupon && ch.reason && !/valid only when you pay/.test(ch.reason)) {
    return showNotice(["Your voucher cannot be used: " + ch.reason]);
  }
  showNotice([]);
  goStep("details");
}

// ---------------------------------------------------------------------
//  Cart actions
// ---------------------------------------------------------------------
// + / - quantity (limited by stock)
function changeQty(idx, d) {
  const l = cart[idx];
  if (!l) return;
  const next = Number(l.qty) + d;
  if (d > 0 && l.stock && next > l.stock) return showNotice([`Only ${l.stock} item(s) available in stock.`]);
  if (next <= 0) cart.splice(idx, 1); else l.qty = next;
  saveCart();
  selectedCourier = null;      // weight wenas wenawa -> courier fee eka aye ganna one
  showNotice([]);
  render();
}
// Remove one cart row
function removeLine(idx) {
  cart.splice(idx, 1);
  saveCart();
  selectedCourier = null;
  render();
}

// ---------------------------------------------------------------------
//  Voucher
// ---------------------------------------------------------------------
// Check voucher code with the server
async function applyCoupon() {
  const code = ($("couponInput").value || "").trim().toUpperCase();
  if (!code) { appliedCoupon = null; return renderSummary(); }
  const btn = $("couponBtn");
  btn.disabled = true;
  try {
    const res = await TIE_API.post({ action: "checkCoupon", code });
    appliedCoupon = res.coupon;
  } catch (e) {
    appliedCoupon = null;
    renderSummary();
    setCouponMsg(e.message, "err");
    btn.disabled = false;
    return;
  }
  btn.disabled = false;
  renderSummary();
}

// ---------------------------------------------------------------------
//  Place order
// ---------------------------------------------------------------------
// Sri Lankan phone number check
function validPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  return (d.length === 10 && d[0] === "0") || (d.length === 11 && d.startsWith("94")) || d.length === 9;
}
// Red error text under the form
function formError(msg) {
  const e = $("formError");
  e.textContent = msg;
  e.classList.remove("hidden");
}

// Validate -> re-check cart -> send order to server
async function placeOrder() {
  if (placing) return;
  const name = $("custName").value.trim();
  const phone = $("custPhone").value.trim();
  const address = $("custAddress").value.trim();
  if (!name || !phone || !address) return formError("Please fill in your name, phone number and address.");
  if (!validPhone(phone)) return formError("Please enter a valid phone number (e.g. 0771234567).");
  if (!selectedCourier) { goStep("delivery"); return showNotice(["Please select a courier company."]); }

  const notes = reconcileCart();                // last-minute stock / price check
  if (notes.length || !cart.length) { showNotice(notes); goStep("cart"); return; }

  const ch = charges();
  if (appliedCoupon && ch.reason) return formError("Your voucher cannot be used: " + ch.reason);

  const order = {
    OrderID: "TIE-" + Math.floor(100000 + Math.random() * 900000),
    CustomerName: name, Phone: phone, WhatsApp: phone, Address: address,
    District: $("areaSelect").value,
    PaymentMethod: selectedPay,
    ItemsJSON: JSON.stringify(cart.map(l => ({ id: l.id, name: l.name, variant: l.variant || "", qty: l.qty, price: l.price, cost: 0 }))),
    CourierName: selectedCourier.name,
    CourierFee: selectedCourier.fee,
    CouponCode: ch.discount > 0 && appliedCoupon ? appliedCoupon.Code : ""
  };

  placing = true;
  const btn = $("placeBtn"), old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Placing your order...';
  let saved;
  try {
    saved = (await TIE_API.post({ action: "addOrder", order })).order;
  } catch (e) {
    formError("Sorry, we could not place your order. " + e.message);
    placing = false; btn.disabled = false; btn.innerHTML = old;
    return;
  }
  placing = false; btn.disabled = false; btn.innerHTML = old;
  showSuccess(saved);
}

// Success screen: Order ID + WhatsApp message; clears the cart
function showSuccess(o) {
  let lines = [];
  try { lines = JSON.parse(o.ItemsJSON); } catch (e) {}
  const itemsSum = lines.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
  const wa = String(configValue("WHATSAPP_NUMBER", "94771037673")).replace(/\D/g, "");

  const msg =
`NEW ORDER
Order ID: ${o.OrderID}
Date: ${o.Date}

Customer Details
Name: ${o.CustomerName}
Phone / WhatsApp: ${o.Phone}
Address: ${o.Address}
District: ${o.District}

Items
${lines.map((i, n) => `${n + 1}. ${i.name} x${i.qty} - ${money(Number(i.price) * Number(i.qty))}`).join("\n")}

Payment: ${o.PaymentMethod}
Courier: ${o.CourierName}
Items Total: ${money(itemsSum)}${Number(o.Discount) > 0 ? `\nVoucher (${o.CouponCode}): - ${money(o.Discount)}` : ""}
Courier Fee: ${money(o.CourierFee)}${Number(o.KokoSurcharge) > 0 ? `\nKoko Service Charge: ${money(o.KokoSurcharge)}` : ""}
GRAND TOTAL: ${money(o.Total)}`;

  // order eka save una -> cart eka clear karanawa
  cart = [];
  try { localStorage.removeItem(CART_KEY); } catch (e) {}
  window.dispatchEvent(new CustomEvent("tie-cart-changed"));
  appliedCoupon = null; selectedCourier = null;

  $("successOrderId").textContent = o.OrderID;
  $("successSeller").textContent = "+" + wa;
  $("orderMessage").value = msg;
  $("openWaBtn").href = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`;
  showNotice([]);
  step = "success";
  $("emptyState").classList.add("hidden");
  $("layout").classList.remove("hidden");
  $("stepper").classList.add("hidden");
  $("summary").classList.add("hidden");
  $("layout").style.gridTemplateColumns = "1fr";
  ["stepCart", "stepDelivery", "stepDetails"].forEach(id => $(id).classList.add("hidden"));
  $("stepSuccess").classList.remove("hidden");
  scrollTop();
}

// Copy to clipboard (with fallback for old browsers)
function copyText(text, btnId, doneLabel) {
  const done = () => {
    const b = $(btnId); if (!b) return;
    const old = b.innerHTML;
    b.innerHTML = '<i class="fa-solid fa-check"></i> ' + doneLabel;
    setTimeout(() => { b.innerHTML = old; }, 1800);
  };
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove(); done();
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(fallback);
  else fallback();
}

// ---------------------------------------------------------------------
//  Events
// ---------------------------------------------------------------------
// Button clicks (by data-action)
document.addEventListener("click", e => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const idx = Number(b.dataset.idx);
  switch (b.dataset.action) {
    case "close": closeCheckout(); break;
    case "qty": changeQty(idx, Number(b.dataset.d)); break;
    case "remove": removeLine(idx); break;
    case "to-cart": goStep("cart"); break;
    case "to-delivery": toDelivery(); break;
    case "to-details": toDetails(); break;
    case "apply-coupon": applyCoupon(); break;
    case "place-order": placeOrder(); break;
    case "copy-id": copyText($("successOrderId").textContent, "copyIdBtn", "Copied!"); break;
    case "copy-msg": copyText($("orderMessage").value, "copyMsgBtn", "Copied!"); break;
  }
});

// Area / payment / courier changes
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "areaSelect") { selectedCourier = null; renderCouriers(); renderSummary(); }
  if (t.name === "pay") { selectedPay = t.value; renderDelivery(); renderSummary(); }
  if (t.name === "courier") {
    const o = courierOptions()[Number(t.value)];
    if (o) { selectedCourier = { name: o.name, fee: o.fee }; renderCouriers(); renderSummary(); }
  }
});

// Enter key = apply voucher, Esc = close
$("couponInput").addEventListener("keydown", e => { if (e.key === "Enter") applyCoupon(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && isOpen()) closeCheckout(); });

// wenath tab ekaka cart wenas unoth
// Cart changed in another tab: reload it
window.addEventListener("storage", e => {
  if (e.key === CART_KEY && step !== "success" && isOpen()) { loadCart(); selectedCourier = null; render(); }
});

// ---------------------------------------------------------------------
//  Open / Close  (drawer eka)
// ---------------------------------------------------------------------
// Is the drawer open?
const isOpen = () => drawerEl.classList.contains("open");

// success page eken passe aye open karoth, hamathanama kalin wage reset karanawa
// Reset to step 1 (used when opened again after success)
function resetView() {
  step = "cart";
  selectedCourier = null;
  $("summary").classList.remove("hidden");
  $("layout").style.gridTemplateColumns = "";
  $("couponMsg").textContent = "";
  $("formError").classList.add("hidden");
  showNotice([]);
}

// Open drawer, show cart, then load fresh data from server
async function openCheckout() {
  loadCart();
  resetView();
  drawerEl.classList.add("open");
  overlayEl.classList.add("open");
  drawerEl.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  render();
  bodyEl.scrollTop = 0;
  if (!cart.length) return;

  // hama open ekakatama aluthma data (mila / stock) ganna
  try {
    data = Object.assign(data, await TIE_API.get("getAll"));
    dataReady = true;
    $("areaSelect").dataset.ready = "";               // areas aluth wenawanam dropdown eka aye hadanna
    const notes = reconcileCart();
    if (!isOpen()) return;
    showNotice(notes);
    if (notes.length) selectedCourier = null;
    if (notes.length && step !== "cart" && step !== "success") step = "cart";
  } catch (e) {
    console.error(e);
    if (isOpen()) showNotice(["Could not load the latest prices and delivery data: " + e.message]);
  }
  if (isOpen() && step !== "success") render();
}

// Close drawer
function closeCheckout() {
  drawerEl.classList.remove("open");
  overlayEl.classList.remove("open");
  drawerEl.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  if (step === "success") { step = "cart"; }
}

// Make these usable from the shop page
window.openCheckout = openCheckout;
window.closeCheckout = closeCheckout;
})();
