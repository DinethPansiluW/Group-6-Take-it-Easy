// ================= PRODUCT CATALOG DATA =================
const products = [
  {
    id: 1,
    category: "Laptops",
    name: "Lenovo LOQ 15 Gaming Laptop",
    variants: "2 variants available",
    priceDisplay: "LKR 325,000 - 415,000",
    minPrice: 325000,
    imageUrl: "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 2,
    category: "Electronics",
    name: "Wireless Earbuds Pro",
    variants: "",
    priceDisplay: "LKR 8,500",
    minPrice: 8500,
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 3,
    category: "Clothing",
    name: "Men's Cotton T-Shirt",
    variants: "3 variants available",
    priceDisplay: "LKR 2,500 - 2,700",
    minPrice: 2500,
    imageUrl: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 4,
    category: "Accessories",
    name: "Smart Watch Series X",
    variants: "3 variants available",
    priceDisplay: "LKR 18,500 - 19,500",
    minPrice: 18500,
    imageUrl: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=700&q=80"
  },
  {
    id: 5,
    category: "Accessories",
    name: "Portable Power Bank 20000mAh",
    variants: "",
    priceDisplay: "LKR 7,900",
    minPrice: 7900,
    imageUrl: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=700&q=80"
  }
];

// ================= STATE =================
let activeCategory = "All";
let searchQuery = "";
let sortBy = "featured";
const wishlistIds = new Set();
let cartTotalItems = 0;

// ================= DOM ELEMENTS =================
const productGrid = document.getElementById("productGrid");
const categoryPills = document.getElementById("categoryPills");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const wishlistCountEl = document.getElementById("wishlistCount");
const cartCountEl = document.getElementById("cartCount");
const toastEl = document.getElementById("toast");

// ================= HELPERS =================
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2400);
}

// ================= RENDER PRODUCTS =================
function renderProducts() {
  let filtered = products.filter((item) => {
    const matchesCategory = activeCategory === "All" || item.category === activeCategory;
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  if (sortBy === "price-asc") {
    filtered.sort((a, b) => a.minPrice - b.minPrice);
  } else if (sortBy === "price-desc") {
    filtered.sort((a, b) => b.minPrice - a.minPrice);
  } else if (sortBy === "name-asc") {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  }

  if (filtered.length === 0) {
    productGrid.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; color: #64748b; padding: 40px 0;">No products found matching your filter.</p>`;
    return;
  }

  productGrid.innerHTML = filtered
    .map((product) => {
      const isWished = wishlistIds.has(product.id);
      const heartClass = isWished ? "fa-solid fa-heart" : "fa-regular fa-heart";

      return `
        <article class="product-card" data-id="${product.id}">
          <div class="card-media">
            <span class="stock-badge">IN STOCK</span>
            <button
              type="button"
              class="wish-circle"
              data-wish-id="${product.id}"
              aria-label="Toggle wishlist"
            >
              <i class="${heartClass}"></i>
            </button>
            <img src="${product.imageUrl}" alt="${product.name}" loading="lazy" />
          </div>

          <div class="card-body">
            <span class="card-category">${product.category}</span>
            <h2 class="card-title">${product.name}</h2>
            <p class="card-variants">${product.variants}</p>

            <div class="card-price-block">
              <span class="price-label">Price</span>
              <span class="price-value">${product.priceDisplay}</span>
            </div>
          </div>

            <button type="button" class="btn-add-cart" data-cart-id="${product.id}">
              <i class="fa-solid fa-cart-plus"></i> Add to Cart
            </button>
        </article>
      `;
    })
    .join("");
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
  const wishBtn = e.target.closest("[data-wish-id]");
  if (wishBtn) {
    e.stopPropagation();
    const id = Number(wishBtn.dataset.wishId);
    if (wishlistIds.has(id)) {
      wishlistIds.delete(id);
      showToast("Removed from wishlist");
    } else {
      wishlistIds.add(id);
      showToast("Added to wishlist");
    }
    wishlistCountEl.textContent = wishlistIds.size;
    renderProducts();
    return;
  }

  const cartBtn = e.target.closest("[data-cart-id]");   // Add to Cart button
  if (cartBtn) {
    const id = Number(cartBtn.dataset.cartId);
    const product = products.find((p) => p.id === id);
    if (product) {
      cartTotalItems += 1;
      cartCountEl.textContent = cartTotalItems;
      showToast(`Added "${product.name}" to cart`);
    }
  }
});

document.getElementById("trackOrderBtn").addEventListener("click", () => {
  const orderId = prompt("Enter your Take it Easy Order ID (e.g., TIE-1024):");
  if (orderId && orderId.trim()) {
    showToast(`Order ${orderId.trim()}: Out for Islandwide Courier`);
  }
});

document.getElementById("wishlistBtn").addEventListener("click", () => {
  showToast(`You have ${wishlistIds.size} item(s) in your wishlist`);
});

document.getElementById("cartBtn").addEventListener("click", () => {
  showToast(`Cart has ${cartTotalItems} item(s)`);
});

document.getElementById("footerEmailForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("contactEmail").value.trim();
  if (email) {
    showToast(`Message sent! We'll reply to ${email} shortly.`);
    e.target.reset();
  }
});

document.getElementById("chatFloatBtn").addEventListener("click", () => {
  window.open("https://wa.me/94771037673?text=Hi%20Take%20it%20Easy.lk!%20I%20need%20help%20with%20an%20order.", "_blank");
});

renderProducts();