// =====================================================================
//  js/checkout.js - checkout page (html/checkout.html)
//  Steps: 1 cart > 2 notice > 3 area / payment / courier > 4 customer details > 5 order id
//  Data comes from the Google Sheet through TIE_API (js/api.js): getAll, checkCoupon, addOrder.
//  The shop page (index.html) sends the customer here with the cart button or "Buy now".
// =====================================================================

const CART_KEY = "tie_cart";          // same keys as script.js
const BUY_NOW_KEY = "tie_buynow";
const STEPS = ["checkoutStep1", "checkoutNoticeStep", "checkoutStep3", "checkoutStep4", "checkoutSuccessStep"];

// ---------- STATE ----------
let cart = [];                // lines of the normal cart
let buyNowItems = null;       // one line when the page was opened with "Buy now" (null = normal cart)
let storeData = { items: [], areas: [], couriers: [], courierPrices: [], config: [], coupons: [] };
let courierOptions = [];      // couriers shown for the chosen area: { name, fee }
let selectedCourier = null;   // one of courierOptions
let appliedCoupon = null;     // voucher the customer applied
let placingOrder = false;

// ---------- SMALL HELPERS ----------
const $ = id => document.getElementById(id);
const money = n => "LKR " + (Number(n) || 0).toLocaleString();
const getCheckoutItems = () => buyNowItems || cart;

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Small message at the bottom of the screen
function notify(msg) {
  const t = $("toast");
  t.innerText = String(msg);
  t.classList.remove("hidden");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => t.classList.add("hidden"), 2500 + String(msg).length * 25);
}

// Resize Google Drive images
function displayImageUrl(url, width) {
  const v = String(url || "").trim();
  if (/^https?:\/\/lh[0-9]+\.googleusercontent\.com\/d\//i.test(v)) return v.replace(/=w[0-9]+(?:-h[0-9]+)?(?:-[a-z0-9-]+)?$/i, "") + "=w" + width;
  return v;
}

function loadCart() {
  try { const c = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
}

// Value from the "config" sheet (text / number)
function getConfigValue(key, fallback) {
  const row = (storeData.config || []).find(c => c.Key === key);
  return row && row.Value !== "" && row.Value != null ? row.Value : fallback;
}
function getConfigNumber(key, fallback) {
  const v = getConfigValue(key, null);
  return v !== null && !isNaN(Number(v)) ? Number(v) : fallback;
}

function getPayMethod() {
  const r = document.querySelector('input[name="payMethod"]:checked');
  return r ? r.value : "COD";
}

// Show one step, hide the others
function showStep(id) {
  STEPS.forEach(s => $(s).classList.toggle("hidden", s !== id));
  window.scrollTo(0, 0);
}

// ---------- START ----------
window.addEventListener("DOMContentLoaded", () => {
  // "Buy now": script.js saved the single item in sessionStorage
  if (new URLSearchParams(location.search).get("buynow")) {
    try {
      const line = JSON.parse(sessionStorage.getItem(BUY_NOW_KEY));
      if (line) buyNowItems = [line];
    } catch (e) {}
  }
  if (!buyNowItems) cart = loadCart();

  $("cartPageTitle").innerHTML = buyNowItems
    ? '<i class="fa-solid fa-bolt"></i> Buy Now'
    : '<i class="fa-solid fa-cart-shopping"></i> Your Shopping Cart';
  renderCartItems();
  loadStoreData();
});

// Latest prices / stock / areas / couriers from the Google Sheet
async function loadStoreData() {
  try {
    Object.assign(storeData, await TIE_API.get("getAll"));
    // the customer may already be on step 3 while this loads
    if (!$("checkoutStep3").classList.contains("hidden")) { populateDistricts(); calculateCourierRates(); }
  } catch (e) {
    console.warn("Could not load the latest delivery data:", e.message);
  }
}

// ---------- STOCK ----------
// How many of this cart line can still be bought (variant stock or item stock)
function getLineAvailableStock(line) {
  const item = (storeData.items || []).find(i => String(i.ID) === String(line.id));
  if (!item) return Number.isFinite(Number(line.stock)) ? Number(line.stock) : 9999;
  let variants = [];
  try { variants = typeof item.SubVariants === "string" ? JSON.parse(item.SubVariants || "[]") : (item.SubVariants || []); } catch (e) {}
  if (variants.length) {
    const v = variants.find(x => String(x.name) === String(line.variant));
    return v ? Math.max(0, Math.floor(Number(v.qty) || 0)) : 0;
  }
  return Math.max(0, Math.floor(Number(item.Stock) || 0));
}

// true when every line is in stock (otherwise shows a message and returns false)
function validateCartStock() {
  for (const l of getCheckoutItems()) {
    const label = l.name + (l.variant ? ` (${l.variant})` : "");
    const avail = getLineAvailableStock(l);
    if (avail <= 0) { notify(`${label} is out of stock. Please remove it from your cart.`); return false; }
    if (Number(l.qty) > avail) { notify(`Only ${avail} of ${label} available. Please reduce the quantity.`); return false; }
  }
  return true;
}

// ---------- STEP 1: CART ----------
function renderCartItems() {
  const items = getCheckoutItems();
  $("emptyCart").classList.toggle("hidden", items.length > 0);
  $("checkoutStep1").classList.toggle("hidden", items.length === 0);
  if (items.length === 0) return;

  let subtotal = 0, totalWeight = 0;
  $("cartItemsContainer").innerHTML = items.map((c, idx) => {
    subtotal += Number(c.price) * c.qty;
    totalWeight += (Number(c.weight) || 350) * c.qty;
    return `
      <div class="cart-row">
        ${c.image ? `<img class="cart-thumb" src="${esc(displayImageUrl(c.image, 120))}" alt="" />` : ""}
        <div class="cart-meta">
          <strong>${esc(c.name)}</strong>${c.variant ? `<span class="cart-chip">${esc(c.variant)}</span>` : ""}
          <p class="muted-text">${money(c.price)} x ${c.qty} (${c.weight || 350}g)</p>
          <button type="button" onclick="removeCartItem(${idx})" class="cart-remove"><i class="fa-regular fa-trash-can"></i> Remove</button>
        </div>
        <div class="qty-controls">
          <button type="button" onclick="changeQty(${idx}, -1)" class="qty-btn" aria-label="Less">-</button>
          <strong>${c.qty}</strong>
          <button type="button" onclick="changeQty(${idx}, 1)" class="qty-btn" aria-label="More">+</button>
        </div>
      </div>`;
  }).join("");

  $("cartSubtotal").innerText = money(subtotal);
  $("cartWeight").innerText = `${totalWeight} g`;
}

function changeQty(idx, delta) {
  const items = getCheckoutItems();
  const line = items[idx];
  if (!line) return;
  if (delta > 0) {
    const available = getLineAvailableStock(line);
    if (Number(line.qty) + delta > available) return notify(`Only ${available} item(s) available in stock.`);
  }
  line.qty += delta;
  if (line.qty <= 0) items.splice(idx, 1);
  if (!buyNowItems) saveCart();
  renderCartItems();
}

function removeCartItem(idx) {
  getCheckoutItems().splice(idx, 1);
  if (!buyNowItems) saveCart();
  renderCartItems();
}

function getCartTotals() {
  let subtotal = 0, weight = 0;
  const itemsDetail = [];
  getCheckoutItems().forEach(c => {
    subtotal += Number(c.price) * c.qty;
    weight += (Number(c.weight) || 350) * c.qty;
    itemsDetail.push({ id: c.id, name: c.name + (c.variant ? " (" + c.variant + ")" : ""), variant: c.variant || "", qty: c.qty, price: c.price, cost: c.cost });
  });
  return { subtotal, weight, itemsDetail };
}

// ---------- STEP 2: NOTICE ----------
function showVerificationNotice() { showStep("checkoutNoticeStep"); }
function backToCart() { showStep("checkoutStep1"); renderCartItems(); }

function goToCourierStep() {
  showStep("checkoutStep3");
  populateDistricts();
  calculateCourierRates();
}

// ---------- STEP 3: AREA, PAYMENT, COURIER, VOUCHER ----------
function populateDistricts() {
  const sel = $("districtSelect");
  const keep = sel.value;
  const areas = (storeData.areas || []).slice().sort((a, b) => (Number(a.Position) || 99) - (Number(b.Position) || 99));
  sel.innerHTML = `<option value="">-- Choose Area / District --</option>` +
    areas.filter(a => a.Active !== false).map(a => `<option value="${esc(a.Name)}">${esc(a.Name)}</option>`).join("");
  if (keep) sel.value = keep;
}

// Fill the courier list for the chosen area (called when the area or payment method changes)
function calculateCourierRates() {
  const district = $("districtSelect").value;
  const payMethod = getPayMethod();
  const totals = getCartTotals();
  const list = $("courierOptionsList");

  selectedCourier = null;
  courierOptions = [];

  if (!district) {
    list.innerHTML = `<p class="muted-text">Please select an area first to view available courier options.</p>`;
    return updateStep3Totals();
  }

  // only real courier companies (listed in the Couriers sheet) that have a price for this area
  const couriers = storeData.couriers || [];
  const find = name => couriers.find(c => String(c.Name).trim().toLowerCase() === String(name).trim().toLowerCase());
  const prices = (storeData.courierPrices || []).filter(p => p.AreaName === district && Number(p.Price1Kg) > 0 && find(p.CourierName));

  if (!prices.length) {
    list.innerHTML = `<p class="coupon-msg err">Sorry, no courier company delivers to ${esc(district)} at the moment. Please choose another area.</p>`;
    return updateStep3Totals();
  }

  // fee = price of the first 1kg + extra kg + COD fee (only when paying with COD)
  const extraKg = totals.weight > 1000 ? Math.ceil((totals.weight - 1000) / 1000) : 0;
  courierOptions = prices.map(p => {
    const c = find(p.CourierName);
    const addKgCost = Number(c.AdditionalCostKg) || 100;
    const codFee = payMethod === "COD" ? (Number(c.COD_Fee) || 0) : 0;
    return { name: p.CourierName, fee: Number(p.Price1Kg) + extraKg * addKgCost + codFee };
  });

  list.innerHTML = courierOptions.map((c, i) => `
    <label class="courier-card">
      <input type="radio" name="courierSelect" onchange="selectCourier(${i})" />
      <span class="courier-name">${esc(c.name)}</span>
      <span class="courier-price">${money(c.fee)}</span>
    </label>`).join("");
  updateStep3Totals();
}

function selectCourier(i) {
  selectedCourier = courierOptions[i];
  updateStep3Totals();
}

// ----- voucher + Koko -----
// Koko: the customer pays a service charge (default 14%) on top of the total.
// The percentages can be changed in Admin > Coupon Manage > "Koko Payment Settings".
function payLabel(m) {
  return { "COD": "Cash on Delivery (COD)", "Bank Transfer": "Bank Transfer", "Koko": "Koko" }[m] || m;
}

// Voucher discount (same rules as couponDiscount_() in admin/Code.gs)
function couponDiscount(c, itemsTotal, courierFee, payMethod) {
  if (!c) return { discount: 0, reason: "" };
  if (c.Status && c.Status !== "Active") return { discount: 0, reason: "This voucher is not active." };
  const min = Number(c.MinOrder) || 0;
  if (itemsTotal < min) return { discount: 0, reason: `Minimum order of LKR ${min.toLocaleString()} is needed for this voucher.` };
  const applies = c.AppliesTo || "All";
  if (applies !== "All" && applies !== payMethod) return { discount: 0, reason: `This voucher is valid only when you pay with ${payLabel(applies)}.` };
  let d = 0;
  if (c.Type === "percentage") d = Math.round(itemsTotal * Number(c.Value) / 100);
  else if (c.Type === "fixed") d = Math.min(Number(c.Value) || 0, itemsTotal);
  else if (c.Type === "free_delivery") d = courierFee;
  else if (c.Type === "delivery_discount") d = Math.min(Number(c.Value) || 0, courierFee);
  d = Math.max(0, Math.min(d, itemsTotal + courierFee));
  return { discount: d, reason: "" };
}

function computeCharges(itemsTotal, courierFee, payMethod, coupon) {
  const cd = couponDiscount(coupon, itemsTotal, courierFee, payMethod);
  const base = itemsTotal + courierFee - cd.discount;
  const surcharge = payMethod === "Koko" ? Math.round(base * getConfigNumber("KOKO_SURCHARGE_PERCENT", 14) / 100) : 0;
  return { discount: cd.discount, reason: cd.reason, surcharge, total: base + surcharge };
}

function setCouponMsg(text, cls) {
  const m = $("couponMsg");
  m.innerText = text || "";
  m.className = "coupon-msg " + (cls || "");
}

function renderCouponMessage() {
  if (!appliedCoupon) return setCouponMsg("");
  const c = appliedCoupon;
  const sub = getCartTotals().subtotal;
  const pay = getPayMethod();
  const cd = couponDiscount(c, sub, 0, pay);
  const applies = c.AppliesTo || "All";
  if (applies !== "All" && applies !== pay && sub >= (Number(c.MinOrder) || 0)) {
    return setCouponMsg(`Voucher ${c.Code} saved. It will be applied when you choose ${payLabel(applies)} as your payment method.`, "warn");
  }
  if (cd.reason) return setCouponMsg(cd.reason, "err");
  if (c.Type === "free_delivery" || c.Type === "delivery_discount") {
    return setCouponMsg(`Voucher ${c.Code} applied. The delivery discount is applied at checkout.`, "ok");
  }
  setCouponMsg(`Voucher ${c.Code} applied: - ${money(cd.discount)}`, "ok");
}

async function applyCoupon() {
  const code = $("couponInput").value.trim().toUpperCase();
  appliedCoupon = null;
  if (code) {
    try {
      appliedCoupon = (await TIE_API.post({ action: "checkCoupon", code })).coupon;   // checked on the server
    } catch (e) {
      updateStep3Totals();
      return setCouponMsg(e.message, "err");
    }
  }
  updateStep3Totals();
}

// Update all the amounts in the step 3 summary
function updateStep3Totals() {
  const totals = getCartTotals();
  const pay = getPayMethod();
  const fee = selectedCourier ? Number(selectedCourier.fee) || 0 : 0;
  const ch = computeCharges(totals.subtotal, fee, pay, appliedCoupon);
  const pct = getConfigNumber("KOKO_SURCHARGE_PERCENT", 14);

  $("step3ItemsTotal").innerText = money(totals.subtotal);
  $("step3CourierFee").innerText = money(fee);
  $("step3GrandTotal").innerText = money(ch.total);

  $("step3DiscountRow").classList.toggle("hidden", ch.discount <= 0);
  $("step3Discount").innerText = "- " + money(ch.discount);

  $("step3KokoRow").classList.toggle("hidden", pay !== "Koko");
  $("step3KokoLabel").innerText = `Koko Service Charge (${pct}%):`;
  $("step3Koko").innerText = money(ch.surcharge);
  $("kokoNote").classList.toggle("hidden", pay !== "Koko");
  $("kokoNotePct").innerText = pct + "%";
  $("kokoCardPct").innerText = "+" + pct + "%";

  renderCouponMessage();
  const note = $("step3CouponNote");
  const msg = appliedCoupon && ch.reason ? ch.reason : "";
  note.innerText = msg ? `Voucher ${appliedCoupon.Code}: ${msg}` : "";
  note.className = "coupon-msg err" + (msg ? "" : " hidden");
}

function goToPersonalStep() {
  if (!validateCartStock()) return;
  if (!$("districtSelect").value) return notify("Please select area.");
  if (!selectedCourier) return notify("Please select courier.");
  showStep("checkoutStep4");
}

// ---------- STEP 4: PLACE THE ORDER ----------
async function finalizeOrder() {
  if (placingOrder) return;
  if (!validateCartStock()) return backToCart();

  const name = $("custName").value.trim();
  const address = $("custAddress").value.trim();
  const phone = $("custPhone").value.trim();   // one number is used as both Phone and WhatsApp
  const district = $("districtSelect").value;

  if (!name || !address || !phone) return notify("Please fill all details.");
  if (!selectedCourier) return notify("Please select a courier company.");

  const totals = getCartTotals();
  const payMethod = getPayMethod();

  // voucher + Koko amounts (the server calculates them again)
  const ch = computeCharges(totals.subtotal, Number(selectedCourier.fee) || 0, payMethod, appliedCoupon);
  if (appliedCoupon && ch.reason) {
    return notify("Your voucher cannot be used: " + ch.reason + "\nChange the payment method or remove the voucher code.");
  }
  const kokoFee = payMethod === "Koko" ? Math.round(ch.total * getConfigNumber("KOKO_FEE_PERCENT", 12) / 100) : 0;

  let order = {
    OrderID: "TIE-" + Math.floor(100000 + Math.random() * 900000),
    Date: new Date().toLocaleString(),
    CustomerName: name,
    Phone: phone,
    WhatsApp: phone,
    Address: address,
    District: district,
    PaymentMethod: payMethod,
    ItemsJSON: JSON.stringify(totals.itemsDetail),
    CourierName: selectedCourier.name,
    CourierFee: selectedCourier.fee,
    Total: ch.total,
    AdditionalCost: 0,
    TrackingNumber: "",
    Status: "Placed",
    CouponCode: ch.discount > 0 ? appliedCoupon.Code : "",
    Discount: ch.discount,
    KokoSurcharge: ch.surcharge,
    KokoFee: kokoFee
  };

  // The order goes to the Google Sheet. The server calculates the prices again and returns the real Order ID.
  placingOrder = true;
  const btn = $("finalOrderBtn");
  const oldHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Placing your order...';
  try {
    order = (await TIE_API.post({ action: "addOrder", order })).order;
  } catch (e) {
    notify("Sorry, we could not place your order.\n" + e.message + "\nPlease check your internet connection and try again.");
    return;
  } finally {
    placingOrder = false;
    btn.disabled = false;
    btn.innerHTML = oldHtml;
  }

  // WhatsApp message
  let lines = totals.itemsDetail;
  try { lines = JSON.parse(order.ItemsJSON); } catch (e) {}
  const itemsTotal = lines.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
  const sellerWa = String(getConfigValue("WHATSAPP_NUMBER", "94771037673")).replace(/\D/g, "");
  const itemLines = lines.map((i, n) => `${n + 1}. ${i.name} x${i.qty} - ${money(Number(i.price) * i.qty)}`).join("\n");
  const msg =
`*NEW ORDER*
*Order ID:* ${order.OrderID}
*Date:* ${order.Date}

*Customer Details*
Name: ${name}
Phone / WhatsApp: ${phone}
Address: ${address}
District: ${district}

*Items*
${itemLines}

*Payment:* ${payMethod}
*Courier:* ${order.CourierName}
*Items Total:* ${money(itemsTotal)}${Number(order.Discount) > 0 ? `
*Voucher (${order.CouponCode}):* - ${money(order.Discount)}` : ""}
*Courier Fee:* ${money(order.CourierFee)}${Number(order.KokoSurcharge) > 0 ? `
*Koko Service Charge:* ${money(order.KokoSurcharge)}` : ""}
*GRAND TOTAL: ${money(order.Total)}*`;

  // the order is saved -> clear the cart ("Buy now" leaves the normal cart alone)
  if (buyNowItems) {
    buyNowItems = null;
    try { sessionStorage.removeItem(BUY_NOW_KEY); } catch (e) {}
  } else {
    try { localStorage.removeItem(CART_KEY); } catch (e) {}
    cart = [];
  }

  // show the Order ID BEFORE the customer goes to WhatsApp
  showStep("checkoutSuccessStep");
  $("cartPageTitle").innerHTML = '<i class="fa-solid fa-circle-check"></i> Order Received';
  $("successOrderId").innerText = order.OrderID;
  $("successSellerNumber").innerText = "+" + sellerWa;
  $("orderMessageText").value = msg.replace(/\*/g, "");
  $("openWaBtn").href = `https://wa.me/${sellerWa}?text=${encodeURIComponent(msg)}`;
}

// ---------- STEP 5: COPY BUTTONS ----------
function copyText(text, btnId, doneLabel) {
  const done = () => {
    const b = $(btnId);
    const old = b.innerHTML;
    b.innerHTML = '<i class="fa-solid fa-check"></i> ' + doneLabel;
    setTimeout(() => { b.innerHTML = old; }, 1800);
  };
  const fallback = () => {              // older browsers / http pages
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
    done();
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(fallback);
  else fallback();
}

function copyOrderId() { copyText($("successOrderId").innerText, "copyIdBtn", "Copied!"); }
function copyOrderMessage() { copyText($("orderMessageText").value, "copyMsgBtn", "Message copied!"); }
