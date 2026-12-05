
const SHEET_URL = "";

const STORAGE_KEY = "courier_app_data_v2";

let state = { couriers: [], districts: [] };
let editingCourierId = null;
let editingDistrictId = null;

const $ = (id) => document.getElementById(id);
const uid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


function normalize() {
    state.couriers = state.couriers || [];
    state.districts = (state.districts || []).map((d) => ({
        id: d.id || uid("d"),
        name: d.name,
        in_shop: d.in_shop !== false,
        prices: d.prices || {},
    }));
}

function saveLocal() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let toastTimer;
function toast(msg) {
    const el = $("sync_status");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

let syncTimer;
function persist() {
    saveLocal();
    if (!SHEET_URL) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncToSheet, 600);
}

async function syncToSheet() {
    try {
        toast("Syncing to Google Sheet...");
        await fetch(SHEET_URL, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(state),
        });
        toast("Synced ✔");
    } catch (err) {
        console.error(err);
        toast("Sync failed ✖");
    }
}

async function loadData() {
    const local = localStorage.getItem(STORAGE_KEY);
    if (local) {
        try { state = JSON.parse(local); } catch (e) {}
    }
    normalize();
    renderAll();

    if (SHEET_URL) {
        try {
            const res = await fetch(SHEET_URL);
            const data = await res.json();
            if (data && Array.isArray(data.couriers) && data.couriers.length) {
                state = { couriers: data.couriers, districts: data.districts || [] };
                normalize();
                saveLocal();
                renderAll();
                toast("Loaded from Google Sheet");
            }
        } catch (err) {
            console.error(err);
            toast("Sheet load failed - local data use karanawa");
        }
    }
}


function resetCourierForm() {
    $("courier_name").value = "";
    $("extra_cost").value = "";
    $("cod_extra_cost").value = "0";
    $("tracking_url").value = "";
    editingCourierId = null;
    $("courier_add_btn").textContent = "+ Add Courier";
}

function addOrUpdateCourier() {
    const name = $("courier_name").value.trim();
    const extra = Number($("extra_cost").value);
    const cod = Number($("cod_extra_cost").value) || 0;
    const url = $("tracking_url").value.trim();

    if (!name) return alert("Courier name eka danna");
    if ($("extra_cost").value === "" || extra < 0) return alert("Extra cost eka hariyata danna");
    if (state.couriers.some((c) => c.id !== editingCourierId && c.name.toLowerCase() === name.toLowerCase()))
        return alert("Me courier name eka already thiyenawa");

    if (editingCourierId) {
        const c = state.couriers.find((x) => x.id === editingCourierId);
        Object.assign(c, { name, extra_cost: extra, cod_fee: cod, tracking_url: url });
    } else {
        const courier = { id: uid("c"), name, extra_cost: extra, cod_fee: cod, tracking_url: url };
        state.couriers.push(courier);
        state.districts.forEach((d) => (d.prices[courier.id] = 0));
    }
    resetCourierForm();
    persist();
    renderAll();
}

function editCourier(id) {
    const c = state.couriers.find((x) => x.id === id);
    $("courier_name").value = c.name;
    $("extra_cost").value = c.extra_cost;
    $("cod_extra_cost").value = c.cod_fee;
    $("tracking_url").value = c.tracking_url;
    editingCourierId = id;
    $("courier_add_btn").textContent = "Update Courier";
    $("courier_name").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteCourier(id) {
    if (!confirm("Me courier eka delete karanna ona? Area prices walinuth eka ain wenawa.")) return;
    state.couriers = state.couriers.filter((c) => c.id !== id);
    state.districts.forEach((d) => delete d.prices[id]);
    if (editingCourierId === id) resetCourierForm();
    persist();
    renderAll();
}

function renderCouriers() {
    const body = $("courier_table_body");
    if (!state.couriers.length) {
        body.innerHTML = `<tr><td colspan="6" class="empty_row">Courier companies danata naha</td></tr>`;
        return;
    }
    body.innerHTML = state.couriers
        .map((c, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${esc(c.name)}</td>
            <td>${esc(c.extra_cost)}</td>
            <td>${esc(c.cod_fee)}</td>
            <td>${c.tracking_url ? `<a href="${esc(c.tracking_url)}" target="_blank" rel="noopener">${esc(c.tracking_url)}</a>` : "-"}</td>
            <td>
                <button class="small_button edit_btn" data-action="edit" data-id="${c.id}">Edit</button>
                <button class="small_button delete_btn" data-action="delete" data-id="${c.id}">Delete</button>
            </td>
        </tr>`)
        .join("");
}

function addDistrict() {
    const name = $("area_name").value.trim();
    if (!name) return alert("Area name eka danna");
    if (!state.couriers.length) return alert("Passe area add karanna kalin courier company ekak add karanna");
    if (state.districts.some((d) => d.name.toLowerCase() === name.toLowerCase()))
        return alert("Me area eka already thiyenawa");

    const prices = {};
    state.couriers.forEach((c) => (prices[c.id] = 0));
    state.districts.push({ id: uid("d"), name, in_shop: true, prices });
    $("area_name").value = "";
    persist();
    renderAll();
}

function editOrSaveDistrict(id) {
    if (editingDistrictId === id) {
        // Save name
        const input = document.querySelector(`tr[data-district="${id}"] .area_name_input`);
        const name = input.value.trim();
        if (!name) return alert("Area name eka empty wenna ba");
        if (state.districts.some((d) => d.id !== id && d.name.toLowerCase() === name.toLowerCase()))
            return alert("Me area eka already thiyenawa");
        state.districts.find((d) => d.id === id).name = name;
        editingDistrictId = null;
        persist();
    } else {
        editingDistrictId = id;
    }
    renderDistricts();
}

function deleteDistrict(id) {
    if (!confirm("Me area eka delete karanna ona?")) return;
    state.districts = state.districts.filter((d) => d.id !== id);
    if (editingDistrictId === id) editingDistrictId = null;
    persist();
    renderDistricts();
}

function renderDistricts() {
    const head = $("district_table_head");
    const body = $("district_table_body");

    head.innerHTML = `<tr>
        <th>Area Name</th>
        ${state.couriers.map((c) => `<th>${esc(c.name)} <span class="muted">(1st kg)</span></th>`).join("")}
        <th>In Shop</th>
        <th>Action</th>
    </tr>`;

    const cols = state.couriers.length + 3;
    if (!state.districts.length) {
        body.innerHTML = `<tr><td colspan="${cols}" class="empty_row">Areas danata naha</td></tr>`;
        return;
    }

    body.innerHTML = state.districts
        .map((d) => {
            const editing = editingDistrictId === d.id;
            return `
        <tr data-district="${d.id}">
            <td>${editing
                ? `<input type="text" class="area_name_input" value="${esc(d.name)}">`
                : `<strong>${esc(d.name)}</strong>`}</td>
            ${state.couriers
                .map((c) => `<td><input type="number" min="0" class="rate_input price_input" data-courier="${c.id}" value="${d.prices[c.id] ?? 0}"></td>`)
                .join("")}
            <td>
                <label class="switch">
                    <input type="checkbox" class="shop_toggle" ${d.in_shop ? "checked" : ""}>
                    <span class="slider"></span>
                </label>
            </td>
            <td>
                <button class="small_button edit_btn" data-action="edit" data-id="${d.id}">${editing ? "Save" : "Edit"}</button>
                <button class="small_button delete_btn" data-action="delete" data-id="${d.id}">Delete</button>
            </td>
        </tr>`;
        })
        .join("");
}


function renderAll() {
    renderCouriers();
    renderDistricts();
}

$("courier_add_btn").addEventListener("click", addOrUpdateCourier);
$("district_add_btn").addEventListener("click", addDistrict);

$("courier_table_body").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.action === "edit") editCourier(btn.dataset.id);
    if (btn.dataset.action === "delete") deleteCourier(btn.dataset.id);
});

$("district_table_body").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.action === "edit") editOrSaveDistrict(btn.dataset.id);
    if (btn.dataset.action === "delete") deleteDistrict(btn.dataset.id);
});

$("district_table_body").addEventListener("change", (e) => {
    const row = e.target.closest("tr[data-district]");
    if (!row) return;
    const d = state.districts.find((x) => x.id === row.dataset.district);

    if (e.target.classList.contains("price_input")) {
        let v = Number(e.target.value);
        if (isNaN(v) || v < 0) v = 0;
        e.target.value = v;
        d.prices[e.target.dataset.courier] = v;
        e.target.classList.add("saved");
        setTimeout(() => e.target.classList.remove("saved"), 800);
        persist();
        toast("Price saved ✔");
    } else if (e.target.classList.contains("shop_toggle")) {
        d.in_shop = e.target.checked;
        persist();
        toast("Saved ✔");
    }
});

loadData();
