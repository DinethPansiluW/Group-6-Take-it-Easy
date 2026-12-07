/* =====================================================================
   Code.gs  –  Google Apps Script backend for the Take it Easy.lk admin
   ---------------------------------------------------------------------
   Handles: Items (+ Google Drive folder per item, categories) · Config ·
            Couriers · Areas · Coupons · Orders (status / tracking / extra cost / delete)
            + the PUBLIC shop API: getAll (GET) · checkCoupon · addOrder (POST, no password)

   SETUP (one time)
   1) Open your Google Sheet -> Extensions -> Apps Script.
   2) Delete everything in Code.gs, paste this whole file, Save.
   3) Select the function  setup  and press Run (allow permissions). It does everything for you:
        - creates the tabs Items · Config · Couriers · Areas · Coupons · Orders (row 1 = column names from TABLES_ below)
        - sets the admin password to  123  (Script property ADMIN_PASS; change DEFAULT_ADMIN_PASS below or the property to use another one)
        - fills EMPTY tabs with a few demo rows (5 items, 5 areas, 5 couriers, 5 coupons, 5 config rows, 5 orders)
      Run it again any time: tabs that already have data are left alone.
      (No folder id needed: the script finds or creates the Drive folder "HTML web project" in My Drive by itself.)
   4) Couriers : Name | TrackingURL | Status | AdditionalCostKg | COD_Fee
       Areas    : AreaName | Prices | InShop      (Prices = {"SL Post":200,...} = 1st-kg price per courier; 0 or missing = no delivery)
       Delivery cost = area price of the courier (1st kg) + (kg above 1, rounded UP) x AdditionalCostKg + COD_Fee (Cash on Delivery only).
   5) Remove all the demo data?  Run  clearAllData  (DELETES all rows in all 6 tabs, headers stay).
      Fresh demo data again?  Run  resetAndSeedDemoData  (clears everything, then adds the demo rows).
   6) Deploy -> New deployment -> Web app
        Execute as: Me      Who has access: Anyone
      Paste the /exec link into config.js (API_URL).
   7) After changing this file: Deploy -> Manage deployments -> Edit ->
      Version: New version -> Deploy (the link stays the same).

   ITEM NUMBER
   The server creates it (ITM-201, ITM-202 …). It is the PRIMARY KEY of the
   Items tab and is never reused or edited.

   DRIVE FOLDERS
   My Drive / HTML web project / <ItemNumber>_<Item name>  e.g.  ITM-205_Wireless Earbuds
   Every photo of that item (and its variants) is saved inside its folder.
   Renaming the item renames the folder. Removing the item moves its
   folder to the Drive bin (you can still restore it from there).
   ===================================================================== */

const MAIN_FOLDER_NAME = "HTML web project";   // main Drive folder (found or created automatically in My Drive)
const MAIN_FOLDER_ID_FALLBACK = "";   // optional: paste a folder ID here to use a different folder instead
const ID_PREFIX = "ITM-";
const ID_START  = 200;                // first generated number is 201
const DEFAULT_ADMIN_PASS = "123";     // admin password used by setup() and as a fallback when the ADMIN_PASS script property is empty

/* ---------- table definitions (the tabs + these column names must already exist in the Sheet) ---------- */
const TABLES_ = {
  items: {
    sheet: "Items",
    cols: ["ID", "Name", "Category", "Price", "Cost", "Weight_g", "Stock", "Description", "ImageURL", "Images", "SubVariants", "FolderID", "FolderURL"],
    numeric: ["Price", "Cost", "Weight_g", "Stock"],
    optional: ["FolderID", "FolderURL"]          // the item still saves when these two columns are missing
  },
  config:   { sheet: "Config",   cols: ["Key", "Value"], numeric: [] },
  couriers: { sheet: "Couriers", key: "Name", cols: ["Name", "TrackingURL", "Status", "AdditionalCostKg", "COD_Fee"],
              numeric: ["AdditionalCostKg", "COD_Fee"] },   // Status = Active / Inactive. Extra columns you already have are kept.
  areas:    { sheet: "Areas",    key: "AreaName", cols: ["AreaName", "Prices", "InShop"], numeric: [] },                 // one row per delivery area; Prices = JSON {courier: 1st-kg price}
  coupons:  { sheet: "Coupons",  cols: ["Code", "Type", "Value", "MinOrder", "Payment", "Start", "End", "Active"], numeric: ["Value", "MinOrder"] },
  // Orders are created by the shop. Missing columns are only ADDED (empty), existing orders are never rewritten.
  orders:   { sheet: "Orders",   cols: ["OrderID", "Date", "CustomerName", "Phone", "WhatsApp", "Address", "District", "PaymentMethod", "ItemsJSON", "CourierName", "CourierFee",
                                        "CouponCode", "Discount", "KokoSurcharge", "KokoFee", "Total", "AdditionalCost", "TrackingNumber", "Status"], numeric: [] }
};
const ORDER_STATUSES_ = ["To be processed", "Order Accept", "Ready", "Hand over to courier", "Delivered", "Delivery Failed", "Declined"];
const WRITABLE_ = ["config", "couriers", "areas", "coupons"];   // generic saveTable (items use saveItem / deleteItem)

/* ---------- run ONCE from the editor: creates the tabs, sets the password, adds a few demo rows ---------- */
const SEED_ = { items: 5, orders: 5, areas: 5, coupons: 5 };       // demo rows per tab (couriers 5, config 5)

function setup() {
  PropertiesService.getScriptProperties().setProperty("ADMIN_PASS", DEFAULT_ADMIN_PASS);
  ensureSheets_();
  const n = seedAll_();
  SpreadsheetApp.getActive().toast("Tabs ready · " + n + " demo rows added · admin password = " + DEFAULT_ADMIN_PASS, "Setup done", 10);
}

/* DELETES every data row of all 6 tabs (header rows stay, tabs stay). Run it from the editor to remove all the demo data. */
function clearAllData() {
  withLock_(function () {
    const n = clearRows_();
    SpreadsheetApp.getActive().toast(n + " row(s) deleted from all tabs", "Data cleared", 8);
  });
}
// clearRows_(): empties the data rows of every tab, returns how many rows were removed.
function clearRows_() {
  let n = 0;
  Object.keys(TABLES_).forEach(function (k) {
    const sh = SpreadsheetApp.getActive().getSheetByName(TABLES_[k].sheet);
    if (sh && sh.getLastRow() > 1) { n += sh.getLastRow() - 1; sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent(); }
  });
  return n;
}

/* DELETES every data row of all 6 tabs and adds fresh demo data. */
function resetAndSeedDemoData() {
  withLock_(function () {
    ensureSheets_();
    clearRows_();
    const n = seedAll_();
    SpreadsheetApp.getActive().toast(n + " demo rows added", "Reset done", 8);
  });
}

// ensureSheets_(): every tab (Items, Config, Couriers, Areas, Coupons, Orders) exists and has its header row.
function ensureSheets_() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(TABLES_).forEach(function (k) {
    const t = TABLES_[k];
    const sh = ss.getSheetByName(t.sheet) || ss.insertSheet(t.sheet);
    ensureHeaders_(sh, t);
  });
}
// ensureHeaders_(): writes the header row on an empty tab; on a tab with data it only APPENDS missing columns.
function ensureHeaders_(sh, t) {
  if (sh.getLastRow() === 0 || sh.getLastColumn() === 0) {
    sh.getRange(1, 1, 1, t.cols.length).setValues([t.cols]).setFontWeight("bold").setBackground("#e2e8f0");
    sh.setFrozenRows(1);
    return t.cols.slice();
  }
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  let changed = false;
  t.cols.forEach(function (c) { if (head.indexOf(c) === -1) { head.push(c); changed = true; } });
  if (changed) sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold").setBackground("#e2e8f0");
  return head;
}

/* ---------- demo data (same fixed numbers every time, so a re-run gives the same shop) ---------- */
function rng_(seed) {                                         // small seeded random generator (mulberry32)
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// seedAll_(): fills every tab that has no data rows yet. Returns how many rows were added.
function seedAll_() {
  const rnd = rng_(20261205);
  const pick = function (a) { return a[Math.floor(rnd() * a.length)]; };
  const between = function (lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); };
  const empty = function (k) { return sheetOf_(TABLES_[k]).getLastRow() < 2; };
  const put = function (k, rows) {
    const t = TABLES_[k], sh = sheetOf_(t), head = headers_(sh);
    writeRows_(sh, t, head, 2, rows); return rows.length;
  };
  let added = 0;

  // ----- Config -----
  const CATS = ["Electronics", "Home & Kitchen", "Fashion", "Beauty & Health", "Toys & Games", "Sports & Outdoor", "Office & Stationery", "Car & Bike"];
  if (empty("config")) added += put("config", [
    { Key: "CATEGORIES", Value: JSON.stringify(CATS) },
    { Key: "KOKO_SURCHARGE_PERCENT", Value: 14 },
    { Key: "KOKO_FEE_PERCENT", Value: 12 },
    { Key: "WHATSAPP_NUMBER", Value: "94771037673" },
    { Key: "SHOP_NAME", Value: "Take it Easy.lk" }
  ]);

  // ----- Couriers -----
  const COURIERS = [
    { Name: "SL Post",       TrackingURL: "https://www.slpost.gov.lk/", Status: "Active", AdditionalCostKg: 100, COD_Fee: 0,  base: 0 },
    { Name: "Domex",         TrackingURL: "https://domex.lk/",          Status: "Active", AdditionalCostKg: 80,  COD_Fee: 50, base: 40 },
    { Name: "Pronto",        TrackingURL: "https://www.pronto.lk/",     Status: "Active", AdditionalCostKg: 90,  COD_Fee: 60, base: 70 },
    { Name: "Daraz Express", TrackingURL: "https://www.daraz.lk/",      Status: "Active", AdditionalCostKg: 100, COD_Fee: 40, base: 100 },
    { Name: "Koombiyo",      TrackingURL: "https://www.koombiyodelivery.lk/", Status: "Active", AdditionalCostKg: 90, COD_Fee: 50, base: 60 }
  ];
  if (empty("couriers")) added += put("couriers", COURIERS);

  // ----- Areas (Prices = 1st-kg price per courier, 0 = that courier does not deliver there) -----
  const AREAS = [["Colombo 1 - 15", 0], ["Colombo Other", 20], ["Gampaha District", 30], ["Kalutara District", 40], ["Kandy", 60], ["Galle", 70], ["Matara", 80],
    ["Kurunegala", 60], ["Anuradhapura", 90], ["Jaffna", 130], ["Batticaloa", 120], ["Trincomalee", 120], ["Badulla", 100], ["Nuwara Eliya", 90], ["Ratnapura", 70],
    ["Kegalle", 60], ["Matale", 60], ["Hambantota", 90], ["Puttalam", 70], ["Polonnaruwa", 90], ["Ampara", 120], ["Monaragala", 110], ["Kilinochchi", 140], ["Mannar", 140], ["Vavuniya", 130]];
  const areaRows = AREAS.slice(0, SEED_.areas).map(function (a) {
    const prices = {};
    COURIERS.forEach(function (c, i) { prices[c.Name] = (i === 3 && a[1] >= 120 && false) ? 0 : 200 + a[1] + c.base + between(0, 4) * 10; });   // Daraz Express skips the far areas
    return { AreaName: a[0], Prices: JSON.stringify(prices), InShop: "Yes", _p: prices };
  });
  if (empty("areas")) added += put("areas", areaRows);

  // ----- Items -----
  const NAMES = {
    "Electronics": ["Wireless Earbuds", "Bluetooth Speaker", "Power Bank", "USB-C Cable", "Smart Watch", "Phone Stand", "LED Desk Lamp", "Webcam", "Gaming Mouse", "Mechanical Keyboard"],
    "Home & Kitchen": ["Non-stick Pan", "Electric Kettle", "Rice Cooker", "Storage Box Set", "Knife Set", "Water Bottle", "Lunch Box", "Wall Clock", "Cushion Cover", "Bath Towel Set"],
    "Fashion": ["Cotton T-Shirt", "Denim Jeans", "Canvas Sneakers", "Leather Wallet", "Sunglasses", "Backpack", "Baseball Cap", "Wrist Watch", "Hand Bag", "Hoodie"],
    "Beauty & Health": ["Face Wash", "Moisturizer", "Hair Dryer", "Massage Gun", "Vitamin C Serum", "Sunscreen SPF50", "Electric Trimmer", "Yoga Mat", "Hand Cream", "Lip Balm Set"],
    "Toys & Games": ["Building Blocks", "Remote Car", "Puzzle 1000pc", "Board Game", "Soft Toy Bear", "Art Kit", "Water Gun", "Card Game", "Play Dough Set", "Kids Drone"],
    "Sports & Outdoor": ["Football", "Cricket Bat", "Badminton Racket Set", "Skipping Rope", "Dumbbell Pair", "Camping Torch", "Gym Gloves", "Cycling Helmet", "Resistance Bands", "Sports Bottle"],
    "Office & Stationery": ["Notebook A5", "Gel Pen Pack", "Desk Organizer", "Stapler", "Sticky Notes", "Laptop Sleeve", "Highlighter Set", "File Folder", "Whiteboard", "Calculator"],
    "Car & Bike": ["Phone Holder", "Seat Cover", "Car Vacuum Cleaner", "Tyre Inflator", "Bike Light", "Helmet Lock", "Dash Cam", "Car Perfume", "Microfibre Cloth", "Jump Starter"]
  };
  const TAGS = ["Pro", "Mini", "Plus", "Lite", "Max", "Classic", "Smart", "Ultra", "Eco", "Premium"];
  const VAR_SETS = [["Black", "White", "Blue"], ["Red", "Green"], ["Small", "Medium", "Large"], ["Standard", "Deluxe"], ["Silver", "Gold", "Rose"]];
  const items = [];
  for (let i = 0; i < SEED_.items; i++) {
    const cat = CATS[i % CATS.length], id = ID_PREFIX + (ID_START + 1 + i);
    const name = pick(TAGS) + " " + NAMES[cat][Math.floor(i / CATS.length) % NAMES[cat].length] + " " + (100 + i);
    const price = between(5, 500) * 50, cost = Math.round(price * (0.55 + rnd() * 0.25) / 10) * 10, weight = between(1, 25) * 100;
    const img = "https://picsum.photos/seed/" + id + "/600/600";
    let stock = between(0, 150), variants = [];
    if (rnd() < 0.3) {                                               // about 3 in 10 items have variants (price / stock per variant)
      variants = pick(VAR_SETS).map(function (v, j) {
        const vp = price + j * between(0, 3) * 50;
        return { name: v, price: vp, cost: Math.min(cost, vp), weight: weight, qty: between(0, 60), image: "https://picsum.photos/seed/" + id + "-" + (j + 1) + "/600/600" };
      });
      stock = variants.reduce(function (s, v) { return s + v.qty; }, 0);
    }
    items.push({ ID: id, Name: name, Category: cat, Price: price, Cost: cost, Weight_g: weight, Stock: stock,
      Description: name + " - good quality " + cat.toLowerCase() + " product. Island-wide delivery from Take it Easy.lk.",
      ImageURL: img, Images: JSON.stringify([img]), SubVariants: JSON.stringify(variants), FolderID: "", FolderURL: "" });
  }
  if (empty("items")) added += put("items", items);

  // ----- Coupons -----
  const coupons = [];
  const CP = [["WELCOME10", "percent", 10, 2000, "ALL"], ["SAVE500", "fixed", 500, 5000, "ALL"], ["FREESHIP", "freeship", 0, 6000, "ALL"], ["KOKO15", "percent", 15, 4000, "Koko"],
    ["COD200", "fixed", 200, 1500, "COD"], ["BANK5", "percent", 5, 1000, "Bank Transfer"], ["NEWYEAR20", "percent", 20, 8000, "ALL"], ["VIP1000", "fixed", 1000, 10000, "ALL"],
    ["FREEDEL2", "freeship", 0, 3000, "COD"], ["FLASH12", "percent", 12, 3500, "ALL"], ["MEGA300", "fixed", 300, 2500, "ALL"], ["KOKOFREE", "freeship", 0, 5000, "Koko"],
    ["SPRING8", "percent", 8, 1200, "ALL"], ["THANKS250", "fixed", 250, 2000, "Bank Transfer"], ["XMAS25", "percent", 25, 15000, "ALL"]];
  CP.slice(0, SEED_.coupons).forEach(function (c, i) {
    coupons.push({ Code: c[0], Type: c[1], Value: c[2], MinOrder: c[3], Payment: c[4], Start: "2026-01-01T00:00", End: "2027-12-31T23:59", Active: "TRUE" });
  });
  if (empty("coupons")) added += put("coupons", coupons);

  // ----- Orders (prices / delivery / voucher / Koko calculated the same way as addOrder_) -----
  if (empty("orders")) {
    const FIRST = ["Nimal", "Kamal", "Sunil", "Amal", "Ruwan", "Chamara", "Dilshan", "Kasun", "Nuwan", "Tharindu", "Saman", "Priyantha", "Nadeesha", "Sanduni", "Dilini", "Ishara", "Hansika", "Malsha", "Piumi", "Thilini", "Harsha", "Lahiru", "Gayan", "Isuru", "Chathura"];
    const LAST = ["Perera", "Fernando", "Silva", "Jayasinghe", "Wickramasinghe", "Bandara", "Dissanayake", "Rathnayake", "Gunawardena", "Herath", "Senanayake", "Karunaratne", "Weerasinghe", "Amarasinghe", "Pathirana"];
    const STREET = ["Temple Road", "Main Street", "Lake Road", "Station Road", "Church Lane", "School Lane", "High Level Road", "Galle Road", "Kandy Road", "Flower Road"];
    const STATUS_OLD = ["Delivered", "Delivered", "Delivered", "Delivered", "Delivered", "Delivered", "Delivered", "Delivered", "Delivery Failed", "Declined"];
    const PAY = ["COD", "COD", "COD", "COD", "COD", "Bank Transfer", "Bank Transfer", "Koko", "Koko", "COD"];
    const kokoSur = 14, kokoFeePct = 12, now = Date.now(), tz = Session.getScriptTimeZone();
    const usedIds = {}, orders = [];
    for (let i = 0; i < SEED_.orders; i++) {
      const days = rnd() * 365, when = new Date(now - days * 86400000);
      const pay = pick(PAY), area = pick(areaRows), lines = [];
      let itemsTotal = 0, weight = 0;
      for (let n = between(1, 3); n > 0; n--) {
        const it = pick(items), vs = JSON.parse(it.SubVariants), v = vs.length ? pick(vs) : null, qty = between(1, 3);
        const price = v ? v.price : it.Price, cost = v ? v.cost : it.Cost, w = v ? v.weight : it.Weight_g;
        lines.push({ id: it.ID, name: it.Name + (v ? " (" + v.name + ")" : ""), variant: v ? v.name : "", qty: qty, price: price, cost: cost });
        itemsTotal += price * qty; weight += w * qty;
      }
      const ok = COURIERS.filter(function (c) { return area._p[c.Name] > 0; }), courier = pick(ok);
      const extraKg = weight > 1000 ? Math.ceil((weight - 1000) / 1000) : 0;
      const courierFee = area._p[courier.Name] + extraKg * courier.AdditionalCostKg + (pay === "COD" ? courier.COD_Fee : 0);
      let discount = 0, code = "";
      if (rnd() < 0.2) {
        const c = pick(coupons.filter(function (x) { return x.Active === "TRUE"; }));
        if (itemsTotal >= c.MinOrder && (c.Payment === "ALL" || c.Payment === pay)) {
          discount = c.Type === "percent" ? Math.round(itemsTotal * c.Value / 100) : c.Type === "fixed" ? Math.min(c.Value, itemsTotal) : courierFee;
          discount = Math.max(0, Math.min(discount, itemsTotal + courierFee)); code = c.Code;
        }
      }
      const subtotal = itemsTotal + courierFee - discount;
      const surcharge = pay === "Koko" ? Math.round(subtotal * kokoSur / 100) : 0, total = subtotal + surcharge;
      const kokoFee = pay === "Koko" ? Math.round(total * kokoFeePct / 100) : 0;
      const status = days > 14 ? pick(STATUS_OLD) : pick(ORDER_STATUSES_);
      let id; do { id = "TIE-" + between(100000, 999999); } while (usedIds[id]); usedIds[id] = true;
      const shipped = ["Hand over to courier", "Delivered", "Delivery Failed"].indexOf(status) > -1;
      const phone = "07" + pick(["1", "2", "4", "5", "6", "7", "8"]) + between(1000000, 9999999);
      orders.push({ OrderID: id, Date: Utilities.formatDate(when, tz, "yyyy-MM-dd HH:mm"),
        CustomerName: pick(FIRST) + " " + pick(LAST), Phone: phone, WhatsApp: phone,
        Address: between(1, 250) + "/" + between(1, 9) + ", " + pick(STREET) + ", " + area.AreaName, District: area.AreaName, PaymentMethod: pay,
        ItemsJSON: JSON.stringify(lines), CourierName: courier.Name, CourierFee: courierFee, CouponCode: code, Discount: discount,
        KokoSurcharge: surcharge, KokoFee: kokoFee, Total: total, AdditionalCost: 0,
        TrackingNumber: shipped ? courier.Name.replace(/\W/g, "").slice(0, 3).toUpperCase() + between(10000000, 99999999) : "", Status: status });
    }
    orders.sort(function (a, b) { return a.Date < b.Date ? -1 : 1; });         // oldest first, newest at the bottom (like real orders)
    added += put("orders", orders);
  }
  SpreadsheetApp.flush();
  return added;
}

/* ---------- sheet helpers ---------- */
// sheetOf_(): the tab of a table, or a clear error when the tab is missing.
function sheetOf_(t) {
  const sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh) throw new Error('Tab "' + t.sheet + '" is missing in the Google Sheet.');
  return sh;
}
// requireCols_(): stops with a clear message when a tab has no column for something we must save
// (otherwise that value would be dropped silently and the Sheet would look "saved" but be incomplete).
function requireCols_(head, t) {
  const miss = t.cols.filter(function (c) { return head.indexOf(c) === -1 && (t.optional || []).indexOf(c) === -1; });
  if (miss.length) throw new Error('Tab "' + t.sheet + '" is missing the column(s): ' + miss.join(", ") + '. Add them in row 1 of the Sheet, then try again.');
}
// headers_(): the column names in row 1 of a tab.
function headers_(sh) {
  if (sh.getLastRow() === 0 || sh.getLastColumn() === 0) throw new Error('Tab "' + sh.getName() + '" has no header row.');
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

/* ---------- web app entry points ---------- */
// doGet(): the PUBLIC shop reads from here (?action=getAll). Costs, drive folders and tracking links are never sent.
function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === "getAll") return json_(publicData_());
    return json_({ ok: true, msg: "Take it Easy.lk API is running" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// doPost(): THE ENTRY POINT. Every request from the admin page arrives here. It checks the password,
// // then runs the requested action (checkCoupon + addOrder are public; getAdminAll, saveItem, deleteItem, renameCategory, deleteCategory,
// // updateOrder, deleteOrder, saveTable) and returns JSON { ok:true, ... } or { ok:false, error }.
function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || "{}");

    // public actions used by the shop (no admin password)
    if (p.action === "checkCoupon") return json_({ ok: true, coupon: couponForShop_(findCoupon_(p.code)) });
    if (p.action === "addOrder")    return withLock_(function () { return addOrder_(p.order || {}); });

    checkPassword_(p.password);

    if (p.action === "adminLogin") return json_({ ok: true });

    if (p.action === "getAdminAll") {
      return json_({ ok: true, items: readTable_("items"), config: readTable_("config"), couriers: readTable_("couriers"),
                     areas: readTable_("areas"), coupons: readTable_("coupons"), orders: readTable_("orders") });
    }

    if (p.action === "saveItem")   return withLock_(function () { return saveItem_(p.item || {}); });
    if (p.action === "deleteItem") return withLock_(function () { return deleteItem_(String(p.id || "")); });
    if (p.action === "renameCategory") return withLock_(function () { return renameCategory_(p.from, p.to); });
    if (p.action === "deleteCategory") return withLock_(function () { return renameCategory_(p.name, ""); });
    if (p.action === "updateOrder") return withLock_(function () { return updateOrder_(String(p.orderId || ""), p.fields || {}); });
    if (p.action === "deleteOrder") return withLock_(function () { return deleteOrder_(String(p.orderId || "")); });

    if (p.action === "saveTable") {
      if (WRITABLE_.indexOf(p.table) === -1) return json_({ ok: false, error: "Unknown table" });
      return withLock_(function () { return json_(writeTable_(p.table, p.rows || [])); });
    }
    return json_({ ok: false, error: "Unknown action" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// withLock_(): runs a change one-at-a-time so two saves can never overwrite each other (waits up to 30 s).
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}
// json_(): wraps a result as the JSON reply sent back to the admin page.
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- PUBLIC (shop) : what the shop may read, vouchers, new orders ---------- */
const PUBLIC_CONFIG_ = ["KOKO_SURCHARGE_PERCENT", "WHATSAPP_NUMBER"];   // only these Config rows go to the shop
const PAY_METHODS_ = ["COD", "Bank Transfer", "Koko"];
const isOn_ = function (v) { return !(v === false || v === 0 || ["false", "0", "no", "inactive"].indexOf(String(v).toLowerCase()) > -1); };
const cfgNum_ = function (key, fb) {
  const r = readTable_("config").filter(function (x) { return x.Key === key; })[0];
  return r && r.Value !== "" && !isNaN(Number(r.Value)) ? Number(r.Value) : fb;
};
function variantsOf_(it) {
  try { const v = typeof it.SubVariants === "string" ? JSON.parse(it.SubVariants || "[]") : it.SubVariants; return Array.isArray(v) ? v : []; } catch (e) { return []; }
}

// publicData_(): items + delivery areas / couriers / prices + shop settings, in the shape the shop (script.js, checkout.js) reads.
function publicData_() {
  const items = readTable_("items").map(function (it) {
    const o = Object.assign({}, it);
    delete o.Cost; delete o.FolderID; delete o.FolderURL;
    o.SubVariants = JSON.stringify(variantsOf_(it).map(function (v) { const c = Object.assign({}, v); delete c.cost; return c; }));
    return o;
  });
  const couriers = readTable_("couriers").filter(function (c) { return isOn_(c.Status); });
  const areas = readTable_("areas").filter(function (a) { return String(a.InShop).toLowerCase() !== "no"; });
  const courierPrices = [];
  areas.forEach(function (a) {
    let prices = {}; try { prices = JSON.parse(a.Prices || "{}"); } catch (e) {}
    couriers.forEach(function (c) {
      const p = Number(prices[c.Name]) || 0;
      if (p > 0) courierPrices.push({ AreaName: a.AreaName, CourierName: c.Name, Price1Kg: p });
    });
  });
  return {
    ok: true, items: items,
    areas: areas.map(function (a, i) { return { Name: a.AreaName, Position: i + 1, Active: true }; }),
    couriers: couriers.map(function (c) { return { Name: c.Name, AdditionalCostKg: c.AdditionalCostKg, COD_Fee: c.COD_Fee }; }),
    courierPrices: courierPrices,
    config: readTable_("config").filter(function (r) { return PUBLIC_CONFIG_.indexOf(r.Key) > -1; })
  };
}

// findCoupon_(): the voucher row if it exists, is switched on and is inside its dates; otherwise an error.
function findCoupon_(code) {
  code = String(code || "").trim().toUpperCase();
  const bad = new Error("Invalid or expired voucher code.");
  if (!code) throw bad;
  const c = readTable_("coupons").filter(function (r) { return String(r.Code).trim().toUpperCase() === code; })[0];
  if (!c || !isOn_(c.Active)) throw bad;
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm");
  if ((c.Start && String(c.Start) > now) || (c.End && String(c.End) < now)) throw bad;
  return c;
}
// couponForShop_(): Sheet voucher -> the shape the shop uses (Type names + AppliesTo).
function couponForShop_(c) {
  const type = { percent: "percentage", fixed: "fixed", freeship: "free_delivery" }[c.Type] || "percentage";
  return { Code: String(c.Code).toUpperCase(), Type: type, Value: Number(c.Value) || 0, MinOrder: Number(c.MinOrder) || 0,
           AppliesTo: !c.Payment || c.Payment === "ALL" ? "All" : c.Payment, Status: "Active" };
}

// addOrder_(): saves a customer order. Prices, delivery fee, voucher and Koko charge are ALL calculated again here
// (the browser's numbers are ignored), then the order is added to the Orders tab and returned with its Order ID.
function addOrder_(o) {
  const name = String(o.CustomerName || "").trim().slice(0, 120), phone = String(o.Phone || "").trim().slice(0, 30);
  const address = String(o.Address || "").trim().slice(0, 300), district = String(o.District || "").trim();
  const pay = String(o.PaymentMethod || "");
  if (!name || !phone || !address || !district) throw new Error("Please fill in all your details.");
  if (PAY_METHODS_.indexOf(pay) === -1) throw new Error("Unknown payment method.");

  // items: look every line up in the Items tab (real price, weight, cost, stock)
  let asked = []; try { asked = JSON.parse(o.ItemsJSON || "[]"); } catch (e) {}
  if (!Array.isArray(asked) || !asked.length) throw new Error("Your cart is empty.");
  const all = readTable_("items"); let itemsTotal = 0, weight = 0; const lines = [];
  asked.forEach(function (l) {
    const it = all.filter(function (x) { return String(x.ID) === String(l.id); })[0];
    const qty = Math.floor(Number(l.qty) || 0);
    if (!it || qty < 1) throw new Error("An item in your cart is no longer available.");
    const vs = variantsOf_(it); let price = Number(it.Price) || 0, cost = Number(it.Cost) || 0, w = Number(it.Weight_g) || 350, stock = Number(it.Stock) || 0, label = it.Name;
    if (vs.length) {
      const v = vs.filter(function (x) { return String(x.name) === String(l.variant); })[0];
      if (!v) throw new Error(it.Name + " is no longer available in that variant.");
      price = Number(v.price) || 0; cost = Number(v.cost || it.Cost) || 0; w = Number(v.weight || it.Weight_g) || 350; stock = Number(v.qty) || 0; label += " (" + v.name + ")";
    }
    if (stock < qty) throw new Error(stock > 0 ? "Only " + stock + " of " + label + " available." : label + " is out of stock.");
    itemsTotal += price * qty; weight += w * qty;
    lines.push({ id: it.ID, name: label, variant: vs.length ? String(l.variant) : "", qty: qty, price: price, cost: cost });
  });

  // delivery fee: area price of the courier (1st kg) + extra kg + COD fee
  const area = readTable_("areas").filter(function (a) { return a.AreaName === district && String(a.InShop).toLowerCase() !== "no"; })[0];
  const courier = readTable_("couriers").filter(function (c) { return String(c.Name).toLowerCase() === String(o.CourierName || "").toLowerCase() && isOn_(c.Status); })[0];
  if (!area || !courier) throw new Error("Please choose a delivery area and courier.");
  let prices = {}; try { prices = JSON.parse(area.Prices || "{}"); } catch (e) {}
  const base = Number(prices[courier.Name]) || 0;
  if (base <= 0) throw new Error(courier.Name + " does not deliver to " + district + ".");
  const extraKg = weight > 1000 ? Math.ceil((weight - 1000) / 1000) : 0;
  const courierFee = base + extraKg * (Number(courier.AdditionalCostKg) || 100) + (pay === "COD" ? Number(courier.COD_Fee) || 0 : 0);

  // voucher
  let discount = 0, code = "";
  if (String(o.CouponCode || "").trim()) {
    const c = couponForShop_(findCoupon_(o.CouponCode));
    if (itemsTotal < c.MinOrder) throw new Error("Minimum order of LKR " + c.MinOrder + " is needed for this voucher.");
    if (c.AppliesTo !== "All" && c.AppliesTo !== pay) throw new Error("This voucher is valid only with " + c.AppliesTo + ".");
    discount = c.Type === "percentage" ? Math.round(itemsTotal * c.Value / 100) : c.Type === "fixed" ? Math.min(c.Value, itemsTotal) : courierFee;
    discount = Math.max(0, Math.min(discount, itemsTotal + courierFee)); code = c.Code;
  }

  // Koko service charge
  const subtotal = itemsTotal + courierFee - discount;
  const surcharge = pay === "Koko" ? Math.round(subtotal * cfgNum_("KOKO_SURCHARGE_PERCENT", 14) / 100) : 0;
  const total = subtotal + surcharge;
  const kokoFee = pay === "Koko" ? Math.round(total * cfgNum_("KOKO_FEE_PERCENT", 12) / 100) : 0;

  const t = TABLES_.orders, sh = sheetOf_(t), head = headers_(sh);
  requireCols_(head, t);
  const used = {}; if (sh.getLastRow() > 1) sh.getRange(2, head.indexOf("OrderID") + 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { used[String(r[0])] = true; });
  let id; do { id = "TIE-" + Math.floor(100000 + Math.random() * 900000); } while (used[id]);

  const order = { OrderID: id, Date: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm"),
    CustomerName: name, Phone: phone, WhatsApp: phone, Address: address, District: district, PaymentMethod: pay,
    ItemsJSON: JSON.stringify(lines), CourierName: courier.Name, CourierFee: courierFee, CouponCode: code, Discount: discount,
    KokoSurcharge: surcharge, KokoFee: kokoFee, Total: total, AdditionalCost: 0, TrackingNumber: "", Status: ORDER_STATUSES_[0] };
  writeRows_(sh, t, head, sh.getLastRow() + 1, [order]);
  return json_({ ok: true, order: order });
}

/* ---------- password (kept in Script properties; no lockout) ---------- */
function checkPassword_(given) {
  const real = PropertiesService.getScriptProperties().getProperty("ADMIN_PASS") || DEFAULT_ADMIN_PASS;
  if (String(given || "") !== real) throw new Error("Wrong password");
}

/* ---------- reading ---------- */
function readTable_(key) {
  const t = TABLES_[key], sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(String), tz = Session.getScriptTimeZone();
  const ki = Math.max(0, h.indexOf(t.key || h[0]));                          // a row counts only when its key column (Name / AreaName / first column) is filled
  return v.slice(1).filter(function (r) { return r[ki] !== "" && r[ki] !== null; }).map(function (r) {
    const o = {};
    h.forEach(function (k, i) { o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], tz, "yyyy-MM-dd'T'HH:mm") : r[i]; });
    if (key === "items") o.Images = parseImages_(o.Images);
    return o;
  });
}
// parseImages_(): turns the Images cell (JSON text, or links on separate lines) into a clean list of links.
function parseImages_(v) {
  if (Array.isArray(v)) return v;
  const s = String(v || "").trim(); if (!s) return [];
  try { const a = JSON.parse(s); if (Array.isArray(a)) return a.map(String).filter(Boolean); } catch (e) {}
  return s.split(/[\n|]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}

/* ---------- writing (generic tables: replace everything, keep the header row) ---------- */
function writeTable_(key, rows) {
  const t = TABLES_[key], sh = sheetOf_(t), head = headers_(sh);
  requireCols_(head, t);
  rows = cleanRows_(key, rows);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  if (rows.length) writeRows_(sh, t, head, 2, rows);
  return { ok: true, rows: rows };
}
// cleanRows_(): tidy the couriers / areas before they are written (empty and duplicate names are skipped)
function cleanRows_(key, rows) {
  const out = [], seen = {};
  rows.forEach(function (r0) {
    const r = Object.assign({}, r0), keyCol = TABLES_[key].key;
    if (!keyCol) { out.push(r); return; }
    r[keyCol] = String(r[keyCol] || "").replace(/\s+/g, " ").trim();
    if (!r[keyCol] || seen[r[keyCol].toLowerCase()]) return;
    seen[r[keyCol].toLowerCase()] = true;
    if (key === "couriers") {
      r.Status = r.Status === "Inactive" ? "Inactive" : "Active";
      r.AdditionalCostKg = Math.max(0, Number(r.AdditionalCostKg) || 0);
      r.COD_Fee = Math.max(0, Number(r.COD_Fee) || 0);
    }
    if (key === "areas") r.InShop = String(r.InShop).toLowerCase() === "no" ? "No" : "Yes";
    out.push(r);
  });
  return out;
}
// writeRows_(): writes rows into the sheet in header order. Text columns stay text, number columns stay numbers.
function writeRows_(sh, t, head, startRow, rows) {
  const data = rows.map(function (r) { return head.map(function (c) { return r[c] === undefined || r[c] === null ? "" : r[c]; }); });
  const rng = sh.getRange(startRow, 1, data.length, head.length);
  head.forEach(function (c, i) {                                   // text columns stay text, number columns stay numbers
    const col = sh.getRange(startRow, i + 1, data.length, 1);
    if (t.numeric.indexOf(c) === -1) col.setNumberFormat("@"); else col.clearFormat();
  });
  rng.setValues(data);
}

/* ---------- one item: insert or update ---------- */
function upsertRow_(key, row) {
  const t = TABLES_[key], sh = sheetOf_(t), head = headers_(sh);
  requireCols_(head, t);
  const idCol = head.indexOf("ID") + 1, last = sh.getLastRow();
  let at = 0;
  if (last > 1) {
    const ids = sh.getRange(2, idCol, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(row.ID)) { at = i + 2; break; }
  }
  writeRows_(sh, t, head, at || last + 1, [serialiseItem_(row)]);
  return at || last + 1;
}
// serialiseItem_(): converts an item's Images and SubVariants lists into JSON text so they fit in one cell.
function serialiseItem_(it) {
  const o = Object.assign({}, it);
  o.Images = JSON.stringify(Array.isArray(it.Images) ? it.Images : parseImages_(it.Images));
  if (Array.isArray(o.SubVariants)) o.SubVariants = JSON.stringify(o.SubVariants);
  return o;
}

// nextId_(): makes the next item number (ITM-201, ITM-202 ...) = highest existing number + 1.
function nextId_(rows) {
  const max = rows.reduce(function (m, r) { return Math.max(m, parseInt(String(r.ID).replace(/\D/g, ""), 10) || 0); }, ID_START);
  return ID_PREFIX + (max + 1);
}

// saveItem_(): adds a new item or updates an existing one: creates/renames its Drive folder, uploads new photos
// // into it, then writes the row to the Items tab and returns the saved item + the full list.
function saveItem_(inp) {
  const rows = readTable_("items");
  const name = String(inp.Name || "").trim();
  if (!name) throw new Error("Item name is required");

  let old = null;
  if (inp.ID) old = rows.filter(function (r) { return String(r.ID) === String(inp.ID); })[0] || null;
  const isNew = !old;
  const id = isNew ? nextId_(rows) : String(old.ID);               // the number is ALWAYS generated here

  const folder = itemFolder_(id, name, old && old.FolderID);
  const item = Object.assign({}, old || {}, inp, { ID: id, Name: name });
  const saved = prepareItem_(item, folder, isNew);                 // uploads photos, fills ImageURL / FolderID
  upsertRow_("items", saved);
  const proof = verifyItemSaved_(saved);               // read the row back from the Sheet: it must really be there
  return json_({ ok: true, item: proof, items: readTable_("items"), isNew: isNew });
}

// verifyItemSaved_(): reads the item back from the Sheet and checks the important values match what we meant to save.
// Returns the row as the Sheet now holds it; throws if it is missing or different (so the admin never sees a false "saved").
function verifyItemSaved_(saved) {
  SpreadsheetApp.flush();
  const row = readTable_("items").filter(function (r) { return String(r.ID) === String(saved.ID); })[0];
  if (!row) throw new Error("The item was NOT saved to the Google Sheet. Please try again.");
  const bad = [];
  if (String(row.Name) !== String(saved.Name)) bad.push("Name");
  ["Price", "Cost", "Weight_g", "Stock"].forEach(function (k) { if ((Number(row[k]) || 0) !== (Number(saved[k]) || 0)) bad.push(k); });
  if (JSON.stringify(row.Images || []) !== JSON.stringify(parseImages_(saved.Images))) bad.push("Images");
  if (String(row.SubVariants || "[]") !== String(saved.SubVariants || "[]")) bad.push("SubVariants");
  if (bad.length) throw new Error("The Sheet did not keep these values: " + bad.join(", ") + ". Please try again.");
  return row;
}

// deleteItem_(): removes the item row from the Items tab and moves its Drive folder to the bin (restorable).
function deleteItem_(id) {
  const sh = sheetOf_(TABLES_.items);
  if (sh.getLastRow() < 2) throw new Error("Item not found");
  const head = headers_(sh), idCol = head.indexOf("ID"), fCol = head.indexOf("FolderID");
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  for (let i = 0; i < v.length; i++) {
    if (String(v[i][idCol]) !== id) continue;
    const fid = fCol > -1 ? String(v[i][fCol] || "") : "";
    sh.deleteRow(i + 2);
    if (fid) { try { DriveApp.getFolderById(fid).setTrashed(true); } catch (e) {} }
    return json_({ ok: true, items: readTable_("items") });
  }
  throw new Error("Item not found");
}

/* ---------- Google Drive ---------- */
function mainFolder_() {
  const props = PropertiesService.getScriptProperties();
  // 1) a folder id you set yourself (Script properties MAIN_FOLDER_ID or the fallback above) always wins
  const manual = props.getProperty("MAIN_FOLDER_ID") || MAIN_FOLDER_ID_FALLBACK;
  if (manual) {
    try { return DriveApp.getFolderById(manual); }
    catch (e) { throw new Error("Cannot open the main Drive folder. Check MAIN_FOLDER_ID and that this Google account can edit it."); }
  }
  // 2) otherwise use (or create) the folder named MAIN_FOLDER_NAME in My Drive
  const saved = props.getProperty("MAIN_FOLDER_ID_AUTO");
  if (saved) { try { const f = DriveApp.getFolderById(saved); if (!f.isTrashed()) return f; } catch (e) {} }
  const found = DriveApp.getRootFolder().getFoldersByName(MAIN_FOLDER_NAME);
  let folder = null;
  while (found.hasNext()) { const f = found.next(); if (!f.isTrashed()) { folder = f; break; } }
  if (!folder) folder = DriveApp.createFolder(MAIN_FOLDER_NAME);
  props.setProperty("MAIN_FOLDER_ID_AUTO", folder.getId());
  return folder;
}
const folderName_ = function (id, name) {
  return (id + "_" + String(name).replace(/[\\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim()).slice(0, 120);
};

/* finds the item's folder (by saved id, then by name prefix) or creates it; renames it when the item name changed */
function itemFolder_(id, name, folderId) {
  const want = folderName_(id, name);
  let folder = null;
  if (folderId) { try { folder = DriveApp.getFolderById(String(folderId)); if (folder.isTrashed()) folder = null; } catch (e) { folder = null; } }
  if (!folder) {
    const main = mainFolder_(), it = main.getFolders();
    while (it.hasNext()) { const f = it.next(); if (f.getName() === id || f.getName().indexOf(id + "_") === 0) { folder = f; break; } }
    if (!folder) {
      folder = main.createFolder(want);
      try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}   // so shop photos can load
    }
  }
  if (folder.getName() !== want) folder.setName(want);
  return folder;
}

/* uploads new photos into the folder and returns the item row ready to be written */
function prepareItem_(item, folder, adoptDriveFiles) {
  const out = Object.assign({}, item);
  const seq = { n: folder.getFiles().hasNext() ? Date.now() % 100000 : 1 };   // keeps file names unique
  const imgs = parseImages_(item.Images);
  if (item.ImageURL && imgs.indexOf(item.ImageURL) === -1) imgs.unshift(item.ImageURL);
  out.Images = imgs.map(function (u) { return storeImage_(u, folder, item.ID, seq, adoptDriveFiles); }).filter(Boolean);
  out.ImageURL = out.Images[0] || "";

  let vars = item.SubVariants;
  if (typeof vars === "string") { try { vars = JSON.parse(vars || "[]"); } catch (e) { vars = []; } }
  if (!Array.isArray(vars)) vars = [];
  out.SubVariants = JSON.stringify(vars.map(function (v) {
    const c = Object.assign({}, v); if (c.image) c.image = storeImage_(c.image, folder, item.ID, seq, adoptDriveFiles); return c;
  }));
  out.FolderID = folder.getId();
  out.FolderURL = folder.getUrl();
  return out;
}

// driveUrl_(): the picture link the shop uses for a Drive photo file.
function driveUrl_(file) { return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000"; }
// driveIdOf_(): pulls the Drive file id out of a Drive link ("" if it is not a Drive link).
function driveIdOf_(u) {
  const m = String(u).match(/[?&]id=([\w-]{15,})/) || String(u).match(/\/d\/([\w-]{15,})/);
  return m ? m[1] : "";
}

// storeImage_(): saves one photo into the item folder. New uploads (base64) become files; for duplicated items a
// // Drive photo is copied; normal web links are kept as they are.
function storeImage_(src, folder, itemId, seq, adopt) {
  src = String(src || ""); if (!src) return "";
  const m = src.match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (m) {                                                            // new upload from the browser
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[m[1]] || "img";
    const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], itemId + "_photo" + (seq.n++) + "." + ext);
    const file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    return driveUrl_(file);
  }
  if (adopt) {                                                        // duplicate / old item: put a COPY of its Drive photo in this folder
    const fid = driveIdOf_(src);
    if (fid) {
      try {
        const f = DriveApp.getFileById(fid), parents = f.getParents(); let inside = false;
        while (parents.hasNext()) if (parents.next().getId() === folder.getId()) inside = true;
        if (!inside) { const c = f.makeCopy(itemId + "_photo" + (seq.n++) + "_" + f.getName(), folder); try { c.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {} return driveUrl_(c); }
      } catch (e) {}
    }
  }
  return src;                                                         // normal web link or photo already in the folder
}

/* ---------- categories ---------- */
// to = "" removes the category (items keep existing but get no category)
function renameCategory_(from, to) {
  from = String(from || "").trim(); to = String(to || "").replace(/\s+/g, " ").trim();
  if (!from) throw new Error("Category name is missing");
  const rows = readTable_("config").map(function (r) { return { Key: r.Key, Value: r.Value }; });
  let row = rows.filter(function (r) { return r.Key === "CATEGORIES"; })[0], list = [];
  if (row) { try { list = JSON.parse(row.Value); } catch (e) { list = []; } if (!Array.isArray(list)) list = []; }
  const same = list.map(String).filter(function (c) { return c !== from && c.toLowerCase() === to.toLowerCase(); })[0];
  if (same) to = same;                                   // merging into an existing category keeps ITS spelling
  const out = [];
  list.map(String).forEach(function (c) {
    const n = c === from ? to : c;
    if (n && !out.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) out.push(n);
  });
  if (to && !out.some(function (x) { return x.toLowerCase() === to.toLowerCase(); })) out.push(to);   // (category existed only on items)
  if (row) row.Value = JSON.stringify(out); else rows.push({ Key: "CATEGORIES", Value: JSON.stringify(out) });
  writeTable_("config", rows);

  const sh = SpreadsheetApp.getActive().getSheetByName(TABLES_.items.sheet);
  let changed = 0;
  if (sh && sh.getLastRow() > 1) {
    const head = headers_(sh), col = head.indexOf("Category") + 1;
    const rng = sh.getRange(2, col, sh.getLastRow() - 1, 1), vals = rng.getValues();
    vals.forEach(function (v) { if (String(v[0]).trim() === from) { v[0] = to; changed++; } });
    if (changed) rng.setValues(vals);
  }
  return json_({ ok: true, cats: out, changed: changed, items: readTable_("items") });
}

/* ---------- orders (only these 3 fields can be changed from the admin) ---------- */
function findOrderRow_(id) {
  const sh = sheetOf_(TABLES_.orders);
  if (sh.getLastRow() < 2) throw new Error("Order not found");
  const head = headers_(sh), idc = head.indexOf("OrderID") + 1;
  const ids = sh.getRange(2, idc, sh.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return { sh: sh, head: head, row: i + 2 };
  throw new Error("Order not found");
}
// updateOrder_(): changes ONLY Status, AdditionalCost or TrackingNumber of one order (nothing else can be edited).
function updateOrder_(id, f) {
  const o = findOrderRow_(id), put = function (name, v) { o.sh.getRange(o.row, o.head.indexOf(name) + 1).setValue(v); };
  if (f.Status !== undefined) { if (ORDER_STATUSES_.indexOf(f.Status) === -1) throw new Error("Unknown status"); put("Status", f.Status); }
  if (f.AdditionalCost !== undefined) put("AdditionalCost", Math.max(0, Number(f.AdditionalCost) || 0));
  if (f.TrackingNumber !== undefined) { const c = o.sh.getRange(o.row, o.head.indexOf("TrackingNumber") + 1); c.setNumberFormat("@"); c.setValue(String(f.TrackingNumber).slice(0, 100)); }
  return json_({ ok: true });
}
// deleteOrder_(): permanently deletes one order row from the Orders tab.
function deleteOrder_(id) {
  const o = findOrderRow_(id); o.sh.deleteRow(o.row);
  return json_({ ok: true });
}
