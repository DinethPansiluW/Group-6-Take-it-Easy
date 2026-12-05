// =====================================================================
//  script.js - Take it Easy shop page (items, product detail, cart button)
//  Order: 1 (removed) > 2 State > 3 Helpers > 4 Route (#admin) > 5 Load items
//         6 Categories > 7 Product cards > 8 Search > 9 Product detail
//         10 Cart > 11 Track order > 12 Footer > 13 Hero > 14 Start
//  Cart + checkout is done by js/checkout.js (drawer). Admin is in admin/ (admin/admin.html).
// =====================================================================

// ---------------------------------------------------------------------
//  2. STATE
// ---------------------------------------------------------------------
const CART_KEY = "tie_cart";          // same key js/checkout.js reads
let items = [];                       // items shown in the shop (loaded from the Google Sheet)
let selectedCategory = "All";
let activeDetailItem = null;          // item open in the detail view
let selectedVariantIndex = 0;
let detailQty = 1;
let cart = loadCart();                // { cartKey, id, name, variant, price, cost, weight, image, stock, qty }

// ---------------------------------------------------------------------
//  3. HELPERS
// ---------------------------------------------------------------------
const $ = id => document.getElementById(id);
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
const money = n => "LKR " + (Number(n) || 0).toLocaleString("en-US");

// Placeholder image (works offline)
function sampleImg(emoji, c1, c2, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="600" height="450" fill="url(#g)"/><text x="300" y="240" font-size="150" text-anchor="middle">${emoji}</text><text x="300" y="380" font-size="30" font-family="Arial" font-weight="bold" fill="#ffffff" text-anchor="middle">${label}</text></svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

// Resize Google Drive images, empty link = placeholder
function displayImageUrl(url, width = 640) {
  const v = String(url || "").trim();
  if (!v) return sampleImg("📦", "#e5e7eb", "#cbd5e1", "Product photo");
  if (/^https?:\/\/lh[0-9]+\.googleusercontent\.com\/d\//i.test(v)) return v.replace(/=w[0-9]+(?:-h[0-9]+)?(?:-[a-z0-9-]+)?$/i, "") + "=w" + width;
  return v;
}

// Discount helpers: sale price counts only if lower than the normal price and inside the date range
function tieToday() {
  try { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}
function discountWindowOpen(item) {
  const t = tieToday(), s = String(item.DiscountStart || "").slice(0, 10), e = String(item.DiscountEnd || "").slice(0, 10);
  return (!s || t >= s) && (!e || t <= e);
}
function salePrice(item, base, disc) {
  base = Number(base) || 0; disc = Number(disc) || 0;
  return (disc > 0 && disc < base && discountWindowOpen(item)) ? disc : base;
}
const itemSale = item => salePrice(item, item.Price, item.DiscountPrice);
const variantSale = (item, v) => salePrice(item, v.price, v.dprice);

// Variants as an array (sheet stores them as JSON text)
function parseVariants(item) {
  try { return typeof item.SubVariants === "string" ? JSON.parse(item.SubVariants || "[]") : (item.SubVariants || []); }
  catch (e) { return []; }
}
const coverOf = item => (item.Images && item.Images.length ? item.Images[0] : item.ImageURL) || "";

// Lowest / highest sale price of an item + is any variant on sale
function itemPriceInfo(item) {
  const vs = parseVariants(item);
  const pairs = vs.length ? vs.map(v => [Number(v.price) || 0, variantSale(item, v)]) : [[Number(item.Price) || 0, itemSale(item)]];
  const sales = pairs.map(p => p[1]);
  return { min: Math.min(...sales), max: Math.max(...sales), hasDisc: pairs.some(p => p[1] < p[0]), single: pairs.length === 1, base: pairs[0][0] };
}
// "LKR sale" in red + struck-through old price
function priceHtml(base, sale) {
  base = Number(base) || 0; sale = Number(sale) || 0;
  return sale < base
    ? `<span class="price-now">${money(sale)}</span> <s class="price-old">${money(base)}</s>`
    : money(base);
}

// Small bottom message
function showCartToast(text) {
  let t = $("cartToast");
  if (!t) { t = document.createElement("div"); t.id = "cartToast"; t.className = "cart-toast"; document.body.appendChild(t); }
  t.innerText = text;
  t.classList.add("show");
  clearTimeout(showCartToast._timer);
  showCartToast._timer = setTimeout(() => t.classList.remove("show"), 2200 + text.length * 25);
}
const notify = msg => showCartToast(String(msg));

// ---------------------------------------------------------------------
//  4. ROUTE  (#admin opens the admin page)
// ---------------------------------------------------------------------
const ADMIN_URL = "admin/admin.html";

function checkRoute() {
  const h = window.location.hash.toLowerCase().replace(/^#\/?/, "").replace(/\/+$/, "");
  if (h === "admin") {
    window.location.replace(ADMIN_URL);     // replace = Back button does not loop
  }
}
window.addEventListener("hashchange", checkRoute);
checkRoute();                               // also run at once, so #admin never waits for the shop to load

// Logo click: back to the top of the shop
function showStorefront(e) {
  if (e) e.preventDefault();
  showStorefrontCatalog();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------------------------------------------------------------------
//  5. LOAD ITEMS  (from the Google Sheet only - no sample items)
// ---------------------------------------------------------------------
function normalizeItems(list) {
  list.forEach(i => {
    if (Array.isArray(i.SubVariants)) i.SubVariants = JSON.stringify(i.SubVariants);
    if (!i.SubVariants) i.SubVariants = "[]";
    if (!Array.isArray(i.Images)) i.Images = i.Images ? [i.Images] : [];
  });
  return list;
}

async function loadItems() {
  const loader = $("loader");
  let loadError = "";
  if (loader) loader.classList.remove("hidden");
  try {
    if (window.TIE_API && TIE_API.url) {
      const data = await TIE_API.get("getAll");
      if (Array.isArray(data.items)) items = data.items;
    } else {
      loadError = "The shop is not connected yet (API link missing in js/config.js).";
    }
  } catch (e) {
    console.warn("Items from server not available:", e.message);
    loadError = "Could not load products. Please check your internet and refresh the page.";
  }
  normalizeItems(items);
  if (loader) loader.classList.add("hidden");
  renderCategories();
  renderProducts();
  if (loadError && !items.length) $("productGrid").innerHTML = `<p class="muted-text" style="grid-column:1/-1;text-align:center;padding:40px 0;">${esc(loadError)}</p>`;
}

// ---------------------------------------------------------------------
//  6. CATEGORIES  (dropdown menu in the top bar)
// ---------------------------------------------------------------------
function renderCategories() {
  const cats = ["All", ...new Set(items.map(i => (i.Category || "").trim()).filter(Boolean))];
  if (!cats.includes(selectedCategory)) selectedCategory = "All";
  const btn = (c, cls) => `<button type="button" data-cat="${esc(c)}" class="${cls} ${selectedCategory === c ? "active" : ""}">${esc(c)}</button>`;

  $("categoryTabs").innerHTML = cats.map(c => btn(c, "cat-btn")).join("");
  $("catMenuLabel").innerText = selectedCategory === "All" ? "Categories" : selectedCategory;
}

// One click handler for every category button
document.addEventListener("click", e => {
  const b = e.target.closest("[data-cat]");
  if (b) setCategory(b.dataset.cat);
});

function setCategory(cat) {
  selectedCategory = cat;
  renderCategories();
  renderProducts();
  closeCatMenu();
}

// "Categories" dropdown in the top bar
function toggleCatMenu(e) {
  if (e) e.stopPropagation();
  const dd = $("categoryTabs"), open = dd.classList.contains("hidden");
  dd.classList.toggle("hidden", !open);
  $("catMenu").classList.toggle("open", open);
  $("catMenuBtn").setAttribute("aria-expanded", open ? "true" : "false");
}
function closeCatMenu() {
  const dd = $("categoryTabs");
  if (!dd) return;
  dd.classList.add("hidden");
  $("catMenu").classList.remove("open");
  $("catMenuBtn").setAttribute("aria-expanded", "false");
}
document.addEventListener("click", e => { if (!e.target.closest("#catMenu")) closeCatMenu(); });

// ---------------------------------------------------------------------
//  7. PRODUCT CARDS
// ---------------------------------------------------------------------
function renderProducts() {
  const query = ($("searchInput").value || "").toLowerCase().trim();
  const sort = $("sortSelect").value;

  const filtered = items.filter(item => {
    const matchCat = selectedCategory === "All" || item.Category === selectedCategory;
    const matchSearch = !query || String(item.Name).toLowerCase().includes(query)
      || String(item.Category || "").toLowerCase().includes(query)
      || String(item.Description || "").toLowerCase().includes(query);
    return matchCat && matchSearch;
  });

  if (sort === "az") filtered.sort((a, b) => a.Name.localeCompare(b.Name));
  if (sort === "za") filtered.sort((a, b) => b.Name.localeCompare(a.Name));
  if (sort === "low-high") filtered.sort((a, b) => itemPriceInfo(a).min - itemPriceInfo(b).min);
  if (sort === "high-low") filtered.sort((a, b) => itemPriceInfo(b).min - itemPriceInfo(a).min);

  $("productGrid").innerHTML = filtered.length
    ? filtered.map((item, i) => productCardHtml(item, i < 4)).join("")
    : `<p class="muted-text" style="grid-column:1/-1;text-align:center;padding:40px 0;">No products found.</p>`;
}

// One card (click opens the detail view)
function productCardHtml(item, prioritize = false) {
  const vs = parseVariants(item);
  const pi = itemPriceInfo(item);
  const inStock = (vs.length ? vs.some(v => Number(v.qty) > 0) : Number(item.Stock) > 0);

  let priceDisplay;
  if (pi.single || !vs.length) {
    priceDisplay = priceHtml(pi.base, pi.min);
  } else {
    const range = (a, b) => a === b ? money(a) : `${money(a)} - ${Number(b).toLocaleString("en-US")}`;
    const oldMin = Math.min(...vs.map(v => Number(v.price) || 0)), oldMax = Math.max(...vs.map(v => Number(v.price) || 0));
    priceDisplay = pi.hasDisc
      ? `<span class="price-now">${range(pi.min, pi.max)}</span> <s class="price-old">${range(oldMin, oldMax)}</s>`
      : range(pi.min, pi.max);
  }

  return `
    <div class="product-card" onclick="openProductDetail('${esc(item.ID)}')" style="cursor:pointer;">
      <div class="product-img-wrap">
        <span class="stock-pill ${inStock ? "in-stock" : "out-stock"}">${inStock ? "IN STOCK" : "OUT OF STOCK"}</span>
        ${pi.hasDisc ? `<span class="sale-pill">SALE</span>` : ""}
        <img src="${esc(displayImageUrl(coverOf(item), 480))}" alt="${esc(item.Name)}" loading="${prioritize ? "eager" : "lazy"}" decoding="async"
             onerror="this.onerror=null;this.src='${sampleImg("📦", "#e5e7eb", "#cbd5e1", "No photo")}'" />
      </div>
      <div class="product-body">
        <div>
          <p class="product-cat">${esc(item.Category || "General")}</p>
          <h3 class="product-title">${esc(item.Name)}</h3>
          ${vs.length ? `<p class="muted-text">${vs.length} variants available</p>` : ""}
        </div>
        <div class="product-footer" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div><span class="price-label">Price</span> <span class="price-val">${priceDisplay}</span></div>
        </div>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------
//  8. SEARCH
// ---------------------------------------------------------------------
function onSearchInput() {
  const input = $("searchInput");
  $("searchClear").classList.toggle("hidden", !input.value);
  if (!$("productDetailView").classList.contains("hidden")) showStorefrontCatalog();
  renderProducts();
  const sec = $("catalogSection");   // scroll down to the results
  if (input.value && sec.getBoundingClientRect().top > window.innerHeight * 0.6) sec.scrollIntoView({ behavior: "smooth", block: "start" });
}
function clearSearch() {
  const input = $("searchInput");
  input.value = "";
  onSearchInput();
  input.focus();
}

// ---------------------------------------------------------------------
//  9. PRODUCT DETAIL  (photos, variants, qty, Add to cart / Buy now)
// ---------------------------------------------------------------------
function openProductDetail(id) {
  const item = items.find(i => String(i.ID) === String(id));
  if (!item) return;
  activeDetailItem = item;
  selectedVariantIndex = 0;
  detailQty = 1;

  $("productDetailView").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $("detailCategoryPill").innerText = item.Category || "General";
  $("detailTitle").innerText = item.Name;
  $("detailDescription").innerText = item.Description || "No description provided for this product.";
  $("detailQtyVal").innerText = "1";

  // photos
  const imgs = (item.Images && item.Images.length ? item.Images : [item.ImageURL || ""]);
  $("detailMainImg").src = displayImageUrl(imgs[0], 1000);
  $("detailThumbnails").innerHTML = imgs.length > 1 ? imgs.map((src, idx) => `
    <div onclick="$('detailMainImg').src='${esc(displayImageUrl(src, 1000))}'" style="width:70px;height:70px;border-radius:8px;overflow:hidden;border:2px solid ${idx === 0 ? "var(--dark-green)" : "#e2e8f0"};cursor:pointer;">
      <img src="${esc(displayImageUrl(src, 140))}" loading="lazy" alt="Product thumbnail" style="width:100%;height:100%;object-fit:cover;" />
    </div>`).join("") : "";

  // variants
  const vs = parseVariants(item);
  $("detailVariantsSection").classList.toggle("hidden", !vs.length);
  $("detailVariantsList").innerHTML = vs.map((v, idx) => `
    <div onclick="selectDetailVariant(${idx})" id="detail-var-${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:12px;border:2px solid ${idx === 0 ? "#059669" : "#e2e8f0"};border-radius:10px;cursor:pointer;background:#fff;margin-bottom:8px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${v.image ? `<img src="${esc(displayImageUrl(v.image, 120))}" loading="lazy" style="width:40px;height:40px;object-fit:cover;border-radius:6px;" />` : ""}
        <div>
          <div style="font-weight:700;color:#0f172a;">${esc(v.name)}</div>
          <div class="muted-text">Weight: ${v.weight ?? item.Weight_g ?? 350}g | Stock: ${v.qty ?? 0}</div>
        </div>
      </div>
      <div style="font-weight:800;color:#059669;font-size:16px;">${priceHtml(v.price, variantSale(item, v))}</div>
    </div>`).join("");
  updateDetailPriceDisplay();
}

function showStorefrontCatalog() {          // close the detail view
  $("productDetailView").classList.add("hidden");
  document.body.style.overflow = "";
}

function selectDetailVariant(idx) {
  selectedVariantIndex = idx;
  detailQty = 1;
  $("detailQtyVal").innerText = "1";
  const vs = parseVariants(activeDetailItem);
  vs.forEach((_, i) => { const el = $("detail-var-" + i); if (el) el.style.borderColor = i === idx ? "#059669" : "#e2e8f0"; });
  if (vs[idx] && vs[idx].image) $("detailMainImg").src = displayImageUrl(vs[idx].image, 1000);
  updateDetailPriceDisplay();
}

// Price box of the selected variant (or of the item)
function updateDetailPriceDisplay() {
  const item = activeDetailItem, vs = parseVariants(item);
  const v = vs.length ? (vs[selectedVariantIndex] || vs[0]) : null;
  $("detailPriceDisplay").innerHTML = v ? priceHtml(v.price, variantSale(item, v)) : priceHtml(item.Price, itemSale(item));
}

// Stock of the selected variant (or of the item)
function detailStock() {
  const vs = parseVariants(activeDetailItem);
  return vs.length ? Math.max(0, Number((vs[selectedVariantIndex] || {}).qty) || 0) : Math.max(0, Number(activeDetailItem.Stock) || 0);
}

function adjustDetailQty(delta) {
  if (!activeDetailItem) return;
  const available = detailStock();
  const next = Math.max(1, Math.min(available || 1, detailQty + delta));
  if (next === detailQty && delta > 0) notify(`Only ${available} item(s) available in stock.`);
  detailQty = next;
  $("detailQtyVal").innerText = detailQty;
}

// Build the cart line of what is selected (checkout.js line shape)
function buildDetailCartItem() {
  const item = activeDetailItem, vs = parseVariants(item);
  let variant = "", price = itemSale(item), cost = Number(item.Cost) || 0, weight = Number(item.Weight_g) || 350;
  let image = coverOf(item);
  if (vs.length) {
    const v = vs[selectedVariantIndex] || vs[0];
    variant = v.name;
    price = variantSale(item, v);
    cost = Number(v.cost || item.Cost) || 0;
    weight = Number(v.weight || item.Weight_g || 350);
    if (v.image) image = v.image;
  }
  return { cartKey: item.ID + "_" + variant, id: item.ID, name: item.Name, variant, price, cost, weight, image, stock: detailStock(), qty: detailQty };
}

// Add to cart: stock check, save, then open the cart drawer
function addDetailToCart() {
  if (!activeDetailItem) return false;
  const line = buildDetailCartItem();
  const existing = cart.find(c => c.cartKey === line.cartKey);
  const already = existing ? Number(existing.qty) || 0 : 0;
  if (line.stock <= 0) { notify(`${line.name}${line.variant ? " (" + line.variant + ")" : ""} is out of stock.`); return false; }
  if (already + line.qty > line.stock) { notify(`Only ${line.stock} item(s) available. You already have ${already} in your cart.`); return false; }
  if (existing) existing.qty += line.qty; else cart.push(line);
  saveCart();
  showStorefrontCatalog();
  openCart();
  return true;
}

// Buy now = checkout only this item (the normal cart stays untouched)
function buyNowDetail() {
  if (!activeDetailItem) return;
  const line = buildDetailCartItem();
  if (line.stock <= 0) return notify(`${line.name}${line.variant ? " (" + line.variant + ")" : ""} is out of stock.`);
  if (line.qty > line.stock) return notify(`Only ${line.stock} item(s) available.`);
  showStorefrontCatalog();
  if (typeof window.openBuyNow === "function") window.openBuyNow(line);
  else notify("Checkout is not loaded. Check that js/checkout.js is in the js folder.");
}

// ---------------------------------------------------------------------
//  10. CART  (stored in localStorage, shown by js/checkout.js)
// ---------------------------------------------------------------------
function loadCart() {
  try { const c = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
  updateBadges();
}
function updateBadges() {
  $("cartCount").innerText = cart.reduce((s, c) => s + (Number(c.qty) || 0), 0);
}

// Open the cart / checkout drawer
function openCart() {
  if (typeof window.openCheckout === "function") window.openCheckout();
  else notify("Checkout is not loaded. Check that js/checkout.js is in the js folder.");
}

// Cart changed inside the drawer (or in another tab): update the badge
window.addEventListener("tie-cart-changed", () => { cart = loadCart(); updateBadges(); });
window.addEventListener("storage", e => { if (e.key === CART_KEY) { cart = loadCart(); updateBadges(); } });

// ---------------------------------------------------------------------
//  11. TRACK ORDER  (sends the order id to our WhatsApp)
// ---------------------------------------------------------------------
const SHOP_WHATSAPP = "94771037673";

function openTrackModal() { $("trackResult").classList.add("hidden"); $("trackModal").classList.remove("hidden"); $("trackOrderIdInput").focus(); }
function closeModal(id) { $(id).classList.add("hidden"); }

// The steps a customer sees, in order. The key is the Status saved in the Google Sheet.
const TRACK_STEPS = [
  ["Placed", "Order placed"],
  ["Order Accept", "Order accepted"],
  ["Ready", "Packed and ready"],
  ["Hand over to courier", "With the courier"],
  ["Delivered", "Delivered"]
];

// trackOrderStatus(): asks the Google Sheet for this Order ID and shows the answer inside the pop-up.
async function trackOrderStatus() {
  const id = $("trackOrderIdInput").value.trim().toUpperCase();
  if (!id) return notify("Please enter your Order ID.");
  const box = $("trackResult"), btn = $("trackBtn");
  const waLink = `<a href="https://wa.me/${SHOP_WHATSAPP}?text=${encodeURIComponent("Hi Take it Easy.lk! Please check my order status. Order ID: " + id)}" target="_blank" rel="noopener">Ask us on WhatsApp</a>`;
  box.classList.remove("hidden"); box.innerHTML = "Checking…"; btn.disabled = true;
  try {
    const r = await TIE_API.get("trackOrder", { orderId: id });
    if (!r.found) { box.innerHTML = `<p><b>Order not found.</b> Please check the Order ID and try again.</p><p>${waLink}</p>`; return; }
    let html = `<p class="track-id">${esc(r.orderId)}</p>`;
    if (r.status === "Declined") html += `<p class="track-bad">This order was declined.</p>`;
    else if (r.status === "Delivery Failed") html += `<p class="track-bad">The delivery failed. We will contact you.</p>`;
    else {
      const at = Math.max(0, TRACK_STEPS.findIndex(s => s[0] === r.status));       // which step we are at
      html += `<ul class="track-steps">` + TRACK_STEPS.map((s, i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}">${i <= at ? "&#10003;" : "&#9675;"} ${s[1]}</li>`).join("") + `</ul>`;
    }
    if (r.trackingNumber) {
      html += `<p>Courier: <b>${esc(r.courier || "-")}</b><br>Tracking number: <b>${esc(r.trackingNumber)}</b></p>`;
      if (/^https?:\/\//i.test(r.trackingUrl)) html += `<p><a href="${esc(r.trackingUrl)}" target="_blank" rel="noopener">Track your parcel on the courier site</a></p>`;
    }
    box.innerHTML = html;
  } catch (err) {
    box.innerHTML = `<p>We could not check it right now.</p><p>${waLink}</p>`;   // no internet / server problem: WhatsApp still works
  } finally { btn.disabled = false; }
}

// Esc closes the detail view and pop-ups
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  showStorefrontCatalog();
  closeModal("trackModal");
});

// ---------------------------------------------------------------------
//  12. FOOTER EMAIL
// ---------------------------------------------------------------------
function sendFooterEmail() {
  const from = $("footerEmailFrom").value.trim(), msg = $("footerEmailMsg").value.trim();
  const status = $("footerEmailStatus"), to = "support@takeiteasy.lk";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) { status.innerText = "Please enter a valid email address."; return; }
  if (!msg) { status.innerText = "Please type your message."; return; }
  const subject = "Customer inquiry from Take it Easy.lk";
  const body = `${msg}\n\n---\nCustomer email: ${from}`;
  status.innerText = "Opening your email app...";
  window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// ---------------------------------------------------------------------
//  13. HERO  (rotating text on the home banner)
// ---------------------------------------------------------------------
const HERO_SLIDES = [
  ["Big tech.", "Bigger savings.", "Phones, laptops, storage and accessories delivered islandwide. Apply a voucher at checkout for a discount or cheaper delivery."],
  ["Free delivery,", "islandwide.", "Selected vouchers give free or reduced delivery. Pick the courier that suits your area."],
  ["Pay later", "with Koko.", "Split the cost of bigger purchases at checkout. The service charge is shown before you confirm."]
];
let heroIndex = 0, heroTimer = null;

function showHeroSlide(i, first) {
  const box = $("heroText");
  if (!box) return;
  const swap = () => {
    const s = HERO_SLIDES[i];
    $("heroTitle").innerHTML = `${s[0]}<br /><strong>${s[1]}</strong>`;
    $("heroSub").innerText = s[2];
    document.querySelectorAll(".hero-card").forEach((c, n) => { c.classList.toggle("active", n === i); c.classList.toggle("dim", n !== i); });
    document.querySelectorAll(".hero-dots button").forEach((d, n) => d.classList.toggle("on", n === i));
    box.classList.remove("out", "in");
    void box.offsetWidth;                 // restart the animation
    box.classList.add("in");
  };
  heroIndex = i;
  if (first) return swap();
  box.classList.add("out");
  setTimeout(swap, 350);
}
function startHeroTimer() {
  clearInterval(heroTimer);
  heroTimer = setInterval(() => { if (!document.hidden) showHeroSlide((heroIndex + 1) % HERO_SLIDES.length); }, 5000);
}

// Keep the sticky bars below the top bar
function setNavHeight() {
  const nav = document.querySelector(".navbar");
  if (nav) document.documentElement.style.setProperty("--nav-h", nav.offsetHeight + "px");
}
window.addEventListener("resize", setNavHeight);

// ---------------------------------------------------------------------
//  14. START
// ---------------------------------------------------------------------
window.addEventListener("DOMContentLoaded", () => {
  checkRoute();                           // #admin -> admin page
  updateBadges();
  loadItems();

  setNavHeight();
  const nav = document.querySelector(".navbar");
  if (nav && "ResizeObserver" in window) new ResizeObserver(setNavHeight).observe(nav);

  const hero = document.querySelector(".hero"), dots = $("heroDots");
  if (hero && "IntersectionObserver" in window) new IntersectionObserver(es => hero.classList.toggle("paused", !es[0].isIntersecting)).observe(hero);
  if (!hero || !dots) return;
  HERO_SLIDES.forEach((_, n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", "Show message " + (n + 1));
    b.onclick = () => { showHeroSlide(n); startHeroTimer(); };
    dots.appendChild(b);
  });
  showHeroSlide(0, true);
  startHeroTimer();
});
