// =====================================================================
//  js/checkout.js - Cart, Buy Now & Checkout (modal drawer: cart > notice > area/payment/courier > details > order id)
//  Markup: the "cartModal" block in index.html (same text as html/checkout.html). Styles: css/checkout.css.
//  Shared with script.js: $, esc, notify(), cart, loadCart(), updateBadges(), displayImageUrl()
//  Data comes from the Google Sheet through TIE_API (js/api.js): getAll, checkCoupon, addOrder.
// =====================================================================

// ---------- ADAPTER: data + helpers this checkout needs ----------
let storeData = { items: [], areas: [], couriers: [], courierPrices: [], config: [], coupons: [] };
let buyNowItems = null;       // single item of "Buy Now" (null = normal cart)
let selectedCourier = null;   // { name, fee }

const apiPost = payload => TIE_API.post(payload);

// Fresh prices / stock / areas / couriers from the Sheet each time the checkout opens
async function refreshStoreData() {
  try {
    Object.assign(storeData, await TIE_API.get("getAll"));
    const step3 = document.getElementById("checkoutStep3");
    if (step3 && !step3.classList.contains("hidden")) { populateCheckoutDistricts(); calculateCourierRates(); }
  } catch (e) {
    console.warn("Could not load the latest delivery data:", e.message);
  }
}

function getConfigValue(key, fallback) {
  const row = ((storeData && storeData.config) || []).find(c => c.Key === key);
  return row && row.Value !== "" && row.Value != null ? row.Value : fallback;
}

// How many of this cart line can still be bought (variant stock or item stock)
function getLineAvailableStock(line) {
  const item = (storeData.items || []).find(i => String(i.ID) === String(line.id));
  if (!item) return Number.isFinite(Number(line.stock)) ? Number(line.stock) : 9999;
  let vs = [];
  try { vs = typeof item.SubVariants === "string" ? JSON.parse(item.SubVariants || "[]") : (item.SubVariants || []); } catch (e) { vs = []; }
  if (vs.length) {
    const v = vs.find(x => String(x.name) === String(line.variant));
    return v ? Math.max(0, Math.floor(Number(v.qty) || 0)) : 0;
  }
  return Math.max(0, Math.floor(Number(item.Stock) || 0));
}

// true when every line is still in stock (shows a message and returns false otherwise)
function validateCartStock() {
  const lines = getCheckoutItems();
  for (const l of lines) {
    const label = l.name + (l.variant ? ` (${l.variant})` : "");
    const avail = getLineAvailableStock(l);
    if (avail <= 0) { notify(`${label} is out of stock. Please remove it from your cart.`); return false; }
    if (Number(l.qty) > avail) { notify(`Only ${avail} of ${label} available. Please reduce the quantity.`); return false; }
  }
  return true;
}

// closeModal(): also used by script.js for the track pop-up
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
  if (id === "cartModal") {
    buyNowItems = null;
    document.body.style.overflow = "";
  }
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal("cartModal"); });

// script.js calls these
window.openCheckout = openCartModal;
window.openBuyNow = openBuyNow;

// ==================== CART & CHECKOUT ====================
function getCheckoutItems() {
  return buyNowItems || cart;
}

function openCartModal() {
  cart = loadCart();                      // always read the latest cart (it may have changed in another tab)
  if (cart.length === 0) return notify("Your cart is empty!");
  buyNowItems = null;
  openCheckoutPage();
}

// Buy Now: checkout only this one item (the normal cart is not touched)
function openBuyNow(line) {
  buyNowItems = [line];
  openCheckoutPage();
}

// Opens the FULL SCREEN cart / checkout page (normal cart OR Buy Now single item)
function openCheckoutPage() {
  selectedCourier = null;
  appliedCoupon = null;
  const ci = document.getElementById("couponInput");
  if (ci) ci.value = "";
  backToCart();
  renderCartItems();
  const title = document.getElementById("cartPageTitle");
  if (title) title.innerHTML = buyNowItems
    ? '<i class="fa-solid fa-bolt"></i> Buy Now'
    : '<i class="fa-solid fa-cart-shopping"></i> Your Shopping Cart';
  const cartModal = document.getElementById("cartModal");
  if (cartModal) {
    cartModal.classList.remove("hidden");
    cartModal.scrollTop = 0;
  }
  document.body.style.overflow = "hidden";
  refreshStoreData();
}

function renderCartItems() {
  let subtotal = 0, totalWeight = 0;
  const container = document.getElementById("cartItemsContainer");
  if (!container) return;

  container.innerHTML = getCheckoutItems().map((c, idx) => {
    subtotal += Number(c.price) * c.qty;
    totalWeight += (Number(c.weight) || 350) * c.qty;
    return `
      <div class="cart-row">
        ${c.image ? `<img class="cart-thumb" src="${displayImageUrl(c.image, 120)}" loading="lazy" decoding="async" alt="" />` : ''}
        <div class="cart-meta">
          <strong>${esc(c.name)}</strong> ${c.variant ? `<span class="cart-chip">${esc(c.variant)}</span>` : ''}
          <p class="muted-text">LKR ${Number(c.price).toLocaleString()} x ${c.qty} (${c.weight || 350}g)</p>
          <button type="button" onclick="removeCartItem(${idx})" class="cart-remove"><i class="fa-regular fa-trash-can"></i> Remove</button>
        </div>
        <div class="qty-controls">
          <button onclick="changeQty(${idx}, -1)" class="qty-btn" aria-label="Less">-</button>
          <strong>${c.qty}</strong>
          <button onclick="changeQty(${idx}, 1)" class="qty-btn" aria-label="More">+</button>
        </div>
      </div>
    `;
  }).join("");

  const sub = document.getElementById("cartSubtotal");
  const disc = document.getElementById("cartDiscount");
  const wt = document.getElementById("cartWeight");
  if (sub) sub.innerText = `LKR ${subtotal.toLocaleString()}`;
  if (disc) disc.innerText = `- LKR ${couponDiscount(appliedCoupon, subtotal, 0, getPayMethod()).discount.toLocaleString()}`;
  renderCouponMessage();
  if (wt) wt.innerText = `${totalWeight} g`;
}

function changeQty(idx, delta) {
  const items = getCheckoutItems();
  if (items[idx]) {
    if (delta > 0) {
      const available = getLineAvailableStock(items[idx]);
      if (Number(items[idx].qty) + delta > available) {
        return notify(`Only ${available} item(s) available in stock.`);
      }
    }
    items[idx].qty += delta;
    if (items[idx].qty <= 0) items.splice(idx, 1);
  }
  if (!buyNowItems) localStorage.setItem("tie_cart", JSON.stringify(cart));
  updateBadges();
  if (items.length === 0) closeModal("cartModal");
  else renderCartItems();
}


function removeCartItem(idx) {
  const items = getCheckoutItems();
  items.splice(idx, 1);
  if (!buyNowItems) localStorage.setItem("tie_cart", JSON.stringify(cart));
  updateBadges();
  if (items.length === 0) closeModal("cartModal");
  else renderCartItems();
}

function showVerificationNotice() {
  document.getElementById("checkoutStep1").classList.add("hidden");
  document.getElementById("checkoutNoticeStep").classList.remove("hidden");
}

function backToCart() {
  document.getElementById("checkoutStep1").classList.remove("hidden");
  document.getElementById("checkoutNoticeStep").classList.add("hidden");
  document.getElementById("checkoutStep3").classList.add("hidden");
  document.getElementById("checkoutStep4").classList.add("hidden");
  const ss = document.getElementById("checkoutSuccessStep");
  if (ss) ss.classList.add("hidden");
}

function goToCourierStep() {
  document.getElementById("checkoutNoticeStep").classList.add("hidden");
  document.getElementById("checkoutStep3").classList.remove("hidden");
  populateCheckoutDistricts();
  calculateCourierRates();
}

function populateCheckoutDistricts() {
  const sel = document.getElementById("districtSelect");
  if (!sel) return;
  const keep = sel.value;
  const areas = (storeData.areas || []).slice().sort((a, b) => (Number(a.Position) || 99) - (Number(b.Position) || 99));
  const activeAreas = areas.filter(a => a.Active !== false);
  sel.innerHTML = `<option value="">-- Choose Area / District --</option>` +
    activeAreas.map(a => `<option value="${esc(a.Name)}">${esc(a.Name)}</option>`).join("");
  if (keep) sel.value = keep;
}

// ==================== KOKO + VOUCHERS ====================
// Koko: customer ගෙවන මුදලට service charge (default 14%) එකතු වෙනවා.
//       අපිට ලැබෙන්නේ ඒ මුදලින් Koko fee (default 12%) අඩු කරපු ප්‍රමාණයයි.
// Percent දෙක Admin > Coupon Manage > "Koko Payment Settings" වලින් වෙනස් කරන්න පුළුවන්.
function getConfigNumber(key, fallback) {
  const row = ((storeData && storeData.config) || []).find(c => c.Key === key);
  if (row && row.Value !== "" && row.Value !== null && row.Value !== undefined && !isNaN(Number(row.Value))) return Number(row.Value);
  return fallback;
}

function getPayMethod() {
  const r = document.querySelector('input[name="payMethod"]:checked');
  return r ? r.value : "COD";
}

let appliedCoupon = null;   // customer apply කරපු voucher එක

// Voucher එක අදාළ වෙන payment method: "All" | "COD" | "Bank Transfer" | "Koko"
function payLabel(m) {
  return { "COD": "Cash on Delivery (COD)", "Bank Transfer": "Bank Transfer", "Koko": "Koko" }[m] || m;
}

// Voucher discount (Code.gs එකේ couponDiscount_() එකත් එක්ක සමානයි)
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

function couponTypeText(c) {
  if (c.Type === "percentage") return `${c.Value}% off items`;
  if (c.Type === "fixed") return `LKR ${Number(c.Value).toLocaleString()} off`;
  if (c.Type === "free_delivery") return "Free delivery";
  if (c.Type === "delivery_discount") return `LKR ${Number(c.Value).toLocaleString()} off delivery`;
  return c.Type;
}

function setCouponMsg(text, cls) {
  const m = document.getElementById("couponMsg");
  if (!m) return;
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
  setCouponMsg(`Voucher ${c.Code} applied: - LKR ${cd.discount.toLocaleString()}`, "ok");
}

async function applyCoupon() {
  const input = document.getElementById("couponInput");
  const code = ((input && input.value) || "").trim().toUpperCase();
  if (!code) { appliedCoupon = null; renderCartItems(); updateStep3Totals(); return; }
  try {
    const c = (await apiPost({ action: "checkCoupon", code })).coupon;   // checked on the server only
    appliedCoupon = c;
    renderCartItems();
    updateStep3Totals();
  } catch (e) {
    appliedCoupon = null;
    renderCartItems();
    updateStep3Totals();
    setCouponMsg(e.message, "err");
  }
}

// Step 3 (payment + courier) වල මුළු ගණන් යාවත්කාලීන කරනවා
function updateStep3Totals() {
  const totals = getCartTotals();
  const pay = getPayMethod();
  const fee = selectedCourier ? Number(selectedCourier.fee) || 0 : 0;
  const ch = computeCharges(totals.subtotal, fee, pay, appliedCoupon);
  const pct = getConfigNumber("KOKO_SURCHARGE_PERCENT", 14);
  const setText = (id, t) => { const el = document.getElementById(id); if (el) el.innerText = t; };
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.classList.toggle("hidden", !on); };

  setText("step3ItemsTotal", `LKR ${totals.subtotal.toLocaleString()}`);
  setText("step3CourierFee", `LKR ${fee.toLocaleString()}`);
  setText("step3GrandTotal", `LKR ${ch.total.toLocaleString()}`);

  show("step3DiscountRow", ch.discount > 0);
  setText("step3Discount", `- LKR ${ch.discount.toLocaleString()}`);

  show("step3KokoRow", pay === "Koko");
  setText("step3KokoLabel", `Koko Service Charge (${pct}%):`);
  setText("step3Koko", `LKR ${ch.surcharge.toLocaleString()}`);

  show("kokoNote", pay === "Koko");
  setText("kokoNotePct", `${pct}%`);
  setText("kokoCardPct", `+${pct}%`);

  renderCouponMessage();
  const note = document.getElementById("step3CouponNote");
  if (note) {
    const msg = appliedCoupon && ch.reason ? ch.reason : "";
    note.innerText = msg ? `Voucher ${appliedCoupon.Code}: ${msg}` : "";
    note.className = "coupon-msg err" + (msg ? "" : " hidden");
  }
}

function getCartTotals() {
  let subtotal = 0, weight = 0, itemsDetail = [];
  getCheckoutItems().forEach(c => {
    subtotal += Number(c.price) * c.qty;
    weight += (Number(c.weight) || 350) * c.qty;
    itemsDetail.push({ id: c.id, name: c.name + (c.variant ? ' (' + c.variant + ')' : ''), variant: c.variant || '', qty: c.qty, price: c.price, cost: c.cost });
  });
  return { subtotal, weight, itemsDetail };
}

function calculateCourierRates() {
  const districtSel = document.getElementById("districtSelect");
  const district = districtSel ? districtSel.value : "";
  const payMethodRadio = document.querySelector('input[name="payMethod"]:checked');
  const payMethod = payMethodRadio ? payMethodRadio.value : "COD";
  const totals = getCartTotals();
  updateStep3Totals();

  const list = document.getElementById("courierOptionsList");
  if (!list) return;

  if (!district) {
    list.innerHTML = `<p class="muted-text">Please select an area first.</p>`;
    return;
  }

  selectedCourier = null;
  updateStep3Totals();

  // Only real courier companies (listed in Couriers) are shown; stray / numeric names from the Sheet are ignored
  const knownCouriers = new Set((storeData.couriers || []).map(c => String(c.Name).trim().toLowerCase()));
  const pricesForArea = (storeData.courierPrices || []).filter(p => p.AreaName === district && Number(p.Price1Kg) > 0
    && knownCouriers.has(String(p.CourierName).trim().toLowerCase()));

  if (!pricesForArea.length) {
    list.innerHTML = `<p class="muted-text" style="color:#dc2626;">Sorry, no courier company delivers to ${district} at the moment. Please choose another area.</p>`;
    return;
  }

  list.innerHTML = pricesForArea.map((cp, idx) => {
    const courierObj = (storeData.couriers || []).find(c => String(c.Name).trim().toLowerCase() === String(cp.CourierName).trim().toLowerCase()) || { AdditionalCostKg: 100, COD_Fee: 0 };
    const baseKgPrice = Number(cp.Price1Kg);
    const addKgCost = Number(courierObj.AdditionalCostKg) || 100;
    const codFee = payMethod === "COD" ? (Number(courierObj.COD_Fee) || 0) : 0;

    const extraKg = totals.weight > 1000 ? Math.ceil((totals.weight - 1000) / 1000) : 0;
    const totalFee = baseKgPrice + (extraKg * addKgCost) + codFee;

    return `
      <label id="cur-card-${idx}" class="courier-card" onclick="selectCourier('${cp.CourierName}', ${totalFee}, ${idx})" style="display:block; padding:12px; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:8px; cursor:pointer; background:#fff;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:10px;">
            <input type="radio" name="courierSelect" />
            <div>
              <strong style="white-space:nowrap;">${cp.CourierName}</strong>
            </div>
          </div>
          <div style="font-weight:700; color:#059669; font-size:16px;">LKR ${totalFee.toLocaleString()}</div>
        </div>
      </label>
    `;
  }).join("");
}

function selectCourier(name, fee, idx) {
  document.querySelectorAll(".courier-card").forEach(el => el.style.borderColor = "#e2e8f0");
  const card = document.getElementById(`cur-card-${idx}`);
  if (card) card.style.borderColor = "#059669";
  selectedCourier = { name, fee };
  updateStep3Totals();
}

function goToPersonalStep() {
  if (!validateCartStock()) return;
  const districtSel = document.getElementById("districtSelect");
  if (districtSel && !districtSel.value) return notify("Please select area.");
  if (!selectedCourier) return notify("Please select courier.");
  document.getElementById("checkoutStep3").classList.add("hidden");
  document.getElementById("checkoutStep4").classList.remove("hidden");
}

function copyText(text, btnId, doneLabel) {
  const done = () => {
    const b = document.getElementById(btnId);
    if (!b) return;
    const old = b.innerHTML;
    b.innerHTML = '<i class="fa-solid fa-check"></i> ' + doneLabel;
    setTimeout(() => { b.innerHTML = old; }, 1800);
  };
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
    done();
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(fallback);
  } else fallback();
}

function copyOrderId() {
  const id = document.getElementById("successOrderId").innerText;
  copyText(id, "copyIdBtn", "Copied!");
}

function copyOrderMessage() {
  const ta = document.getElementById("orderMessageText");
  copyText(ta.value, "copyMsgBtn", "Message copied!");
}

let placingOrder = false;

async function finalizeOrder() {
  if (placingOrder) return;
  if (!validateCartStock()) {
    backToCart();
    renderCartItems();
    return;
  }
  const name = document.getElementById("custName").value.trim();
  const address = document.getElementById("custAddress").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  const whatsapp = phone;   // one number is used as both Phone and WhatsApp
  const district = document.getElementById("districtSelect").value;

  if (!name || !address || !phone) return notify("Please fill all details.");
  if (!selectedCourier) return notify("Please select a courier company.");

  const totals = getCartTotals();
  const payRadio = document.querySelector('input[name="payMethod"]:checked');
  const payMethod = payRadio ? payRadio.value : "COD";

  // Voucher + Koko ගණනය (Sheets mode එකේදී server එක නැවත ගණනය කරනවා)
  const ch = computeCharges(totals.subtotal, Number(selectedCourier.fee) || 0, payMethod, appliedCoupon);
  if (appliedCoupon && ch.reason) {
    return notify("Your voucher cannot be used: " + ch.reason + "\nGo back to the cart to remove it, or change the payment method.");
  }
  const kokoFee = payMethod === "Koko" ? Math.round(ch.total * getConfigNumber("KOKO_FEE_PERCENT", 12) / 100) : 0;

  let order = {
    OrderID: "TIE-" + Math.floor(100000 + Math.random() * 900000),
    Date: new Date().toLocaleString(),
    CustomerName: name,
    Phone: phone,
    WhatsApp: whatsapp,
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

  // The order goes to the Google Sheet. The server re-calculates the prices and returns the real Order ID.
  placingOrder = true;
  const btn = document.getElementById("finalOrderBtn");
  const oldHtml = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Placing your order...'; }
  try {
    const res = await apiPost({ action: "addOrder", order });
    order = res.order;
  } catch (e) {
    notify("Sorry, we could not place your order.\n" + e.message + "\nPlease check your internet connection and try again.");
    return;
  } finally {
    placingOrder = false;
    if (btn) { btn.disabled = false; btn.innerHTML = oldHtml; }
  }

  const orderId = order.OrderID;
  const dateText = order.Date;
  const grandTotal = Number(order.Total);
  const courierFee = Number(order.CourierFee);
  let lines = totals.itemsDetail;
  try { lines = JSON.parse(order.ItemsJSON); } catch (e) {}
  const itemsTotal = lines.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);

  const sellerWa = String(getConfigValue("WHATSAPP_NUMBER", "94771037673")).replace(/\D/g, "");

  const itemLines = lines.map((i, n) =>
    `${n + 1}. ${i.name} x${i.qty} - LKR ${(Number(i.price) * i.qty).toLocaleString()}`).join("\n");
  const msg =
`*NEW ORDER*
*Order ID:* ${orderId}
*Date:* ${dateText}

*Customer Details*
Name: ${name}
Phone / WhatsApp: ${phone}
Address: ${address}
District: ${district}

*Items*
${itemLines}

*Payment:* ${payMethod}
*Courier:* ${order.CourierName}
*Items Total:* LKR ${itemsTotal.toLocaleString()}${Number(order.Discount) > 0 ? `
*Voucher (${order.CouponCode}):* - LKR ${Number(order.Discount).toLocaleString()}` : ""}
*Courier Fee:* LKR ${courierFee.toLocaleString()}${Number(order.KokoSurcharge) > 0 ? `
*Koko Service Charge:* LKR ${Number(order.KokoSurcharge).toLocaleString()}` : ""}
*GRAND TOTAL: LKR ${grandTotal.toLocaleString()}*`;
  const waUrl = `https://wa.me/${sellerWa}?text=${encodeURIComponent(msg)}`;

  // order is saved -> clear the cart (Buy Now keeps the normal cart untouched)
  if (buyNowItems) {
    buyNowItems = null;
  } else {
    localStorage.removeItem("tie_cart");
    cart = [];
  }
  updateBadges();

  // show "details received + Order ID" page BEFORE navigating to WhatsApp
  document.getElementById("checkoutStep1").classList.add("hidden");
  document.getElementById("checkoutNoticeStep").classList.add("hidden");
  document.getElementById("checkoutStep3").classList.add("hidden");
  document.getElementById("checkoutStep4").classList.add("hidden");
  document.getElementById("checkoutSuccessStep").classList.remove("hidden");
  document.getElementById("successOrderId").innerText = orderId;
  document.getElementById("successSellerNumber").innerText = "+" + sellerWa;
  document.getElementById("orderMessageText").value = msg.replace(/\*/g, "");
  document.getElementById("openWaBtn").href = waUrl;
  const title = document.getElementById("cartPageTitle");
  if (title) title.innerHTML = '<i class="fa-solid fa-circle-check"></i> Order Received';
  const cm = document.getElementById("cartModal");
  if (cm) cm.scrollTop = 0;
}
