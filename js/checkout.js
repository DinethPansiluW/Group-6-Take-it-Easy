

const CART_KEY = "tie_cart";          // same keys as script.js
const BUY_NOW_KEY = "tie_buynow";
const STEPS = ["checkoutStep1", "checkoutNoticeStep", "checkoutStep3", "checkoutStep4", "checkoutSuccessStep"];

// ---------- VARIABLES ----------
let cart = [];                // items of the normal cart
let buyNowItems = null;       // one item when the page was opened with "Buy now" (null = normal cart)
let storeData = { items: [], areas: [], couriers: [], courierPrices: [], config: [] };
let courierOptions = [];      // couriers shown for the chosen area: { name, fee }
let selectedCourier = null;   // one of courierOptions
let appliedCoupon = null;     // voucher the customer applied

// ---------- SMALL HELPERS ----------
function $(id) {
  return document.getElementById(id);
}

function money(n) {
  let amount = Number(n);
  if (isNaN(amount)) amount = 0;
  return "LKR " + amount.toLocaleString();
}

// Makes text safe to put inside HTML
function esc(text) {
  if (text === null || text === undefined) return "";
  let s = String(text);
  s = s.replace(/&/g, "&amp;");
  s = s.replace(/</g, "&lt;");
  s = s.replace(/>/g, "&gt;");
  s = s.replace(/"/g, "&quot;");
  s = s.replace(/'/g, "&#39;");
  return s;
}

// Google Drive images: ask for a small size so the page loads faster
function smallImage(url) {
  url = String(url).trim();
  if (url.indexOf("googleusercontent.com/d/") !== -1) {
    return url.split("=")[0] + "=w120";
  }
  return url;
}

function getCheckoutItems() {
  if (buyNowItems !== null) return buyNowItems;
  return cart;
}

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY));
    if (Array.isArray(saved)) return saved;
  } catch (e) {}
  return [];
}

function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
}

// Value from the "config" sheet
function getConfigValue(key, fallback) {
  for (let i = 0; i < storeData.config.length; i++) {
    const row = storeData.config[i];
    if (row.Key === key && row.Value !== "" && row.Value !== null && row.Value !== undefined) {
      return row.Value;
    }
  }
  return fallback;
}

function getPayMethod() {
  const radio = document.querySelector('input[name="payMethod"]:checked');
  if (radio) return radio.value;
  return "COD";
}

// Show one step and hide the others
function showStep(id) {
  for (let i = 0; i < STEPS.length; i++) {
    if (STEPS[i] === id) {
      $(STEPS[i]).classList.remove("hidden");
    } else {
      $(STEPS[i]).classList.add("hidden");
    }
  }
  window.scrollTo(0, 0);
}

// ---------- START ----------
// "Buy now": script.js saved the single item in sessionStorage
if (new URLSearchParams(location.search).get("buynow")) {
  try {
    const line = JSON.parse(sessionStorage.getItem(BUY_NOW_KEY));
    if (line) buyNowItems = [line];
  } catch (e) {}
}
if (buyNowItems === null) cart = loadCart();

if (buyNowItems !== null) {
  $("cartTitle").innerHTML = '<img class="icon" src="../assets/icons/bolt.png" alt="" /> Buy Now';
} else {
  $("cartTitle").innerHTML = '<img class="icon" src="../assets/icons/cart-shopping.png" alt="" /> Your Shopping Cart';
}
renderCartItems();
loadStoreData();

// Latest prices / stock / areas / couriers from the Google Sheet
async function loadStoreData() {
  try {
    const data = await TIE_API.get("getAll");
    if (data.items) storeData.items = data.items;
    if (data.areas) storeData.areas = data.areas;
    if (data.couriers) storeData.couriers = data.couriers;
    if (data.courierPrices) storeData.courierPrices = data.courierPrices;
    if (data.config) storeData.config = data.config;

    // the customer may already be on step 3 while this loads
    if (!$("checkoutStep3").classList.contains("hidden")) {
      populateDistricts();
      calculateCourierRates();
    }
  } catch (e) {
    console.log("Could not load the latest delivery data:", e.message);
  }
}

// ---------- STOCK ----------
// How many of this cart item can still be bought (variant stock or item stock)
function getLineAvailableStock(line) {
  let item = null;
  for (let i = 0; i < storeData.items.length; i++) {
    if (String(storeData.items[i].ID) === String(line.id)) item = storeData.items[i];
  }

  // item not found in the sheet: use the stock saved in the cart
  if (item === null) {
    if (isNaN(Number(line.stock))) return 9999;
    return Number(line.stock);
  }

  let variants = [];
  try {
    if (typeof item.SubVariants === "string") {
      variants = JSON.parse(item.SubVariants || "[]");
    } else if (item.SubVariants) {
      variants = item.SubVariants;
    }
  } catch (e) {}
  if (!Array.isArray(variants)) variants = [];

  // item has variants (size, colour...): use the stock of the chosen variant
  if (variants.length > 0) {
    for (let i = 0; i < variants.length; i++) {
      if (String(variants[i].name) === String(line.variant)) {
        let qty = Math.floor(Number(variants[i].qty));
        if (isNaN(qty) || qty < 0) qty = 0;
        return qty;
      }
    }
    return 0;
  }

  let stock = Math.floor(Number(item.Stock));
  if (isNaN(stock) || stock < 0) stock = 0;
  return stock;
}

// true when every item is in stock (otherwise shows a message and returns false)
function validateCartStock() {
  const items = getCheckoutItems();
  for (let i = 0; i < items.length; i++) {
    const line = items[i];
    let label = line.name;
    if (line.variant) label = label + " (" + line.variant + ")";

    const available = getLineAvailableStock(line);
    if (available <= 0) {
      alert(label + " is out of stock. Please remove it from your cart.");
      return false;
    }
    if (Number(line.qty) > available) {
      alert("Only " + available + " of " + label + " available. Please reduce the quantity.");
      return false;
    }
  }
  return true;
}

// ---------- STEP 1: CART ----------
function renderCartItems() {
  const items = getCheckoutItems();

  // cart is empty
  if (items.length === 0) {
    $("emptyCart").classList.remove("hidden");
    $("checkoutStep1").classList.add("hidden");
    return;
  }

  // cart has items
  $("emptyCart").classList.add("hidden");
  $("checkoutStep1").classList.remove("hidden");

  let html = "";

  for (let idx = 0; idx < items.length; idx++) {
    const c = items[idx];

    // only when the item has an image
    let imageHtml = "";
    if (c.image) {
      imageHtml = `<img class="cartThumb" src="${esc(smallImage(c.image))}" alt="" />`;
    }

    // only when the item has a variant
    let variantHtml = "";
    if (c.variant) {
      variantHtml = `<span class="cartChip">${esc(c.variant)}</span>`;
    }

    // no weight saved: use 350g
    let weight = Number(c.weight);
    if (!weight) weight = 350;

    html += `
      <div class="cartRow">
        ${imageHtml}
        <div class="cartMeta">
          <strong>${esc(c.name)}</strong>${variantHtml}
          <p class="mutedText">${money(c.price)} x ${c.qty} (${weight}g)</p>
          <button type="button" onclick="removeCartItem(${idx})" class="cartRemove"><img class="icon" src="../assets/icons/trash-can-red.png" alt="" /> Remove</button>
        </div>
        <div class="qtyControls">
          <button type="button" onclick="changeQty(${idx}, -1)" class="qtyBtn" aria-label="Less">-</button>
          <strong>${c.qty}</strong>
          <button type="button" onclick="changeQty(${idx}, 1)" class="qtyBtn" aria-label="More">+</button>
        </div>
      </div>`;
  }

  $("cartItemsContainer").innerHTML = html;

  const totals = getCartTotals();
  $("cartSubtotal").innerText = money(totals.subtotal);
  $("cartWeight").innerText = totals.weight + " g";
}

function changeQty(idx, change) {
  const items = getCheckoutItems();
  const line = items[idx];
  if (!line) return;

  // adding more: check the stock first
  if (change > 0) {
    const available = getLineAvailableStock(line);
    if (Number(line.qty) + change > available) {
      alert("Only " + available + " item(s) available in stock.");
      return;
    }
  }

  line.qty = line.qty + change;
  if (line.qty <= 0) items.splice(idx, 1);   // quantity 0: remove the item

  if (buyNowItems === null) saveCart();
  renderCartItems();
}

function removeCartItem(idx) {
  getCheckoutItems().splice(idx, 1);
  if (buyNowItems === null) saveCart();
  renderCartItems();
}

// Items total, parcel weight and the item list that is saved with the order
function getCartTotals() {
  const items = getCheckoutItems();
  let subtotal = 0;
  let weight = 0;
  const itemsDetail = [];

  for (let i = 0; i < items.length; i++) {
    const c = items[i];

    let itemWeight = Number(c.weight);
    if (!itemWeight) itemWeight = 350;

    let name = c.name;
    if (c.variant) name = name + " (" + c.variant + ")";

    subtotal = subtotal + Number(c.price) * c.qty;
    weight = weight + itemWeight * c.qty;
    itemsDetail.push({ id: c.id, name: name, variant: c.variant || "", qty: c.qty, price: c.price, cost: c.cost });
  }

  return { subtotal: subtotal, weight: weight, itemsDetail: itemsDetail };
}

// ---------- STEP 2: NOTICE ----------
function showVerificationNotice() {
  showStep("checkoutNoticeStep");
}

function backToCart() {
  showStep("checkoutStep1");
  renderCartItems();
}

function goToCourierStep() {
  showStep("checkoutStep3");
  populateDistricts();
  calculateCourierRates();
}

// ---------- STEP 3: AREA, PAYMENT, COURIER, VOUCHER ----------
function populateDistricts() {
  const select = $("districtSelect");
  const keep = select.value;   // keep the area the customer already chose

  // areas in the order of the "Position" column
  const areas = storeData.areas.slice();
  areas.sort(function (a, b) {
    let posA = Number(a.Position);
    let posB = Number(b.Position);
    if (!posA) posA = 99;
    if (!posB) posB = 99;
    return posA - posB;
  });

  let html = '<option value="">-- Choose Area / District --</option>';
  for (let i = 0; i < areas.length; i++) {
    if (areas[i].Active !== false) {
      html += `<option value="${esc(areas[i].Name)}">${esc(areas[i].Name)}</option>`;
    }
  }
  select.innerHTML = html;

  if (keep !== "") select.value = keep;
}

// Finds a courier company in the Couriers sheet by name (null if not found)
function findCourier(name) {
  const wanted = String(name).trim().toLowerCase();
  for (let i = 0; i < storeData.couriers.length; i++) {
    if (String(storeData.couriers[i].Name).trim().toLowerCase() === wanted) {
      return storeData.couriers[i];
    }
  }
  return null;
}

// Fill the courier list for the chosen area (called when the area or payment method changes)
function calculateCourierRates() {
  const district = $("districtSelect").value;
  const payMethod = getPayMethod();
  const totals = getCartTotals();
  const list = $("courierOptionsList");

  selectedCourier = null;
  courierOptions = [];

  // no area chosen yet
  if (district === "") {
    list.innerHTML = `<p class="mutedText">Please select an area first to view available courier options.</p>`;
    updateStep3Totals();
    return;
  }

  // extra kg after the first 1kg
  let extraKg = 0;
  if (totals.weight > 1000) extraKg = Math.ceil((totals.weight - 1000) / 1000);

  // couriers that have a price for this area
  for (let i = 0; i < storeData.courierPrices.length; i++) {
    const price = storeData.courierPrices[i];

    if (price.AreaName === district && Number(price.Price1Kg) > 0) {
      const courier = findCourier(price.CourierName);

      if (courier !== null) {
        // cost of each extra kg (100 if the sheet has none)
        let extraKgCost = Number(courier.AdditionalCostKg);
        if (!extraKgCost) extraKgCost = 100;

        // COD fee is added only for Cash on Delivery
        let codFee = 0;
        if (payMethod === "COD") {
          codFee = Number(courier.COD_Fee);
          if (!codFee) codFee = 0;
        }

        // fee = first 1kg + extra kg + COD fee
        const fee = Number(price.Price1Kg) + extraKg * extraKgCost + codFee;
        courierOptions.push({ name: price.CourierName, fee: fee });
      }
    }
  }

  // no courier delivers to this area
  if (courierOptions.length === 0) {
    list.innerHTML = `<p class="couponMsg err">Sorry, no courier company delivers to ${esc(district)} at the moment. Please choose another area.</p>`;
    updateStep3Totals();
    return;
  }

  let html = "";
  for (let i = 0; i < courierOptions.length; i++) {
    html += `
    <label class="courierCard">
      <input type="radio" name="courierSelect" onchange="selectCourier(${i})" />
      <span class="courierName">${esc(courierOptions[i].name)}</span>
      <span class="courierPrice">${money(courierOptions[i].fee)}</span>
    </label>`;
  }
  list.innerHTML = html;
  updateStep3Totals();
}

function selectCourier(i) {
  selectedCourier = courierOptions[i];
  updateStep3Totals();
}

// ----- voucher -----
// Voucher discount (same rules as couponDiscount_() in admin/Code.gs)
// Returns { discount: amount, reason: text when the voucher cannot be used }
function couponDiscount(c, itemsTotal, courierFee, payMethod) {
  if (c === null) return { discount: 0, reason: "" };

  if (c.Status && c.Status !== "Active") {
    return { discount: 0, reason: "This voucher is not active." };
  }

  const minOrder = Number(c.MinOrder) || 0;
  if (itemsTotal < minOrder) {
    return { discount: 0, reason: "Minimum order of LKR " + minOrder.toLocaleString() + " is needed for this voucher." };
  }

  // voucher can be limited to one payment method
  let appliesTo = c.AppliesTo;
  if (!appliesTo) appliesTo = "All";
  if (appliesTo !== "All" && appliesTo !== payMethod) {
    return { discount: 0, reason: "This voucher is valid only when you pay with " + appliesTo + "." };
  }

  let discount = 0;
  if (c.Type === "percentage") {
    discount = Math.round(itemsTotal * Number(c.Value) / 100);
  } else if (c.Type === "fixed") {
    discount = Math.min(Number(c.Value) || 0, itemsTotal);
  } else if (c.Type === "free_delivery") {
    discount = courierFee;
  } else if (c.Type === "delivery_discount") {
    discount = Math.min(Number(c.Value) || 0, courierFee);
  }

  // discount can not be more than the whole bill
  if (discount > itemsTotal + courierFee) discount = itemsTotal + courierFee;
  if (discount < 0) discount = 0;

  return { discount: discount, reason: "" };
}

async function applyCoupon() {
  const code = $("couponInput").value.trim().toUpperCase();
  appliedCoupon = null;

  if (code !== "") {
    try {
      const response = await TIE_API.post({ action: "checkCoupon", code: code });   // checked on the server
      appliedCoupon = response.coupon;
    } catch (e) {
      updateStep3Totals();
      $("couponMsg").innerText = e.message;
      $("couponMsg").className = "couponMsg err";
      return;
    }
  }
  updateStep3Totals();
}

// Update all the amounts and the voucher message in step 3
function updateStep3Totals() {
  const totals = getCartTotals();
  const payMethod = getPayMethod();

  let courierFee = 0;
  if (selectedCourier !== null) courierFee = Number(selectedCourier.fee);

  const result = couponDiscount(appliedCoupon, totals.subtotal, courierFee, payMethod);
  const grandTotal = totals.subtotal + courierFee - result.discount;

  $("step3ItemsTotal").innerText = money(totals.subtotal);
  $("step3CourierFee").innerText = money(courierFee);
  $("step3GrandTotal").innerText = money(grandTotal);

  // voucher discount row
  if (result.discount > 0) {
    $("step3DiscountRow").classList.remove("hidden");
  } else {
    $("step3DiscountRow").classList.add("hidden");
  }
  $("step3Discount").innerText = "- " + money(result.discount);

  // message under the voucher box
  let text = "";
  let cssClass = "";
  if (appliedCoupon !== null) {
    let appliesTo = appliedCoupon.AppliesTo;
    if (!appliesTo) appliesTo = "All";
    const minOrder = Number(appliedCoupon.MinOrder) || 0;

    if (appliesTo !== "All" && appliesTo !== payMethod && totals.subtotal >= minOrder) {
      text = "Voucher " + appliedCoupon.Code + " saved. It will be applied when you choose " + appliesTo + " as your payment method.";
      cssClass = "warn";
    } else if (result.reason !== "") {
      text = result.reason;
      cssClass = "err";
    } else if (appliedCoupon.Type === "free_delivery" || appliedCoupon.Type === "delivery_discount") {
      text = "Voucher " + appliedCoupon.Code + " applied. The delivery discount is applied at checkout.";
      cssClass = "ok";
    } else {
      text = "Voucher " + appliedCoupon.Code + " applied: - " + money(result.discount);
      cssClass = "ok";
    }
  }
  $("couponMsg").innerText = text;
  $("couponMsg").className = "couponMsg " + cssClass;
}

function goToPersonalStep() {
  if (!validateCartStock()) return;
  if ($("districtSelect").value === "") {
    alert("Please select area.");
    return;
  }
  if (selectedCourier === null) {
    alert("Please select courier.");
    return;
  }
  showStep("checkoutStep4");
}

// ---------- STEP 4: PLACE THE ORDER ----------
async function finalizeOrder() {
  if (!validateCartStock()) {
    backToCart();
    return;
  }

  const name = $("custName").value.trim();
  const address = $("custAddress").value.trim();
  const phone = $("custPhone").value.trim();   // one number is used as both Phone and WhatsApp
  const district = $("districtSelect").value;

  if (name === "" || address === "" || phone === "") {
    alert("Please fill all details.");
    return;
  }
  if (selectedCourier === null) {
    alert("Please select a courier company.");
    return;
  }

  const totals = getCartTotals();
  const payMethod = getPayMethod();
  const courierFee = Number(selectedCourier.fee);

  // voucher amount (the server calculates it again)
  const result = couponDiscount(appliedCoupon, totals.subtotal, courierFee, payMethod);
  if (appliedCoupon !== null && result.reason !== "") {
    alert("Your voucher cannot be used: " + result.reason + "\nChange the payment method or remove the voucher code.");
    return;
  }
  const grandTotal = totals.subtotal + courierFee - result.discount;

  let couponCode = "";
  if (result.discount > 0) couponCode = appliedCoupon.Code;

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
    Total: grandTotal,
    AdditionalCost: 0,
    TrackingNumber: "",
    Status: "Placed",
    CouponCode: couponCode,
    Discount: result.discount,
    KokoSurcharge: 0,   // Koko removed (kept as 0 so the sheet columns stay filled)
    KokoFee: 0
  };

  // Send the order to the Google Sheet. The server calculates the prices again and returns the real Order ID.
  const button = $("finalOrderBtn");
  button.disabled = true;   // stops a double click
  try {
    const response = await TIE_API.post({ action: "addOrder", order: order });
    order = response.order;
  } catch (e) {
    button.disabled = false;
    alert("Sorry, we could not place your order.\n" + e.message + "\nPlease check your internet connection and try again.");
    return;
  }
  button.disabled = false;

  // ----- WhatsApp message -----
  let lines = totals.itemsDetail;
  try { lines = JSON.parse(order.ItemsJSON); } catch (e) {}

  let itemsTotal = 0;
  let itemLines = "";
  for (let i = 0; i < lines.length; i++) {
    const lineTotal = Number(lines[i].price) * Number(lines[i].qty);
    itemsTotal = itemsTotal + lineTotal;
    itemLines += (i + 1) + ". " + lines[i].name + " x" + lines[i].qty + " - " + money(lineTotal);
    if (i < lines.length - 1) itemLines += "\n";
  }

  let voucherLine = "";
  if (Number(order.Discount) > 0) {
    voucherLine = "\n*Voucher (" + order.CouponCode + "):* - " + money(order.Discount);
  }

  const sellerWa = String(getConfigValue("WHATSAPP_NUMBER", "94771037673")).replace(/\D/g, "");   // numbers only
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
*Items Total:* ${money(itemsTotal)}${voucherLine}
*Courier Fee:* ${money(order.CourierFee)}
*GRAND TOTAL: ${money(order.Total)}*`;

  // the order is saved: clear the cart ("Buy now" leaves the normal cart alone)
  if (buyNowItems !== null) {
    buyNowItems = null;
    try { sessionStorage.removeItem(BUY_NOW_KEY); } catch (e) {}
  } else {
    try { localStorage.removeItem(CART_KEY); } catch (e) {}
    cart = [];
  }

  // show the Order ID BEFORE the customer goes to WhatsApp
  showStep("checkoutSuccessStep");
  $("cartTitle").innerHTML = '<img class="icon" src="../assets/icons/circle-check.png" alt="" /> Order Received';
  $("successOrderId").innerText = order.OrderID;
  $("successSellerNumber").innerText = "+" + sellerWa;
  $("orderMessageText").value = msg.split("*").join("");   // plain text copy (no * signs)
  $("openWaBtn").href = "https://wa.me/" + sellerWa + "?text=" + encodeURIComponent(msg);
}

// ---------- STEP 5: COPY BUTTONS ----------
function copyText(text, buttonId, doneLabel) {
  if (!navigator.clipboard) {
    alert("Could not copy. Please copy it by hand.");
    return;
  }

  const button = $(buttonId);
  const oldHtml = button.innerHTML;

  navigator.clipboard.writeText(text).then(function () {
    button.innerHTML = doneLabel;   // "Copied!" for a moment
    setTimeout(function () { button.innerHTML = oldHtml; }, 1800);
  }).catch(function () {
    alert("Could not copy. Please copy it by hand.");
  });
}

function copyOrderId() {
  copyText($("successOrderId").innerText, "copyIdBtn", "Copied!");
}

function copyOrderMessage() {
  copyText($("orderMessageText").value, "copyMsgBtn", "Message copied!");
}
