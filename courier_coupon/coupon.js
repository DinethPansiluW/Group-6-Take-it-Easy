// Paste your Google Apps Script Web App URL here (ends with /exec)
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwnhz6K6panPmynKNPUQo1o5AoY5FxkxgcNFT2uigsC8ZfIQV5J3mzM7CP62JzN3ySb/exec";

// ---------- get elements id ----------
const couponCode = document.getElementById("coupon_code");
const discountType = document.getElementById("discount_type");
const discountValueGroup = document.getElementById("discount_value_group");
const discountLabel = document.getElementById("discount_label");
const discountSymbol = document.getElementById("discount_symbol");
const discountValue = document.getElementById("discount_value");
const minOrderAmount = document.getElementById("min_order_amount");
const paymentMethod = document.getElementById("payment_method");
const addBtn = document.getElementById("add_coupon_btn");
const tableBody = document.getElementById("coupon_table_body");
const statusMessage = document.getElementById("status_message");

let coupons = [];

// ---------- Show message ----------
function showStatus(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.classList.toggle("error", isError);
}

function formatValue(type, value) {
    if (type === "Free Delivery") return "Free Delivery";
    if (type.includes("Percentage")) return value + "%";
    return "LKR " + value;
}

// ---------- Discount type change ----------
discountType.addEventListener("change", function () {
    discountValueGroup.style.display = "flex";
    discountValue.value = "";

    if (discountType.value === "percentage") {
        discountLabel.textContent = "Discount Percentage";
        discountSymbol.textContent = "%";
        discountValue.placeholder = "Enter percentage";
    } else if (discountType.value === "fixed") {
        discountLabel.textContent = "Discount Amount";
        discountSymbol.textContent = "LKR";
        discountValue.placeholder = "Enter amount";
    } else if (discountType.value === "delivery_discount") {
        discountLabel.textContent = "Delivery Fee Discount";
        discountSymbol.textContent = "LKR";
        discountValue.placeholder = "Enter delivery discount";
    } else if (discountType.value === "free_delivery") {
        discountValueGroup.style.display = "none";
    }
});

// ---------- Render table ----------
function renderTable() {
    tableBody.innerHTML = "";

    if (coupons.length === 0) {
        const row = document.createElement("tr");
        row.className = "empty_row";
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.textContent = "No coupons added yet.";
        row.appendChild(cell);
        tableBody.appendChild(row);
        return;
    }

    coupons.forEach(function (c, index) {
        const row = document.createElement("tr");
        const cells = [
            index + 1,
            c.code,
            c.discountType,
            formatValue(c.discountType, c.discountValue),
            "LKR " + c.minOrder,
            c.paymentMethod
        ];

        cells.forEach(function (text) {
            const td = document.createElement("td");
            td.textContent = text;   // textContent keeps user input safe
            row.appendChild(td);
        });

        tableBody.appendChild(row);
    });
}

// ---------- Add coupon ----------
addBtn.addEventListener("click", async function () {
    const code = couponCode.value.trim().toUpperCase();
    const typeValue = discountType.value;
    const typeLabel = discountType.options[discountType.selectedIndex].text;
    const isFreeDelivery = typeValue === "free_delivery";
    const value = isFreeDelivery ? 0 : Number(discountValue.value);
    const minOrder = Number(minOrderAmount.value) || 0;
    const payment = paymentMethod.value;

    // Validation
    if (!code) {
        showStatus("Please enter a coupon code.", true);
        return;
    }
    if (coupons.some(function (c) { return c.code === code; })) {
        showStatus("This coupon code already exists.", true);
        return;
    }
    if (!isFreeDelivery && (!value || value <= 0)) {
        showStatus("Please enter a valid discount value.", true);
        return;
    }
    if (typeValue === "percentage" && value > 100) {
        showStatus("Percentage cannot be more than 100.", true);
        return;
    }
    if (minOrder < 0) {
        showStatus("Min order amount cannot be negative.", true);
        return;
    }

    const coupon = {
        code: code,
        discountType: typeLabel,
        discountValue: value,
        minOrder: minOrder,
        paymentMethod: payment
    };

    // 1) Show in table
    coupons.push(coupon);
    renderTable();

    // 2) Send to Google Sheet
    addBtn.disabled = true;
    showStatus("Saving to Google Sheet...");

    // Send to Google Sheet
addBtn.disabled = true;
showStatus("Saving to Google Sheet...");

try {
    const response = await fetch(SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: {
            "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(coupon)
    });

    showStatus("Coupon request sent. Check Google Sheet.");

} catch (error) {

    console.error("Google Sheet Error:", error);

    showStatus("Could not send to Google Sheet.", true);
}

addBtn.disabled = false;
resetForm();
});

// ---------- Reset form ----------
function resetForm() {
    couponCode.value = "";
    discountType.value = "percentage";
    discountType.dispatchEvent(new Event("change"));
    minOrderAmount.value = 0;
    paymentMethod.selectedIndex = 0;
}

// ---------- Load existing coupons from Google Sheet ----------
async function loadCoupons() {
    if (SCRIPT_URL.indexOf("PASTE_YOUR") === 0) {
        renderTable();
        return;
    }

    try {
        const response = await fetch(SCRIPT_URL);
        const data = await response.json();
        coupons = data;
    } catch (error) {
        console.error("Could not load coupons:", error);
        showStatus("Could not load existing coupons from Google Sheet.", true);
    }

    renderTable();
}

loadCoupons();
