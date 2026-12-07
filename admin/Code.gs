// Take it Easy.lk - API for the shop and checkout page
// Needs these tabs in the Sheet: Items, Config, Couriers, Areas, Coupons, Orders

const TIMEZONE = "Asia/Colombo";
const DEFAULT_WEIGHT_G = 350;
const DEFAULT_EXTRA_KG_COST = 100;
const PAYMENTS = ["COD", "Bank Transfer"];

const TABLES_ = {
  items:    { sheet: "Items" },
  config:   { sheet: "Config" },
  couriers: { sheet: "Couriers", key: "Name" },
  areas:    { sheet: "Areas", key: "AreaName" },
  coupons:  { sheet: "Coupons" },
  orders:   { sheet: "Orders", numeric: ["CourierFee", "Discount", "KokoSurcharge", "KokoFee", "Total", "AdditionalCost"] }
};

/* ---------- entry points ---------- */

function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action;
    if (action === "getAll") return json_(Object.assign({ ok: true }, getPublicData_()));
    return json_({ ok: true, msg: "Take it Easy.lk API is running" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (p.action === "checkCoupon") return json_(checkCoupon_(p.code));
    if (p.action === "addOrder") return withLock_(function () { return json_(addOrder_(p.order || {})); });
    return json_({ ok: false, error: "Unknown action" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// One order at a time
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- read / write Sheet ---------- */

// Read a tab as a list of objects
function readTable_(key) {
  const t = TABLES_[key], sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(String), tz = Session.getScriptTimeZone();
  const ki = Math.max(0, h.indexOf(t.key || h[0]));
  return v.slice(1).filter(function (r) { return r[ki] !== "" && r[ki] !== null; }).map(function (r) {
    const o = {};
    h.forEach(function (k, i) { o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], tz, "yyyy-MM-dd'T'HH:mm") : r[i]; });
    if (key === "items") o.Images = parseImages_(o.Images);
    return o;
  });
}

function parseImages_(v) {
  if (Array.isArray(v)) return v;
  const s = String(v || "").trim(); if (!s) return [];
  try { const a = JSON.parse(s); if (Array.isArray(a)) return a.map(String).filter(Boolean); } catch (e) {}
  return s.split(/[\n|]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}

// Write rows (numbers stay numbers, other columns stay text)
function writeRows_(sh, numeric, head, startRow, rows) {
  const data = rows.map(function (r) { return head.map(function (c) { return r[c] === undefined || r[c] === null ? "" : r[c]; }); });
  head.forEach(function (c, i) {
    const col = sh.getRange(startRow, i + 1, data.length, 1);
    if (numeric.indexOf(c) === -1) col.setNumberFormat("@"); else col.clearFormat();
  });
  sh.getRange(startRow, 1, data.length, head.length).setValues(data);
}

/* ---------- getAll ---------- */

function getPublicData_() {
  // Hide cost from customers
  const items = readTable_("items").map(function (it) {
    const o = Object.assign({}, it);
    delete o.Cost; delete o.FolderID; delete o.FolderURL;
    o.SubVariants = JSON.stringify(parseVariants_(o.SubVariants).map(function (v) { const c = Object.assign({}, v); delete c.cost; return c; }));
    return o;
  });

  // Areas + courier price of each area
  const areas = [], courierPrices = [];
  readTable_("areas").forEach(function (a) {
    if (String(a.InShop).toLowerCase() === "no") return;
    areas.push({ Name: a.AreaName, AreaName: a.AreaName, Position: areas.length + 1, Active: true });
    const prices = parsePrices_(a.Prices);
    Object.keys(prices).forEach(function (courier) {
      if (Number(prices[courier]) > 0) courierPrices.push({ AreaName: a.AreaName, CourierName: courier, Price1Kg: Number(prices[courier]) });
    });
  });

  const couriers = readTable_("couriers").filter(function (c) { return c.Status !== "Inactive"; });
  const config = readTable_("config").filter(function (r) { return !/pass|secret|token/i.test(String(r.Key)); });
  return { items: items, areas: areas, couriers: couriers, courierPrices: courierPrices, config: config };
}

/* ---------- coupon ---------- */

function checkCoupon_(code) {
  code = String(code || "").trim().toUpperCase();
  if (!code) throw new Error("Please enter a voucher code.");
  const c = findCoupon_(code);
  if (!c) throw new Error("This voucher code is not valid.");
  if (!couponIsLive_(c)) throw new Error("This voucher is not active.");

  // Names that checkout.js understands
  const typeMap = { percent: "percentage", fixed: "fixed", freeship: "free_delivery" };
  return {
    ok: true,
    coupon: {
      Code: String(c.Code).toUpperCase(),
      Type: typeMap[c.Type] || "percentage",
      Value: Number(c.Value) || 0,
      MinOrder: Number(c.MinOrder) || 0,
      AppliesTo: (!c.Payment || c.Payment === "ALL") ? "All" : c.Payment,
      Status: "Active"
    }
  };
}

function findCoupon_(code) {
  return readTable_("coupons").filter(function (r) { return String(r.Code).trim().toUpperCase() === code; })[0] || null;
}

function couponIsLive_(c) {
  const a = c.Active;
  if (a === false || a === 0 || a === "0" || String(a).toLowerCase() === "false") return false;
  const today = today_(), s = String(c.Start || "").slice(0, 10), e = String(c.End || "").slice(0, 10);
  return (!s || today >= s) && (!e || today <= e);
}

function couponDiscount_(c, itemsTotal, courierFee, payMethod) {
  const minOrder = Number(c.MinOrder) || 0;
  if (itemsTotal < minOrder) return { discount: 0, reason: "Minimum order of LKR " + minOrder + " is needed for this voucher." };
  if (c.Payment && c.Payment !== "ALL" && c.Payment !== payMethod) {
    return { discount: 0, reason: "This voucher is valid only when you pay with " + c.Payment + "." };
  }
  let d = 0;
  if (c.Type === "percent") d = Math.round(itemsTotal * (Number(c.Value) || 0) / 100);
  else if (c.Type === "fixed") d = Math.min(Number(c.Value) || 0, itemsTotal);
  else if (c.Type === "freeship") d = courierFee;
  return { discount: Math.max(0, Math.min(d, itemsTotal + courierFee)), reason: "" };
}

/* ---------- addOrder ---------- */

function addOrder_(o) {
  // Customer details
  const name = cleanText_(o.CustomerName, 100);
  const address = cleanText_(o.Address, 300);
  const phone = cleanText_(o.Phone, 20);
  const district = cleanText_(o.District, 100);
  const payMethod = String(o.PaymentMethod || "");
  if (!name || !address || !phone) throw new Error("Please fill all details.");
  if (phone.replace(/\D/g, "").length < 9) throw new Error("Please enter a valid phone number.");
  if (PAYMENTS.indexOf(payMethod) === -1) throw new Error("Unknown payment method.");

  // Items (price, cost, weight, stock come from the Sheet)
  let lines = [];
  try { lines = JSON.parse(o.ItemsJSON || "[]"); } catch (e) { lines = []; }
  if (!Array.isArray(lines) || lines.length === 0) throw new Error("Your cart is empty.");
  if (lines.length > 50) throw new Error("Too many items in one order.");

  const sheetItems = readTable_("items");
  const used = {};
  const detail = [];
  let subtotal = 0, weight = 0;

  lines.forEach(function (ln) {
    const qty = Math.floor(Number(ln.qty));
    if (!(qty >= 1 && qty <= 999)) throw new Error("Invalid quantity.");
    const item = sheetItems.filter(function (r) { return String(r.ID) === String(ln.id); })[0];
    if (!item) throw new Error("An item in your cart is no longer available. Please refresh the page.");

    const vars = parseVariants_(item.SubVariants);
    const variantName = String(ln.variant || "");
    let v = null, stock, price, cost, w;
    if (vars.length) {
      v = vars.filter(function (x) { return String(x.name) === variantName; })[0];
      if (!v) throw new Error(item.Name + " (" + variantName + ") is no longer available.");
      stock = Math.max(0, Math.floor(Number(v.qty)) || 0);
      price = salePrice_(item, v.price, v.dprice);
      cost = Number(v.cost || item.Cost) || 0;
      w = Number(v.weight || item.Weight_g || DEFAULT_WEIGHT_G);
    } else {
      stock = Math.max(0, Math.floor(Number(item.Stock)) || 0);
      price = salePrice_(item, item.Price, item.DiscountPrice);
      cost = Number(item.Cost) || 0;
      w = Number(item.Weight_g || DEFAULT_WEIGHT_G);
    }

    // Stock check
    const label = item.Name + (v ? " (" + v.name + ")" : "");
    const key = item.ID + "|" + (v ? v.name : "");
    used[key] = (used[key] || 0) + qty;
    if (stock <= 0) throw new Error(label + " is out of stock. Please remove it from your cart.");
    if (used[key] > stock) throw new Error("Only " + stock + " of " + label + " available. Please reduce the quantity.");

    subtotal += price * qty;
    weight += w * qty;
    detail.push({ id: item.ID, name: label, variant: v ? v.name : "", qty: qty, price: price, cost: cost });
  });

  // Courier fee
  const area = readTable_("areas").filter(function (a) {
    return a.AreaName === district && String(a.InShop).toLowerCase() !== "no";
  })[0];
  if (!area) throw new Error("Delivery is not available to this area.");

  const wanted = String(o.CourierName || "").trim().toLowerCase();
  const courier = readTable_("couriers").filter(function (c) {
    return String(c.Name).trim().toLowerCase() === wanted && c.Status !== "Inactive";
  })[0];
  if (!courier) throw new Error("The selected courier is not available. Please choose another one.");

  const prices = parsePrices_(area.Prices);
  let base = 0;
  Object.keys(prices).forEach(function (k) { if (k.trim().toLowerCase() === wanted) base = Number(prices[k]) || 0; });
  if (!(base > 0)) throw new Error("This courier does not deliver to " + district + ".");

  const extraKg = weight > 1000 ? Math.ceil((weight - 1000) / 1000) : 0;
  const extraKgCost = Number(courier.AdditionalCostKg) || DEFAULT_EXTRA_KG_COST;
  const codFee = payMethod === "COD" ? (Number(courier.COD_Fee) || 0) : 0;
  const courierFee = base + extraKg * extraKgCost + codFee;

  // Voucher
  let couponCode = "", discount = 0;
  const wantedCode = String(o.CouponCode || "").trim().toUpperCase();
  if (wantedCode) {
    const c = findCoupon_(wantedCode);
    if (!c || !couponIsLive_(c)) throw new Error("Voucher " + wantedCode + " is no longer valid.");
    const r = couponDiscount_(c, subtotal, courierFee, payMethod);
    if (r.reason) throw new Error(r.reason);
    discount = r.discount;
    if (discount > 0) couponCode = String(c.Code).toUpperCase();
  }

  // Save order
  const sh = SpreadsheetApp.getActive().getSheetByName(TABLES_.orders.sheet);
  if (!sh || sh.getLastRow() === 0) throw new Error("Orders tab was not found in the Google Sheet.");
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);

  const order = {
    OrderID: newOrderId_(sh, head),
    Date: Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm"),
    CustomerName: name,
    Phone: phone,
    WhatsApp: phone,
    Address: address,
    District: district,
    PaymentMethod: payMethod,
    ItemsJSON: JSON.stringify(detail),
    CourierName: courier.Name,
    CourierFee: courierFee,
    CouponCode: couponCode,
    Discount: discount,
    Total: subtotal + courierFee - discount,
    AdditionalCost: 0,
    TrackingNumber: "",
    Status: "Placed"
  };
  writeRows_(sh, TABLES_.orders.numeric, head, sh.getLastRow() + 1, [order]);
  return { ok: true, order: order };
}

/* ---------- helpers ---------- */

// New order id like TIE-123456 (never repeats)
function newOrderId_(sh, head) {
  const col = head.indexOf("OrderID") + 1, taken = {};
  if (col > 0 && sh.getLastRow() > 1) {
    sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { taken[String(r[0])] = true; });
  }
  let id;
  do { id = "TIE-" + Math.floor(100000 + Math.random() * 900000); } while (taken[id]);
  return id;
}

// Sale price is used only inside its date range
function salePrice_(item, base, disc) {
  base = Number(base) || 0; disc = Number(disc) || 0;
  const today = today_(), s = String(item.DiscountStart || "").slice(0, 10), e = String(item.DiscountEnd || "").slice(0, 10);
  return (disc > 0 && disc < base && (!s || today >= s) && (!e || today <= e)) ? disc : base;
}

function today_() { return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd"); }

function parseVariants_(v) {
  if (Array.isArray(v)) return v;
  try { const a = JSON.parse(String(v || "[]")); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

// Areas "Prices" cell, e.g. {"SL Post":200}
function parsePrices_(v) {
  try { const o = JSON.parse(String(v || "{}")); return (o && typeof o === "object" && !Array.isArray(o)) ? o : {}; } catch (e) { return {}; }
}

function cleanText_(v, max) {
  return String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
