/* =====================================================================
   Code.gs  –  Google Apps Script backend for the Take it Easy.lk admin
   ---------------------------------------------------------------------
   Handles: Items (+ Google Drive folder per item, categories) · Config ·
            Couriers · Areas · Coupons · Orders (status / tracking / extra cost / delete)

   SETUP (one time)
   1) Open your Google Sheet -> Extensions -> Apps Script.
   2) Delete everything in Code.gs, paste this whole file, Save.
   3) Project Settings (gear icon) -> Script properties -> add:
        ADMIN_PASS        = your admin password
      (No folder id needed: the script finds or creates the Drive folder
       "HTML web project" in My Drive by itself.)
   4) Select the function  setup  and press Run (allow permissions).
      It creates the tabs: Items · Config · Couriers · Areas · Coupons · Orders
   5) OPTIONAL – already have items?  Run  syncItemFolders  once.
      It creates the Drive folder for every existing item.
   5b) COURIERS (admin > Couriers has 2 tabs, each one Google Sheet tab):
       Couriers  : Name | TrackingURL | Status | AdditionalCostKg | COD_Fee
       Areas     : AreaName | Prices | InShop      (Prices = {"SL Post":200,"Daraz Express":300,...} = 1st-kg price per
                   courier; 0 or missing = that courier does not deliver there; rows keep the order they have in the Sheet)
       Delivery cost = area price of the courier (1st kg) + (kg above 1, rounded UP) x AdditionalCostKg + COD_Fee (Cash on Delivery only).
       First run: Areas is filled with the default areas (only once, only if the tab is empty).
       Old columns Position / Success1Day / Success3Day / Success1Week (Couriers) and Pos (Areas), and the old Districts tab,
       are no longer used - you may delete them from the Sheet.
   6) Deploy -> New deployment -> Web app
        Execute as: Me      Who has access: Anyone
      Paste the /exec link into js/config.js (TIE_API_URL).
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

/* ---------- table definitions (columns are ADDED if missing, never removed) ---------- */
const TABLES_ = {
  items: {
    sheet: "Items",
    cols: ["ID", "Name", "Category", "Price", "Cost", "Weight_g", "Stock", "Description", "ImageURL", "Images", "SubVariants", "FolderID", "FolderURL"],
    numeric: ["Price", "Cost", "Weight_g", "Stock"]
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
const ORDER_STATUSES_ = ["", "Placed", "Order Accept", "Ready", "Hand over to courier", "Delivered", "Delivery Failed", "Declined"];
const WRITABLE_ = ["config", "couriers", "areas", "coupons"];   // generic saveTable (items use saveItem / deleteItem)

/* ---------- run ONCE from the editor ---------- */
function setup() {
  ensureSheets_();
  const f = mainFolder_();                       // throws a clear message if the folder id is missing/wrong
  SpreadsheetApp.getActive().toast("Tabs ready · main folder: " + f.getName(), "Setup done", 8);
}

/* Creates the Drive folder for every item that has none (and copies its Drive photos in). */
function syncItemFolders() {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    ensureSheets_();
    const rows = readTable_("items"); let made = 0;
    rows.forEach(function (it) {
      if (!it.ID) return;
      const hadFolder = !!it.FolderID;
      const folder = itemFolder_(it.ID, it.Name, it.FolderID);
      const saved = prepareItem_(it, folder, !hadFolder);
      upsertRow_("items", saved);
      if (!hadFolder) made++;
    });
    SpreadsheetApp.getActive().toast(made + " folder(s) created", "Folders synced", 6);
  } finally { lock.releaseLock(); }
}

/* ---------- default delivery areas (filled ONCE on the first run, only when the Areas tab is empty) ---------- */
const DEFAULT_AREAS_ = ["Colombo 1 - 15", "Colombo Other", "Gampaha District", "Kalutara District", "North & East Province", "Other"];

/* Runs once: when the Areas tab is empty it gets the default areas.
   A script property remembers it happened, so rows you delete later never come back. */
function seedGeography_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("GEO_SEEDED") === "1") return;
  const ash = SpreadsheetApp.getActive().getSheetByName(TABLES_.areas.sheet);
  if (!ash) return;
  const ta = TABLES_.areas, ah = ensureHeaders_(ash, ta);
  if (ash.getLastRow() <= 1) writeRows_(ash, ta, ah, 2, DEFAULT_AREAS_.map(function (n) { return { AreaName: n, Prices: "{}", InShop: "Yes" }; }));
  props.setProperty("GEO_SEEDED", "1");
}

// ensureSheets_(): makes sure every tab (Items, Config, Couriers, Areas, Coupons, Orders) exists with its header row.
function ensureSheets_() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(TABLES_).forEach(function (k) {
    const t = TABLES_[k];
    let sh = ss.getSheetByName(t.sheet);
    if (!sh) sh = ss.insertSheet(t.sheet);
    ensureHeaders_(sh, t);
  });
  seedGeography_();
}

/* writes headers on an empty tab; on a tab that already has data only APPENDS missing columns */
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

/* ---------- web app entry points ---------- */
function doGet(e) {
  // PUBLIC: customers use this to track an order with its Order ID (?action=trackOrder&orderId=TIE-123456).
  // It returns ONLY the status, courier and tracking number - never the name, phone, address or money.
  if (e && e.parameter && e.parameter.action === "trackOrder") return json_(trackOrder_(e.parameter.orderId));
  return json_({ ok: true, msg: "Take it Easy.lk admin API is running" });
}
// trackOrder_(): finds one order by its Order ID and returns what a customer may see.
function trackOrder_(id) {
  id = String(id || "").trim().toUpperCase();
  if (!id) return { ok: true, found: false };
  const o = readTable_("orders").filter(function (r) { return String(r.OrderID).toUpperCase() === id; })[0];
  if (!o) return { ok: true, found: false };
  const c = readTable_("couriers").filter(function (x) { return x.Name === o.CourierName; })[0];
  const no = String(o.TrackingNumber || "").trim();
  return { ok: true, found: true, orderId: String(o.OrderID), status: String(o.Status || "").trim() || "Placed",
           courier: String(o.CourierName || ""), trackingNumber: no,
           trackingUrl: (c && c.TrackingURL && no) ? String(c.TrackingURL) + encodeURIComponent(no) : "" };
}

// doPost(): THE ENTRY POINT. Every request from the admin page arrives here. It checks the password,
// // then runs the requested action (getAdminAll, saveItem, deleteItem, renameCategory, deleteCategory,
// // updateOrder, deleteOrder, saveTable) and returns JSON { ok:true, ... } or { ok:false, error }.
function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    checkPassword_(p.password);

    if (p.action === "adminLogin") return json_({ ok: true });

    if (p.action === "getAdminAll") {
      ensureSheets_();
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

/* ---------- password (kept in Script properties, 5 wrong tries = 15 min pause) ---------- */
function checkPassword_(given) {
  const real = PropertiesService.getScriptProperties().getProperty("ADMIN_PASS");
  if (!real) throw new Error("ADMIN_PASS is not set. Add it in Project Settings -> Script properties.");
  const cache = CacheService.getScriptCache(), key = "bad_tries", tries = Number(cache.get(key) || 0);
  if (tries >= 5) throw new Error("Too many wrong password attempts. Try again in 15 minutes.");
  if (String(given || "") !== real) { cache.put(key, String(tries + 1), 900); throw new Error("Wrong password"); }
  if (tries) cache.remove(key);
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

/* ---------- writing (generic tables: replace everything, keep any extra columns' headers) ---------- */
function writeTable_(key, rows) {
  const t = TABLES_[key], ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(t.sheet) || ss.insertSheet(t.sheet);
  const head = ensureHeaders_(sh, t);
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
  const t = TABLES_[key], sh = SpreadsheetApp.getActive().getSheetByName(t.sheet), head = ensureHeaders_(sh, t);
  const idCol = head.indexOf("ID") + 1, last = sh.getLastRow();
  let at = 0;
  if (last > 1) {
    const ids = sh.getRange(2, idCol, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(row.ID)) { at = i + 2; break; }
  }
  writeRows_(sh, t, head, at || last + 1, [serialiseItem_(row)]);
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
  ensureSheets_();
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
  return json_({ ok: true, item: saved, items: readTable_("items"), isNew: isNew });
}

// deleteItem_(): removes the item row from the Items tab and moves its Drive folder to the bin (restorable).
function deleteItem_(id) {
  const t = TABLES_.items, sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh || sh.getLastRow() < 2) throw new Error("Item not found");
  const head = ensureHeaders_(sh, t), idCol = head.indexOf("ID"), fCol = head.indexOf("FolderID");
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

  const t = TABLES_.items, sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  let changed = 0;
  if (sh && sh.getLastRow() > 1) {
    const head = ensureHeaders_(sh, t), col = head.indexOf("Category") + 1;
    const rng = sh.getRange(2, col, sh.getLastRow() - 1, 1), vals = rng.getValues();
    vals.forEach(function (v) { if (String(v[0]).trim() === from) { v[0] = to; changed++; } });
    if (changed) rng.setValues(vals);
  }
  return json_({ ok: true, cats: out, changed: changed, items: readTable_("items") });
}

/* ---------- orders (only these 3 fields can be changed from the admin) ---------- */
function findOrderRow_(id) {
  const t = TABLES_.orders, sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh || sh.getLastRow() < 2) throw new Error("Order not found");
  const head = ensureHeaders_(sh, t), idc = head.indexOf("OrderID") + 1;
  const ids = sh.getRange(2, idc, sh.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return { sh: sh, head: head, row: i + 2 };
  throw new Error("Order not found");
}
// updateOrder_(): changes ONLY Status, AdditionalCost or TrackingNumber of one order (nothing else can be edited).
function updateOrder_(id, f) {
  const o = findOrderRow_(id), put = function (name, v) { o.sh.getRange(o.row, o.head.indexOf(name) + 1).setValue(v); };
  if (f.Status !== undefined) { f.Status = String(f.Status).trim(); if (ORDER_STATUSES_.indexOf(f.Status) === -1) throw new Error("Unknown status"); put("Status", f.Status); }
  if (f.AdditionalCost !== undefined) put("AdditionalCost", Math.max(0, Number(f.AdditionalCost) || 0));
  if (f.TrackingNumber !== undefined) { const c = o.sh.getRange(o.row, o.head.indexOf("TrackingNumber") + 1); c.setNumberFormat("@"); c.setValue(String(f.TrackingNumber).slice(0, 100)); }
  return json_({ ok: true });
}
// deleteOrder_(): permanently deletes one order row from the Orders tab.
function deleteOrder_(id) {
  const o = findOrderRow_(id); o.sh.deleteRow(o.row);
  return json_({ ok: true });
}
