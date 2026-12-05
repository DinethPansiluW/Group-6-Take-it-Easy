// ================= PRODUCT CATALOG DATA =================
// Each product has "options" (sizes/variants), each with its own price.
// Edit the labels and prices below to match your real stock.
const products = [
  {
    id: 1,
    category: "Laptops",
    name: "Lenovo LOQ 15 Gaming Laptop",
    options: [
      { label: "8GB / 512GB", price: 325000 },
      { label: "16GB / 512GB", price: 415000 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 2,
    category: "Electronics",
    name: "Wireless Earbuds Pro",
    options: [{ label: "Standard", price: 8500 }],
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 3,
    category: "Clothing",
    name: "Men's Cotton T-Shirt",
    options: [
      { label: "S", price: 2500 },
      { label: "M", price: 2600 },
      { label: "L", price: 2700 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 4,
    category: "Accessories",
    name: "Smart Watch Series X",
    options: [
      { label: "40mm", price: 18500 },
      { label: "44mm", price: 19000 },
      { label: "46mm", price: 19500 }
    ],
    imageUrl: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 5,
    category: "Accessories",
    name: "Portable Power Bank 20000mAh",
    options: [{ label: "Standard", price: 7900 }],
    imageUrl: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=700&q=80"
  }
];

// ================= STATE =================
let activeCategory = "All";
let searchQuery = "";
let sortBy = "featured";
const selectedOption = {};   // productId -> index of chosen option
let cart = [];               // { key, productId, name, label, price, qty }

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

// ================= HELPERS =================
const fmt = (n) => "LKR " + n.toLocaleString("en-US");
const cartKey = (id, label) => id + "|" + label;
const getSel = (p) => selectedOption[p.id] ?? 0;

function priceRange(p) {
  const prices = p.options.map((o) => o.price);
  const min = Math.min(...prices), max = Math.max(...prices);
  return min === max ? fmt(min) : `${fmt(min)} - ${max.toLocaleString("en-US")}`;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}

// ================= RENDER PRODUCTS =================
function renderProducts() {
  const query = searchQuery.toLowerCase().trim();
  const minPrice = (p) => Math.min(...p.options.map((o) => o.price));

  let filtered = products.filter((item) => {
    const matchesCategory = activeCategory === "All" || item.category === activeCategory;
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  if (sortBy === "price-asc") filtered.sort((a, b) => minPrice(a) - minPrice(b));
  else if (sortBy === "price-desc") filtered.sort((a, b) => minPrice(b) - minPrice(a));
  else if (sortBy === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));

  if (filtered.length === 0) {
    productGrid.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; color: #64748b; padding: 40px 0;">No products found matching your filter.</p>`;
    return;
  }

  productGrid.innerHTML = filtered
    .map((p) => {
      const sel = getSel(p);
      const opt = p.options[sel];
      const inCart = cart.find((c) => c.key === cartKey(p.id, opt.label));
      const hasChoices = p.options.length > 1;

      const optionChips = hasChoices
        ? `<div class="size-list">
            ${p.options
              .map(
                (o, i) => `
              <button type="button" class="size-chip ${i === sel ? "active" : ""}" data-product="${p.id}" data-opt="${i}">
                <span class="size-name">${o.label}</span>
                <span class="size-price">${fmt(o.price)}</span>
              </button>`
              )
              .join("")}
          </div>`
        : `<div class="size-list-spacer"></div>`;

      return `
        <article class="product-card">
          <div class="card-media">
            <span class="stock-badge">IN STOCK</span>
            <img src="${p.imageUrl}" alt="${p.name}" loading="lazy" />
          </div>

          <div class="card-body">
            <span class="card-category">${p.category}</span>
            <h2 class="card-title">${p.name}</h2>
            <p class="card-variants">${hasChoices ? "Select size / variant" : ""}</p>
            ${optionChips}

            <div class="card-price-block">
              <span class="price-label">${hasChoices ? "Selected price" : "Price"}</span>
              <span class="price-value">${fmt(opt.price)}</span>
            </div>

            <div class="card-actions">
              <button type="button" class="btn-add-cart" data-add="${p.id}">
                <i class="fa-solid fa-cart-plus"></i> Add to Cart${inCart ? ` (${inCart.qty})` : ""}
              </button>
              ${
                inCart
                  ? `<button type="button" class="btn-remove-cart" data-remove-card="${p.id}" aria-label="Remove from cart">
                      <i class="fa-solid fa-trash"></i>
                    </button>`
                  : ""
              }
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

// ================= CART =================
function addToCart(productId) {
  const p = products.find((x) => x.id === productId);
  if (!p) return;
  const opt = p.options[getSel(p)];
  const key = cartKey(p.id, opt.label);
  const existing = cart.find((c) => c.key === key);
  if (existing) existing.qty += 1;
  else cart.push({ key, productId: p.id, name: p.name, label: opt.label, price: opt.price, qty: 1 });
  showToast(`Added "${p.name}${p.options.length > 1 ? " - " + opt.label : ""}" to cart`);
  updateCart();
}

function removeFromCart(key) {
  cart = cart.filter((c) => c.key !== key);
  showToast("Removed from cart");
  updateCart();
}

function changeQty(key, delta) {
  const item = cart.find((c) => c.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) return removeFromCart(key);
  updateCart();
}

function updateCart() {
  cartCountEl.textContent = cart.reduce((s, c) => s + c.qty, 0);
  cartTotalEl.textContent = fmt(cart.reduce((s, c) => s + c.price * c.qty, 0));

  if (cart.length === 0) {
    cartItemsEl.innerHTML = `<p class="cart-empty">Your cart is empty.</p>`;
  } else {
    cartItemsEl.innerHTML = cart
      .map(
        (c) => `
      <div class="cart-row">
        <div class="cart-row-info">
          <strong>${c.name}</strong>
          ${c.label !== "Standard" ? `<span class="cart-row-size">${c.label}</span>` : ""}
          <span class="cart-row-price">${fmt(c.price)}</span>
        </div>
        <div class="cart-row-controls">
          <button type="button" data-qty="-1" data-key="${c.key}" aria-label="Decrease">-</button>
          <span>${c.qty}</span>
          <button type="button" data-qty="1" data-key="${c.key}" aria-label="Increase">+</button>
          <button type="button" class="cart-remove" data-remove="${c.key}" aria-label="Remove">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>`
      )
      .join("");
  }
  renderProducts();
}

function openCart() {
  cartDrawer.classList.add("open");
  cartOverlay.classList.add("open");
}
function closeCart() {
  cartDrawer.classList.remove("open");
  cartOverlay.classList.remove("open");
}

// ================= EVENT LISTENERS =================
categoryPills.addEventListener("click", (e) => {
  const pill = e.target.closest(".pill");
  if (!pill) return;
  document.querySelectorAll(".pill").forEach((btn) => btn.classList.remove("active"));
  pill.classList.add("active");
  activeCategory = pill.dataset.category;
  renderProducts();
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  renderProducts();
});

sortSelect.addEventListener("change", (e) => {
  sortBy = e.target.value;
  renderProducts();
});

productGrid.addEventListener("click", (e) => {
  const chip = e.target.closest(".size-chip");
  if (chip) {
    selectedOption[Number(chip.dataset.product)] = Number(chip.dataset.opt);
    renderProducts();
    return;
  }

  const addBtn = e.target.closest("[data-add]");
  if (addBtn) return addToCart(Number(addBtn.dataset.add));

  const rmBtn = e.target.closest("[data-remove-card]");
  if (rmBtn) {
    const p = products.find((x) => x.id === Number(rmBtn.dataset.removeCard));
    removeFromCart(cartKey(p.id, p.options[getSel(p)].label));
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
  const lines = cart.map((c) => `${c.qty} x ${c.name}${c.label !== "Standard" ? " (" + c.label + ")" : ""} - ${fmt(c.price * c.qty)}`);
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
  if (email) {
    showToast(`Message sent! We'll reply to ${email} shortly.`);
    e.target.reset();
  }
});

updateCart();