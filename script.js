// ================= PRODUCT CATALOG DATA =================
// Each product has "options" (sizes/variants), each with its own price.
// Edit the labels and prices below to match your real stock.
// ================= PRODUCT CATALOG DATA =================
// Local catalog (offline). Each option = one variant.
// price = normal price, dprice = discount price (optional), stock = qty, weight = grams, cost = your cost (optional).
// If window.TIE_API_URL is set (config.js), loadProducts() replaces this with items from the server.
let products = [
  {
    id: 1, category: "Laptops", name: "Lenovo LOQ 15 Gaming Laptop",
    options: [
      { label: "8GB / 512GB", price: 325000, dprice: 309000, stock: 5, weight: 2400, cost: 290000 },
      { label: "16GB / 512GB", price: 415000, stock: 3, weight: 2400, cost: 380000 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 2, category: "Electronics", name: "Wireless Earbuds Pro",
    options: [{ label: "Standard", price: 8500, stock: 20, weight: 150, cost: 6000 }],
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 3, category: "Clothing", name: "Men's Cotton T-Shirt",
    options: [
      { label: "S", price: 2500, stock: 10, weight: 200, cost: 1500 },
      { label: "M", price: 2600, stock: 10, weight: 220, cost: 1550 },
      { label: "L", price: 2700, stock: 0, weight: 240, cost: 1600 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 4, category: "Accessories", name: "Smart Watch Series X",
    options: [
      { label: "40mm", price: 18500, stock: 6, weight: 120, cost: 14000 },
      { label: "44mm", price: 19000, stock: 6, weight: 130, cost: 14500 },
      { label: "46mm", price: 19500, stock: 4, weight: 140, cost: 15000 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 5, category: "Accessories", name: "Portable Power Bank 20000mAh",
    options: [{ label: "Standard", price: 7900, dprice: 6900, stock: 15, weight: 450, cost: 5200 }],
    imageUrl: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=700&q=80"
  }
];

// ================= STATE =================
const CART_KEY = "tie_cart";   // same key checkout.js reads
let activeCategory = "All";
let searchQuery = "";
let sortBy = "featured";
const selectedOption = {};     // productId -> index of chosen variant
// cart line = { cartKey, id, name, variant, price, cost, weight, image, stock, qty }  (checkout.js shape)
let cart = loadCart();

// ================= DOM ELEMENTS =================
const productGrid = document.getElementById("productGrid");
const categoryPills = document.getElementById("categoryPills");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const cartCountEl = document.getElementById("cartCount");
const toastEl = document.getElementById("toast");
const cartDrawer = document.getElementById("cartDrawer");
const cartOverlay = document.getElementById("cartOverlay");
const cartItemsEl = document.getElementById("cartItems");
const cartTotalEl = document.getElementById("cartTotal");
const loaderEl = document.getElementById("loader");

// ================= HELPERS =================
const fmt = (n) => "LKR " + Number(n).toLocaleString("en-US");
const cartKeyOf = (id, variant) => id + "_" + variant;   // e.g. "1_8GB / 512GB"
const getSel = (p) => selectedOption[p.id] ?? 0;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isSingle = (p) => p.options.length === 1 && p.options[0].label === "Standard";
const variantName = (p, o) => (isSingle(p) ? "" : o.label);   // "" = item has no variants

// Price after discount (dprice only counts if it is lower than the normal price)
const salePrice = (o) => (o.dprice > 0 && o.dprice < o.price ? o.dprice : o.price);

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}

// Lowest / highest sale price + whether any variant is on sale
function priceInfo(p) {
  const sales = p.options.map(salePrice);
  return {
    min: Math.min(...sales),
    max: Math.max(...sales),
    hasDisc: p.options.some((o) => salePrice(o) < o.price)
  };
}

// Price HTML: red new price + struck-through old price (same look as Updated 5)
function priceHtml(o) {
  const sale = salePrice(o);
  return sale < o.price
    ? `<span class="price-now">${fmt(sale)}</span><s class="price-old">${fmt(o.price)}</s>`
    : fmt(o.price);
}

// ================= LOAD ITEMS =================
// Cart eka localStorage eken (checkout.js eka update karana cart eka ekka sync)
function loadCart() {
  try { const c = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}
function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

// Server item (Sheet row) -> our product shape. Only used when TIE_API_URL is set.
function fromServerItem(i) {
  let vars = [];
  try { vars = typeof i.SubVariants === "string" ? JSON.parse(i.SubVariants || "[]") : (i.SubVariants || []); } catch (e) { vars = []; }
  const options = vars.length
    ? vars.map((v) => ({ label: v.name, price: Number(v.price) || 0, dprice: Number(v.dprice) || 0,
        stock: Number(v.qty) || 0, weight: Number(v.weight || i.Weight_g) || 350, cost: Number(v.cost || i.Cost) || 0, image: v.image || "" }))
    : [{ label: "Standard", price: Number(i.Price) || 0, dprice: Number(i.DiscountPrice) || 0,
        stock: Number(i.Stock) || 0, weight: Number(i.Weight_g) || 350, cost: Number(i.Cost) || 0 }];
  const imgs = Array.isArray(i.Images) ? i.Images : (i.Images ? [i.Images] : []);
  return { id: i.ID, category: i.Category || "General", name: i.Name, options, imageUrl: imgs[0] || i.ImageURL || "" };
}

// Items load karanawa: loader pennala, server thiyenawanam eken, nattam local list eka
async function loadProducts() {
  loaderEl.classList.remove("hidden");
  try {
    if (window.TIE_API && TIE_API.url) {
      const data = await TIE_API.get("getAll");
      if (Array.isArray(data.items) && data.items.length) products = data.items.map(fromServerItem);
    }
  } catch (e) {
    console.error(e);
    showToast("Could not reach the server. Showing saved items.");   // local list eka thiyenawa
  }
  loaderEl.classList.add("hidden");
  renderProducts();
  updateCart();
}

// ================= RENDER PRODUCTS =================
function productCardHtml(p, prioritize) {
  const sel = getSel(p);
  const opt = p.options[sel];
  const inStock = opt.stock > 0;
  const inCart = cart.find((c) => c.cartKey === cartKeyOf(p.id, variantName(p, opt)));
  const hasChoices = p.options.length > 1;
  const pi = priceInfo(p);

  const chips = hasChoices
    ? `<div class="size-list">${p.options.map((o, i) => `
        <button type="button" class="size-chip ${i === sel ? "active" : ""} ${o.stock <= 0 ? "chip-out" : ""}" data-product="${p.id}" data-opt="${i}">
          <span class="size-name">${esc(o.label)}</span>
          <span class="size-price">${fmt(salePrice(o))}</span>
        </button>`).join("")}</div>`
    : `<div class="size-list-spacer"></div>`;

  return `
    <article class="product-card">
      <div class="card-media">
        <span class="stock-pill ${inStock ? "in-stock" : "out-stock"}">${inStock ? "IN STOCK" : "OUT OF STOCK"}</span>
        ${pi.hasDisc ? `<span class="sale-pill">SALE</span>` : ""}
        <img src="${esc(opt.image || p.imageUrl)}" alt="${esc(p.name)}" loading="${prioritize ? "eager" : "lazy"}" decoding="async"
             onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22400%22><rect width=%22100%25%22 height=%22100%25%22 fill=%22%23e5e7eb%22/></svg>'" />
      </div>
      <div class="card-body">
        <span class="card-category">${esc(p.category)}</span>
        <h2 class="card-title">${esc(p.name)}</h2>
        <p class="card-variants">${hasChoices ? p.options.length + " variants available" : ""}</p>
        ${chips}
        <div class="card-price-block">
          <span class="price-value">${priceHtml(opt)}</span>
        </div>
        <div class="card-actions">
          <button type="button" class="btn-add-cart" data-add="${p.id}" ${inStock ? "" : "disabled"}>
            <i class="fa-solid fa-cart-plus"></i> ${inStock ? "Add to Cart" : "Out of stock"}${inCart ? ` (${inCart.qty})` : ""}
          </button>
          ${inCart ? `<button type="button" class="btn-remove-cart" data-remove-card="${p.id}" aria-label="Remove from cart"><i class="fa-solid fa-trash"></i></button>` : ""}
        </div>
      </div>
    </article>`;
}

function renderProducts() {
  const query = searchQuery.toLowerCase().trim();

  let filtered = products.filter((item) => {
    const matchesCategory = activeCategory === "All" || item.category === activeCategory;
    const matchesSearch = !query || item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  // Sort by the lowest sale price (discount price included)
  if (sortBy === "price-asc") filtered.sort((a, b) => priceInfo(a).min - priceInfo(b).min);
  else if (sortBy === "price-desc") filtered.sort((a, b) => priceInfo(b).min - priceInfo(a).min);
  else if (sortBy === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));

  if (filtered.length === 0) {
    productGrid.innerHTML = `<p class="no-items">No products found matching your filter.</p>`;
    return;
  }
  productGrid.innerHTML = filtered.map((p, i) => productCardHtml(p, i < 4)).join("");
}

// ================= CART =================
// Live stock for one cart line (variant eka hari item eka hari)
function availableStock(productId, variant) {
  const p = products.find((x) => String(x.id) === String(productId));
  if (!p) return 0;
  const o = p.options.find((x) => variantName(p, x) === variant);
  return o ? o.stock : 0;
}

function addToCart(productId) {
  const p = products.find((x) => String(x.id) === String(productId));
  if (!p) return;
  const opt = p.options[getSel(p)];
  const variant = variantName(p, opt);
  const key = cartKeyOf(p.id, variant);

  // Stock check: out of stock / cart ekeda thiyena ganata wadi nam stop
  const existing = cart.find((c) => c.cartKey === key);
  const inCart = existing ? existing.qty : 0;
  if (opt.stock <= 0) return showToast(`${p.name} is out of stock`);
  if (inCart + 1 > opt.stock) return showToast(`Only ${opt.stock} item(s) available. You already have ${inCart} in your cart.`);

  if (existing) existing.qty += 1;
  else cart.push({
    cartKey: key, id: p.id, name: p.name, variant,
    price: salePrice(opt),            // sale price (server eka nawatha check karanawa)
    cost: opt.cost || 0, weight: opt.weight || 350,
    image: opt.image || p.imageUrl, stock: opt.stock, qty: 1
  });
  saveCart();
  showToast(`Added "${p.name}${variant ? " - " + variant : ""}" to cart`);
  updateCart();
}

function removeFromCart(key) {
  cart = cart.filter((c) => c.cartKey !== key);
  saveCart();
  showToast("Removed from cart");
  updateCart();
}

function changeQty(key, delta) {
  const item = cart.find((c) => c.cartKey === key);
  if (!item) return;
  const max = availableStock(item.id, item.variant);
  if (delta > 0 && item.qty + delta > max) return showToast(`Only ${max} item(s) available`);
  item.qty += delta;
  if (item.qty <= 0) return removeFromCart(key);
  saveCart();
  updateCart();
}

function updateCart() {
  cartCountEl.textContent = cart.reduce((s, c) => s + c.qty, 0);
  cartTotalEl.textContent = fmt(cart.reduce((s, c) => s + c.price * c.qty, 0));

  if (cart.length === 0) {
    cartItemsEl.innerHTML = `<p class="cart-empty">Your cart is empty.</p>`;
  } else {
    cartItemsEl.innerHTML = cart.map((c) => `
      <div class="cart-row">
        <div class="cart-row-info">
          <strong>${esc(c.name)}</strong>
          ${c.variant ? `<span class="cart-row-size">${esc(c.variant)}</span>` : ""}
          <span class="cart-row-price">${fmt(c.price)}</span>
        </div>
        <div class="cart-row-controls">
          <button type="button" data-qty="-1" data-key="${esc(c.cartKey)}" aria-label="Decrease">-</button>
          <span>${c.qty}</span>
          <button type="button" data-qty="1" data-key="${esc(c.cartKey)}" aria-label="Increase">+</button>
          <button type="button" class="cart-remove" data-remove="${esc(c.cartKey)}" aria-label="Remove"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>`).join("");
  }
  renderProducts();
}

function openCart() { cartDrawer.classList.add("open"); cartOverlay.classList.add("open"); }
function closeCart() { cartDrawer.classList.remove("open"); cartOverlay.classList.remove("open"); }

// checkout.js cart eka wenas karama (eke "tie-cart-changed" event eka) mekath sync wenawa
window.addEventListener("tie-cart-changed", () => { cart = loadCart(); updateCart(); });

// ================= EVENT LISTENERS =================
categoryPills.addEventListener("click", (e) => {
  const pill = e.target.closest(".pill");
  if (!pill) return;
  document.querySelectorAll(".pill").forEach((btn) => btn.classList.remove("active"));
  pill.classList.add("active");
  activeCategory = pill.dataset.category;
  renderProducts();
});

searchInput.addEventListener("input", (e) => { searchQuery = e.target.value; renderProducts(); });
sortSelect.addEventListener("change", (e) => { sortBy = e.target.value; renderProducts(); });

productGrid.addEventListener("click", (e) => {
  const chip = e.target.closest(".size-chip");
  if (chip) {
    selectedOption[chip.dataset.product] = Number(chip.dataset.opt);
    renderProducts();
    return;
  }
  const addBtn = e.target.closest("[data-add]");
  if (addBtn) return addToCart(addBtn.dataset.add);

  const rmBtn = e.target.closest("[data-remove-card]");
  if (rmBtn) {
    const p = products.find((x) => String(x.id) === rmBtn.dataset.removeCard);
    removeFromCart(cartKeyOf(p.id, variantName(p, p.options[getSel(p)])));
  }
});

cartItemsEl.addEventListener("click", (e) => {
  const q = e.target.closest("[data-qty]");
  if (q) return changeQty(q.dataset.key, Number(q.dataset.qty));
  const r = e.target.closest("[data-remove]");
  if (r) removeFromCart(r.dataset.remove);
});

document.getElementById("cartBtn").addEventListener("click", openCart);
document.getElementById("cartClose").addEventListener("click", closeCart);
cartOverlay.addEventListener("click", closeCart);

document.getElementById("checkoutBtn").addEventListener("click", () => {
  if (cart.length === 0) return showToast("Your cart is empty");
  // checkout.js thiyenawanam checkout drawer eka open karanawa
  if (typeof window.openCheckout === "function") { closeCart(); return window.openCheckout(); }
  // nattam parana WhatsApp order eka
  const lines = cart.map((c) => `${c.qty} x ${c.name}${c.variant ? " (" + c.variant + ")" : ""} - ${fmt(c.price * c.qty)}`);
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const msg = `Hi Take it Easy.lk! I'd like to order:\n${lines.join("\n")}\nTotal: ${fmt(total)}`;
  window.open("https://wa.me/94771037673?text=" + encodeURIComponent(msg), "_blank");
});

document.getElementById("trackOrderBtn").addEventListener("click", () => {
  const orderId = prompt("Enter your Take it Easy Order ID (e.g., TIE-1024):");
  if (orderId && orderId.trim()) showToast(`Order ${orderId.trim()}: Out for Islandwide Courier`);
});

document.getElementById("footerEmailForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("contactEmail").value.trim();
  if (email) { showToast(`Message sent! We'll reply to ${email} shortly.`); e.target.reset(); }
});

// ================= START =================
updateCart();
loadProducts();
