//api url
const url = String(window.TIE_API_URL || "").trim();

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => Number(v) || 0;
const money = n => "LKR " + Math.round(num(n)).toLocaleString("en-US");
const cleanName = v => String(v || "").replace(/\s+/g, " ").trim();
const sameName = (a, b) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
const ssGet = k => { try { return sessionStorage.getItem(k) } catch (e) { return null } };
const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v) } catch (e) { } };

function ico(name, extraClass) {
  return '<img class="icon ' + (extraClass || "") + '" src="resource/svg/' + name + '.svg" alt="" onerror="this.style.display=\'none\'">';
}


// display notify

function notification(msg, type = "ok") {
  alert(msg);
}


// comfierm message before deleting
function confirmBox(title, text, okLabel = "Delete") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4><p>${esc(text)}</p><div class="button_row"><button class="btn" data-v="0">Cancel</button><button class="btn danger" data-v="1">${esc(okLabel)}</button></div></div>`;
    d.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b || e.target === d) { d.remove(); res(!!b && b.dataset.v === "1") } });
    document.body.appendChild(d);
  });
}

//connect api and send request google,send data,convert json form and have some error diplay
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


// start save process
let saveChain = Promise.resolve();

//data save karana wada tika piliwelata (queue ekak widihata) Google Sheet ekata yawana
function queueSave(job) {
  S.busy++;
  const p = saveChain.then(job);
  saveChain = p.catch(() => { });
  return p.then(() => true, e => { notification(e.message, "err"); S.failed = true; return false })
    .finally(() => {
      S.busy--;
      if (S.failed && !S.busy) { S.failed = false; loadData().then(render).catch(() => { }) }
    });
}
//store input date 
const S = { pw: "", couriers: [], areas: [], tab: "companies", aq: "", busy: 0, failed: false };

//check courier status
const courierOn = c => c.Status !== "Inactive";
const shopOn = v => String(v).toLowerCase() !== "no";


// corier service (coming from google sheet) clean and convert to the usable type
function normCouriers(rows) {
  const list = [];
  (rows || []).forEach(r => {
    if (!cleanName(r.Name)) return;
    list.push({ Name: cleanName(r.Name), TrackingURL: r.TrackingURL || "", Status: r.Status === "Inactive" ? "Inactive" : "Active",
      AdditionalCostKg: num(r.AdditionalCostKg), COD_Fee: num(r.COD_Fee) });
  });
  return list;
}

// areas clean and convert to the usable format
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


// Google Sheet eken couriers saha areas gannawa saha page eke memory (S) ekata danawa.
async function loadData() {
  const a = await api({ action: "getAdminAll", password: S.pw });
  S.couriers = normCouriers(a.couriers); S.areas = normAreas(a.areas);
}


//couriers ho areas list eka okkoma Sheet ekata save karanawa.
function saveTbl(table) {
  const rows = S[table].map(r => Object.assign({}, r));
  if (table === "areas") rows.forEach(r => { r.Prices = JSON.stringify(r.Prices) });
  return queueSave(() => api({ action: "saveTable", password: S.pw, table: table, rows: rows }));
}


// open edit form
function formDialog(title, fields, ok = "Save") {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dialog";
    d.innerHTML = `<form class="box"><h4>${esc(title)}</h4><div class="dialog_form">${fields.map((f, i) => `<div class="form_group"><label>${esc(f.label)}</label>
      <input class="input_box" name="f${i}" type="${f.type || "text"}" ${f.min != null ? `min="${f.min}"` : ""} step="${f.step || "any"}" ${f.required ? "required" : ""} value="${esc(f.value == null ? "" : f.value)}"></div>`).join("")}</div>
      <div class="button_row"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">${esc(ok)}</button></div></form>`;
    d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-cancel]")) { d.remove(); res(null) } });
    d.querySelector("form").addEventListener("submit", e => { e.preventDefault(); const f = e.target; const v = fields.map((_, i) => f.elements["f" + i].value.trim()); d.remove(); res(v) });
    document.body.appendChild(d); d.querySelector("input").focus();
  });
}

// draw courier company table
function companyRow(c, i) {
  return `<tr class="${courierOn(c) ? "" : "off"}">
    <td><span class="courier_number">#${i + 1}</span></td>
    <td><b>${esc(c.Name)}</b></td>
    <td>${money(c.AdditionalCostKg)}</td>
    <td>${money(c.COD_Fee)}</td>
    <td class="actions_cell"><button class="btn small" data-cx="editcourier" data-i="${i}">${ico("edit")}Edit</button> <button class="btn small danger" data-cx="delcourier" data-i="${i}">${ico("trash")}Delete</button></td>
  </tr>`;
}


//area and courier compan table draw 
function areaRows() {
  const q = S.aq.trim().toLowerCase();
  let html = "";
  S.areas.forEach((a, i) => {
    if (q && !a.AreaName.toLowerCase().includes(q)) return;
    html += `<tr class="${shopOn(a.InShop) ? "" : "off"}"><td><b>${esc(a.AreaName)}</b></td>`;
    S.couriers.forEach(c => {
      const p = num(a.Prices[c.Name]);
      html += `<td><input class="input_box price ${p ? "" : "zero"}" type="number" min="0" step="any" value="${p}" data-cx="aprice" data-i="${i}" data-c="${esc(c.Name)}"></td>`;
    });
    html += `<td><label class="toggle_switch"><input type="checkbox" data-cx="ashop" data-i="${i}" ${shopOn(a.InShop) ? "checked" : ""}><i></i></label></td>
      <td class="actions_cell"><button class="btn small" data-cx="editarea" data-i="${i}">${ico("edit")}Edit</button> <button class="btn small danger" data-cx="delarea" data-i="${i}">${ico("trash")}Delete</button></td></tr>`;
  });
  if (!html) html = `<tr><td colspan="${S.couriers.length + 3}" class="muted" style="text-align:center;padding:30px">${S.areas.length ? "No areas match your search." : "No areas yet — add your first area above."}</td></tr>`;
  return html;
}


// render(): page eka okkoma lateest data walin nawatha ahinawa (tab buttons, counts, companies table, areas table).
function render() {
  $("#company_count").textContent = S.couriers.length;
  $("#area_count").textContent = S.areas.length;
  document.querySelectorAll(".tab_button").forEach(b => b.classList.toggle("on", b.dataset.tab === S.tab));
  $("#courier_page").classList.toggle("hidden", S.tab !== "companies");
  $("#district_page").classList.toggle("hidden", S.tab !== "areas");

  $("#courier_table_body").innerHTML = S.couriers.map(companyRow).join("");
  $("#courier_empty_message").classList.toggle("hidden", S.couriers.length > 0);

  let head = "<tr><th>Area name</th>";
  S.couriers.forEach(c => { head += `<th>${esc(c.Name)} <small>(1st kg)</small></th>` });
  $("#district_table_head").innerHTML = head + "<th>In shop</th><th>Action</th></tr>";
  $("#district_table_body").innerHTML = areaRows();
}


//add new courier company
function addCourier(f) {
  const name = cleanName(f.elements.name.value);
  if (!name) return toast("Company name is required", "err");
  if (S.couriers.some(c => sameName(c.Name, name))) return toast("That company already exists", "err");
  S.couriers.push({ Name: name, TrackingURL: "", Status: "Active", AdditionalCostKg: num(f.elements.extra.value), COD_Fee: num(f.elements.cod.value) });
  f.reset(); f.elements.extra.value = 0; f.elements.cod.value = 0;
  render(); notification(name + " added — set its prices in Areas & Prices"); saveTbl("couriers");
}

// edit pop up screen (courier service)
async function editCourier(i) {
  const c = S.couriers[i];
  const v = await formDialog("Edit " + c.Name, [
    { label: "Company name", value: c.Name, required: true },
    { label: "Extra kg cost (Rs.)", type: "number", min: 0, value: c.AdditionalCostKg },
    { label: "COD fee (Rs.)", type: "number", min: 0, value: c.COD_Fee }]);
  if (!v) return;
  const name = cleanName(v[0]);
  if (!name) return toast("Company name is required", "err");
  if (S.couriers.some((x, k) => k !== i && sameName(x.Name, name))) return toast("That company already exists", "err");
  const oldName = c.Name;
  c.Name = name; c.AdditionalCostKg = num(v[1]); c.COD_Fee = num(v[2]);
  if (oldName !== name) S.areas.forEach(a => { a.Prices[name] = a.Prices[oldName]; delete a.Prices[oldName] });
  render(); toast("Saved"); saveTbl("couriers"); if (oldName !== name) saveTbl("areas");
}

// deleteCourier service
async function deleteCourier(i) {
  const c = S.couriers[i];
  if (!(await confirmBox("Delete " + c.Name + "?", "Its prices in every area will be deleted too. Old orders keep their courier name."))) return;
  S.couriers.splice(i, 1);
  S.areas.forEach(a => { delete a.Prices[c.Name] });
  render(); notification(c.Name + " deleted"); saveTbl("couriers"); saveTbl("areas");
}

// add new area
function addArea(f) {
  const name = cleanName(f.elements.name.value);
  if (!name) return toast("Area name is required", "err");
  if (S.areas.some(a => sameName(a.AreaName, name))) return toast("That area already exists", "err");
  S.areas.push({ AreaName: name, Prices: {}, InShop: "Yes" });
  f.reset();
  render(); toast(name + " added — type its courier prices in the table"); saveTbl("areas");
}

// edit added area 
async function editArea(i) {
  const a = S.areas[i];
  const v = await formDialog("Edit area", [{ label: "Area name", value: a.AreaName, required: true }]);
  if (!v) return;
  const name = cleanName(v[0]);
  if (!name) return toast("Area name is required", "err");
  if (S.areas.some((x, k) => k !== i && sameName(x.AreaName, name))) return toast("That area already exists", "err");
  a.AreaName = name; render(); toast("Saved"); saveTbl("areas");
}

// delete added area
async function deleteArea(i) {
  if (!(await confirmBox("Delete " + S.areas[i].AreaName + "?", "Its courier prices will be removed."))) return;
  S.areas.splice(i, 1); render(); toast("Area deleted"); saveTbl("areas");
}


//main tab change js
document.addEventListener("click", e => {
  const tab = e.target.closest("[data-tab]");
  if (tab) { S.tab = tab.dataset.tab; render(); return }
  const b = e.target.closest("button[data-cx]"); if (!b) return;
  const action = b.dataset.cx, i = Number(b.dataset.i);
  if (action === "editcourier") editCourier(i);
  else if (action === "delcourier") deleteCourier(i);
  else if (action === "editarea") editArea(i);
  else if (action === "delarea") deleteArea(i);
});

// Courier add form eka submit karama addCourier() run karanawa.
$("#courier_form").addEventListener("submit", e => { e.preventDefault(); addCourier(e.target) });

// Area add form eka submit karama addArea() run karanawa.
$("#district_form").addEventListener("submit", e => { e.preventDefault(); addArea(e.target) });

// Area search box eke type karanakota table eka filter karanawa.
$("#area_search_input").addEventListener("input", e => { S.aq = e.target.value; $("#district_table_body").innerHTML = areaRows() });

// Change: price input ekak ho "In shop" switch ekak wenas karama (input eken pitath giya gaman) auto save karanawa.
document.addEventListener("change", e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.cx) return;
  const action = t.dataset.cx, i = Number(t.dataset.i);

  // Price eka: 0 ta wadi number ekak widihata hadala save karanawa.
  if (action === "aprice") {
    const price = Math.max(0, num(t.value));
    S.areas[i].Prices[t.dataset.c] = price; t.value = price; t.classList.toggle("zero", !price); saveTbl("areas");
  }
  else if (action === "ashop") { S.areas[i].InShop = t.checked ? "Yes" : "No"; t.closest("tr").classList.toggle("off", !t.checked); saveTbl("areas") }
});


// ===== START (page open wenakota) =====
// showNeedLogin(): admin login wela nathnam page eka nopenala "Go to admin" message eka penawanawa.
function showNeedLogin(msg) {
  if (msg) $("#need_login_text").textContent = msg;
  $("#need_login").classList.remove("hidden"); $("#page_body").classList.add("hidden");
}

// Refresh button: Google Sheet eken data nawatha gannawa. Save ekak yanawanam tikak inna kiyanawa.
$("#refresh_btn").addEventListener("click", async () => {
  if (!S.pw) return showNeedLogin();
  if (S.busy) return toast("Saving… try again in a moment", "err");
  try { await loadData(); render(); toast("Up to date") } catch (e) { toast(e.message, "err") }
});

// Page eka open wenakota meka run wenawa: admin.html eke login wunama save wena password eka thiyenawada balanawa.
// Thiyenawanam Sheet eken data aran page eka penawanawa; nathnam (ho password waradi nam) "Go to admin" message eka penawanawa.
(async function start() {
  const pw = ssGet("tie_admin_pw");
  if (!pw) return showNeedLogin();
  S.pw = pw;
  try { await loadData(); $("#need_login").classList.add("hidden"); $("#page_body").classList.remove("hidden"); render() }
  catch (e) {
    if (/password|attempts/i.test(e.message)) { ssSet("tie_admin_pw", null); S.pw = "" }
    showNeedLogin(e.message);
  }
})();