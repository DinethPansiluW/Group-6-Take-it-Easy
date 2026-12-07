
// App Script URL
const url = String(window.TIE_API_URL || "").trim();


// Find an HTML element.
const $ = (s, r = document) => r.querySelector(s);


// Convert HTML special characters into safe text.
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}


// Convert a value into a number.
function num(v) {
  const value = Number(v);

  if (value) {
    return value;
  } else {
    return 0;
  }
}


// Convert a number into LKR.
function money(n) {
  return "LKR " + Math.round(num(n)).toLocaleString("en-US");
}


// Show a message to the user.
function toast(msg) {
  alert(msg);
}


// Show an icon.
function ico(name) {
  if (name === "edit") {
    return "✏️ ";
  } else if (name === "trash") {
    return "🗑️ ";
  } else {
    return "";
  }
}


// Ask the user before deleting a coupon.
async function confirmBox(title, text) {
  return confirm(title + "\n\n" + text);
}


// Connect to Google Apps Script.
async function api(payload) {

  if (!url) {
    throw new Error("Web App link is missing. Open js/config.js and paste it there.");
  }

  let res;

  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    throw new Error("Could not reach Google. Check your internet connection and the link.");
  }

  let data;

  try {
    data = await res.json();
  } catch (e) {
    throw new Error("Unexpected reply. Is the Web App deployed with 'Who has access: Anyone'?");
  }

  if (!data.ok) {
    throw new Error(data.error || "Server error");
  }

  return data;
}


// Start the save process.
let saveChain = Promise.resolve();


// Save data one by one and handle errors.
function queueSave(job) {
  S.busy++;

  const p = saveChain.then(job);

  saveChain = p.catch(() => { });

  return p.then(
    function () {
      return true;
    },
    function (e) {
      toast(e.message);
      S.failed = true;
      return false;
    }
  ).finally(function () {
    S.busy--;

    if (S.failed && !S.busy) {
      S.failed = false;

      loadData()
        .then(render)
        .catch(e => toast(e.message));
    }
  });
}


// Store the admin password, coupons and save status.
const S = {
  pw: "",
  coupons: [],
  cpEdit: null,
  busy: 0,
  failed: false
};


// Save all coupon details to Google Sheets.
function saveCouponsTbl() {
  return queueSave(() => api({
    action: "saveTable",
    password: S.pw,
    table: "coupons",

    rows: S.coupons.map(c => ({
      Code: c.Code,
      Type: c.Type,
      Value: c.Value,
      MinOrder: c.MinOrder,
      Payment: c.Payment,
      Start: c.Start,
      End: c.End,
      Active: c.Active
    }))
  }));
}


// Get coupon data from Google Sheets.
async function loadData() {
  const a = await api({
    action: "getAdminAll",
    password: S.pw
  });

  S.coupons = normCoupons(a.coupons);
}


// Clean coupon data before using it.
function normCoupons(rows) {
  const validRows = (rows || []).filter(function (r) {
    if (r && r.Code) {
      return true;
    } else {
      return false;
    }
  });

  return validRows.map(function (r) {

    let type;

    if (["percent", "fixed", "freeship"].includes(r.Type)) {
      type = r.Type;
    } else {
      type = "percent";
    }

    let payment;

    if (r.Payment) {
      payment = r.Payment;
    } else {
      payment = "ALL";
    }

    let active = true;

    if (
      r.Active === false ||
      String(r.Active).toLowerCase() === "false" ||
      r.Active === 0 ||
      r.Active === "0"
    ) {
      active = false;
    }

    return {
      Code: String(r.Code).toUpperCase(),
      Type: type,
      Value: num(r.Value),
      MinOrder: num(r.MinOrder),
      Payment: payment,
      Start: "",
      End: "",
      Active: active
    };
  });
}


// Show the discount details of a coupon.
function cpLabel(c) {
  if (c.Type === "percent") {
    return c.Value + "% off";
  } else if (c.Type === "fixed") {
    return money(c.Value) + " off";
  } else {
    return "Free delivery";
  }
}


// Show all coupons in the table.
function renderCpGrid() {

  $("#coupon_count").textContent = S.coupons.length;

  if (S.coupons.length === 0) {
    $("#coupon_table_body").closest(".table_container").classList.add("hidden");
  } else {
    $("#coupon_table_body").closest(".table_container").classList.remove("hidden");
  }

  $("#coupon_table_body").innerHTML = S.coupons.map(function (c, i) {

    let rowClass = "";

    if (c.Active) {
      rowClass = "";
    } else {
      rowClass = "off";
    }

    let minimumOrder;

    if (c.MinOrder) {
      minimumOrder = money(c.MinOrder);
    } else {
      minimumOrder = "No minimum";
    }

    let payment;

    if (c.Payment === "ALL") {
      payment = "All methods";
    } else {
      payment = esc(c.Payment) + " only";
    }

    return `
      <tr class="${rowClass}">
        <td class="mono"><b>${esc(c.Code)}</b></td>
        <td>${esc(cpLabel(c))}</td>
        <td>${minimumOrder}</td>
        <td>${payment}</td>
        <td class="actions_cell">
          <button class="btn small" data-cx="editcp" data-i="${i}">
          Edit
          </button>

          <button class="btn small danger" data-cx="delcp" data-i="${i}">
          Delete
          </button>
        </td>
      </tr>
    `;
  }).join("");

  if (S.coupons.length > 0) {
    $("#coupon_empty_message").classList.add("hidden");
  } else {
    $("#coupon_empty_message").classList.remove("hidden");
  }
}


// Update the coupon table and form.
function render() {
  renderCpGrid();
  cpTypeUI();
}


// Change the form based on the selected discount type.
function cpTypeUI() {
  const t = $("#discount_type").value;

  if (t === "freeship") {
    $("#discount_value_group").classList.add("hidden");
  } else {
    $("#discount_value_group").classList.remove("hidden");
  }

  if (t === "percent") {
    $("#discount_label").textContent = "Discount Value (%)";
    $("#discount_value").placeholder = "e.g. 10";
  } else {
    $("#discount_label").textContent = "Discount Value (LKR)";
    $("#discount_value").placeholder = "e.g. 200";
  }
}


// Fill the form when editing or clear it when creating a new coupon.
function setCouponForm(c) {
  const f = $("#coupon_form").elements;

  if (c) {
    f.code.value = c.Code;
    f.code.readOnly = true;
    f.type.value = c.Type;
    f.value.value = c.Value ? c.Value : "";
    f.min.value = c.MinOrder ? c.MinOrder : "";
    f.pay.value = c.Payment;

    $("#coupon_title").textContent = "Edit coupon " + c.Code;
    $("#coupon_submit_text").textContent = "Update Coupon";
    $("#coupon_cancel_btn").classList.remove("hidden");

  } else {
    f.code.value = "";
    f.code.readOnly = false;
    f.type.value = "percent";
    f.value.value = "";
    f.min.value = "";
    f.pay.value = "ALL";

    $("#coupon_title").textContent = "Coupon / Voucher Codes";
    $("#coupon_submit_text").textContent = "Create Coupon";
    $("#coupon_cancel_btn").classList.add("hidden");
  }

  cpTypeUI();
}


// Check the details and create a new coupon or update an existing one.
function saveCoupon(f) {
  const e = f.elements;

  const code = e.code.value.trim().toUpperCase();
  const type = e.type.value;
  const value = num(e.value.value);
  const min = Math.max(0, num(e.min.value));

  const ed = S.cpEdit;

  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
    return toast("Code: 3–20 letters / numbers (no spaces)");
  }

  if (!ed && S.coupons.some(c => c.Code === code)) {
    return toast("Coupon " + code + " already exists");
  }

  if (type === "percent" && (value <= 0 || value > 100)) {
    return toast("Percentage must be between 1 and 100");
  }

  if (type === "fixed" && value <= 0) {
    return toast("Enter a discount amount in LKR");
  }

  let discountValue;

  if (type === "freeship") {
    discountValue = 0;
  } else {
    discountValue = value;
  }

  const rec = {
    Code: code,
    Type: type,
    Value: discountValue,
    MinOrder: min,
    Payment: e.pay.value,
    Start: "",
    End: "",
    Active: true
  };

  if (ed) {
    const i = S.coupons.findIndex(c => c.Code === ed);

    if (i === -1) {
      return toast("Coupon not found");
    }

    rec.Active = S.coupons[i].Active;
    S.coupons[i] = rec;

  } else {
    S.coupons.unshift(rec);
  }

  S.cpEdit = null;

  // Clear the form and refresh the table.
  setCouponForm(null);
  render();

  if (ed) {
    toast("Coupon updated");
  } else {
    toast("Coupon " + code + " created");
  }

  // Save the updated coupon list.
  saveCouponsTbl();
}


// Ask for confirmation and delete the selected coupon.
async function deleteCoupon(i) {
  const c = S.coupons[i];

  const answer = await confirmBox(
    "Delete coupon " + c.Code + "?",
    "Customers will no longer be able to use this code. Old orders keep their own record."
  );

  if (!answer) {
    return;
  }

  S.coupons.splice(i, 1);

  if (S.cpEdit === c.Code) {
    S.cpEdit = null;
    setCouponForm(null);
  }

  renderCpGrid();

  toast("Coupon " + c.Code + " deleted");

  saveCouponsTbl();
}


// Handle Cancel, Edit and Delete button clicks.
document.addEventListener("click", e => {

  if (e.target.closest("#coupon_cancel_btn")) {
    S.cpEdit = null;
    setCouponForm(null);
    return;
  }

  const b = e.target.closest("button[data-cx]");

  if (!b) {
    return;
  }

  const a = b.dataset.cx;
  const i = Number(b.dataset.i);

  if (a === "editcp") {
    S.cpEdit = S.coupons[i].Code;
    setCouponForm(S.coupons[i]);

    $("#coupon_form").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

  } else if (a === "delcp") {
    deleteCoupon(i);
  }
});


// Run the save function when the coupon form is submitted.
$("#coupon_form").addEventListener("submit", e => {
  e.preventDefault();
  saveCoupon(e.target);
});


// Update the form when the discount type changes.
$("#discount_type").addEventListener("change", cpTypeUI);
