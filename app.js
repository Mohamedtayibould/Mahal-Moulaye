const DEFAULT_CONTACT_PHONE = "22200000";
const TOKEN_KEY = "mahal-moulaye-admin-token";

const elements = {
  productGrid: document.querySelector("#boutique"),
  adminProducts: document.querySelector("#adminProducts"),
  adminOrders: document.querySelector("#adminOrders"),
  categoryFilter: document.querySelector("#categoryFilter"),
  searchInput: document.querySelector("#searchInput"),
  promoOnly: document.querySelector("#promoOnly"),
  emptyTemplate: document.querySelector("#emptyTemplate"),
  lockPanel: document.querySelector("#lockPanel"),
  adminPanel: document.querySelector("#adminPanel"),
  passwordInput: document.querySelector("#passwordInput"),
  adminMessage: document.querySelector("#adminMessage"),
  unlockAdmin: document.querySelector("#unlockAdmin"),
  logoutAdmin: document.querySelector("#logoutAdmin"),
  productForm: document.querySelector("#productForm"),
  productId: document.querySelector("#productId"),
  productName: document.querySelector("#productName"),
  productCategory: document.querySelector("#productCategory"),
  productPrice: document.querySelector("#productPrice"),
  promoPrice: document.querySelector("#promoPrice"),
  productSizes: document.querySelector("#productSizes"),
  productImage: document.querySelector("#productImage"),
  isPromo: document.querySelector("#isPromo"),
  isAvailable: document.querySelector("#isAvailable"),
  cancelEdit: document.querySelector("#cancelEdit"),
  orderDialog: document.querySelector("#orderDialog"),
  orderForm: document.querySelector("#orderForm"),
  closeOrder: document.querySelector("#closeOrder"),
  orderTitle: document.querySelector("#orderTitle"),
  orderProductId: document.querySelector("#orderProductId"),
  customerName: document.querySelector("#customerName"),
  customerPhone: document.querySelector("#customerPhone"),
  customerSize: document.querySelector("#customerSize"),
  customerMessage: document.querySelector("#customerMessage"),
  whatsappLink: document.querySelector("#whatsappLink"),
  phoneLink: document.querySelector("#phoneLink"),
};

let products = [];
let adminProducts = [];
let adminOrders = [];
let contactPhone = DEFAULT_CONTACT_PHONE;
let adminToken = sessionStorage.getItem(TOKEN_KEY) || "";

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (options.admin) {
    headers.Authorization = `Bearer ${adminToken}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Erreur serveur.");
  }

  return data;
}

async function loadConfig() {
  const data = await api("/api/config");
  contactPhone = data.contactPhone || DEFAULT_CONTACT_PHONE;
  updateContactLinks();
}

async function loadProducts() {
  const data = await api("/api/products");
  products = data.products || [];
  renderCategories();
  renderProducts();
}

async function loadAdminData() {
  const [productsData, ordersData] = await Promise.all([
    api("/api/admin/products", { admin: true }),
    api("/api/admin/orders", { admin: true }),
  ]);

  adminProducts = productsData.products || [];
  adminOrders = ordersData.orders || [];
  renderAdminProducts();
  renderAdminOrders();
}

function money(value) {
  return `${Number(value || 0).toLocaleString("fr-FR")} MRU`;
}

function getCurrentPrice(product) {
  if (product.isPromo && product.promoPrice) {
    return Number(product.promoPrice);
  }
  return Number(product.price);
}

function renderCategories() {
  const current = elements.categoryFilter.value || "all";
  const categories = ["all", ...new Set(products.map((product) => product.category).filter(Boolean))];

  elements.categoryFilter.innerHTML = categories
    .map((category) => {
      const label = category === "all" ? "Toutes" : category;
      return `<option value="${escapeHtml(category)}">${escapeHtml(label)}</option>`;
    })
    .join("");

  elements.categoryFilter.value = categories.includes(current) ? current : "all";
}

function renderProducts() {
  const term = elements.searchInput.value.trim().toLowerCase();
  const category = elements.categoryFilter.value;
  const promoOnly = elements.promoOnly.checked;

  const visibleProducts = products.filter((product) => {
    const matchesSearch = `${product.name} ${product.category} ${product.sizes}`
      .toLowerCase()
      .includes(term);
    const matchesCategory = category === "all" || product.category === category;
    const matchesPromo = !promoOnly || product.isPromo;
    return matchesSearch && matchesCategory && matchesPromo;
  });

  elements.productGrid.innerHTML = "";

  if (!visibleProducts.length) {
    elements.productGrid.append(elements.emptyTemplate.content.cloneNode(true));
    return;
  }

  visibleProducts.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-media">
        <img src="${escapeAttribute(product.image)}" alt="${escapeAttribute(product.name)}" loading="lazy" />
        ${product.isPromo ? '<span class="badge">Promo</span>' : ""}
      </div>
      <div class="product-body">
        <div class="product-meta">
          <span>${escapeHtml(product.category)}</span>
          <span>${escapeHtml(product.sizes || "Tailles a confirmer")}</span>
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="price-row">
          <span class="price">${money(getCurrentPrice(product))}</span>
          ${product.isPromo && product.promoPrice ? `<span class="old-price">${money(product.price)}</span>` : ""}
        </p>
        <div class="card-actions">
          <button class="button primary" type="button" data-order="${product.id}">Commander</button>
          <a class="button secondary" href="${buildWhatsAppLink(product)}" target="_blank" rel="noreferrer">Message</a>
        </div>
      </div>
    `;
    elements.productGrid.append(card);
  });
}

function renderAdminProducts() {
  elements.adminProducts.innerHTML = "";

  if (!adminProducts.length) {
    elements.adminProducts.innerHTML =
      '<div class="empty-state"><h3>Aucun article</h3><p>Ajoute le premier article avec le formulaire.</p></div>';
    return;
  }

  adminProducts.forEach((product) => {
    const item = document.createElement("article");
    item.className = "admin-item";
    item.innerHTML = `
      <img src="${escapeAttribute(product.image)}" alt="${escapeAttribute(product.name)}" />
      <div>
        <strong>${escapeHtml(product.name)}</strong>
        <span>${escapeHtml(product.category)} - ${money(getCurrentPrice(product))}</span>
        <span>${product.isAvailable ? "Disponible" : "Vendu / cache"}${product.isPromo ? " - Promo" : ""}</span>
      </div>
      <div class="admin-actions">
        <button class="small-button" type="button" data-edit="${product.id}">Modifier</button>
        <button class="small-button" type="button" data-toggle="${product.id}">
          ${product.isAvailable ? "Marquer vendu" : "Remettre"}
        </button>
        <button class="small-button danger" type="button" data-delete="${product.id}">Supprimer</button>
      </div>
    `;
    elements.adminProducts.append(item);
  });
}

function renderAdminOrders() {
  elements.adminOrders.innerHTML = "";

  if (!adminOrders.length) {
    elements.adminOrders.innerHTML =
      '<div class="empty-state compact"><h3>Aucune commande</h3><p>Les nouvelles commandes apparaitront ici.</p></div>';
    return;
  }

  adminOrders.forEach((order) => {
    const item = document.createElement("article");
    item.className = "order-item";
    item.innerHTML = `
      <div>
        <strong>${escapeHtml(order.productName)}</strong>
        <span>${escapeHtml(order.customerName)} - ${escapeHtml(order.customerPhone)}</span>
        <span>Taille: ${escapeHtml(order.customerSize || "A confirmer")} - ${money(order.price)}</span>
        <p>${escapeHtml(order.customerMessage || "Aucun message")}</p>
      </div>
      <time datetime="${escapeAttribute(order.createdAt)}">${formatDate(order.createdAt)}</time>
    `;
    elements.adminOrders.append(item);
  });
}

function showAdmin(visible) {
  elements.lockPanel.hidden = visible;
  elements.adminPanel.hidden = !visible;
  elements.logoutAdmin.hidden = !visible;
}

function setAdminMessage(message, isError = true) {
  elements.adminMessage.textContent = message;
  elements.adminMessage.classList.toggle("success", !isError);
}

function updateContactLinks() {
  const text = encodeURIComponent("Bonjour Moulaye, je veux des informations sur les articles disponibles.");
  elements.whatsappLink.href = `https://wa.me/${contactPhone}?text=${text}`;
  elements.phoneLink.href = `tel:+${contactPhone}`;
}

function buildWhatsAppLink(product) {
  const message = `Bonjour Moulaye, je suis interesse par ${product.name} a ${money(getCurrentPrice(product))}.`;
  return `https://wa.me/${contactPhone}?text=${encodeURIComponent(message)}`;
}

async function unlockAdmin() {
  try {
    const data = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ password: elements.passwordInput.value }),
    });
    adminToken = data.token;
    sessionStorage.setItem(TOKEN_KEY, adminToken);
    elements.passwordInput.value = "";
    showAdmin(true);
    setAdminMessage("");
    await loadAdminData();
  } catch (error) {
    setAdminMessage(error.message || "Connexion impossible.");
  }
}

function logoutAdmin() {
  adminToken = "";
  sessionStorage.removeItem(TOKEN_KEY);
  adminProducts = [];
  adminOrders = [];
  clearForm();
  showAdmin(false);
  setAdminMessage("Deconnecte.", false);
}

async function handleProductSubmit(event) {
  event.preventDefault();

  const data = {
    name: elements.productName.value.trim(),
    category: elements.productCategory.value.trim(),
    price: Number(elements.productPrice.value),
    promoPrice: elements.promoPrice.value ? Number(elements.promoPrice.value) : "",
    sizes: elements.productSizes.value.trim(),
    image: elements.productImage.value.trim(),
    isPromo: elements.isPromo.checked,
    isAvailable: elements.isAvailable.checked,
  };

  const id = elements.productId.value;
  const path = id ? `/api/admin/products/${encodeURIComponent(id)}` : "/api/admin/products";
  const method = id ? "PUT" : "POST";

  try {
    await api(path, {
      method,
      admin: true,
      body: JSON.stringify(data),
    });
    clearForm();
    await Promise.all([loadProducts(), loadAdminData()]);
  } catch (error) {
    setAdminMessage(error.message || "Enregistrement impossible.");
  }
}

function clearForm() {
  elements.productForm.reset();
  elements.productId.value = "";
  elements.isAvailable.checked = true;
}

function editProduct(id) {
  const product = adminProducts.find((item) => item.id === id);
  if (!product) return;

  elements.productId.value = product.id;
  elements.productName.value = product.name;
  elements.productCategory.value = product.category;
  elements.productPrice.value = product.price;
  elements.promoPrice.value = product.promoPrice;
  elements.productSizes.value = product.sizes;
  elements.productImage.value = product.image;
  elements.isPromo.checked = product.isPromo;
  elements.isAvailable.checked = product.isAvailable;
  elements.productName.focus();
}

async function toggleAvailability(id) {
  const product = adminProducts.find((item) => item.id === id);
  if (!product) return;

  try {
    await api(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      admin: true,
      body: JSON.stringify({ isAvailable: !product.isAvailable }),
    });
    await Promise.all([loadProducts(), loadAdminData()]);
  } catch (error) {
    setAdminMessage(error.message || "Modification impossible.");
  }
}

async function deleteProduct(id) {
  const product = adminProducts.find((item) => item.id === id);
  const confirmed = confirm(`Supprimer "${product?.name || "cet article"}" ?`);
  if (!confirmed) return;

  try {
    await api(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: "DELETE",
      admin: true,
    });
    await Promise.all([loadProducts(), loadAdminData()]);
  } catch (error) {
    setAdminMessage(error.message || "Suppression impossible.");
  }
}

function openOrder(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;

  elements.orderProductId.value = product.id;
  elements.orderTitle.textContent = `Commander ${product.name}`;
  elements.customerSize.value = "";
  elements.customerMessage.value = `Je veux commander ${product.name} a ${money(getCurrentPrice(product))}.`;
  elements.orderDialog.showModal();
}

async function submitOrder(event) {
  event.preventDefault();

  try {
    const data = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        productId: elements.orderProductId.value,
        customerName: elements.customerName.value.trim(),
        customerPhone: elements.customerPhone.value.trim(),
        customerSize: elements.customerSize.value.trim(),
        customerMessage: elements.customerMessage.value.trim(),
      }),
    });

    elements.orderDialog.close();
    elements.orderForm.reset();
    window.open(data.whatsappUrl, "_blank");

    if (adminToken) {
      await loadAdminData();
    }
  } catch (error) {
    alert(error.message || "Commande impossible.");
  }
}

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

elements.searchInput.addEventListener("input", renderProducts);
elements.categoryFilter.addEventListener("change", renderProducts);
elements.promoOnly.addEventListener("change", renderProducts);
elements.unlockAdmin.addEventListener("click", unlockAdmin);
elements.logoutAdmin.addEventListener("click", logoutAdmin);
elements.passwordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") unlockAdmin();
});
elements.productForm.addEventListener("submit", handleProductSubmit);
elements.cancelEdit.addEventListener("click", clearForm);
elements.orderForm.addEventListener("submit", submitOrder);
elements.closeOrder.addEventListener("click", () => elements.orderDialog.close());

elements.productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-order]");
  if (!button) return;
  openOrder(button.dataset.order);
});

elements.adminProducts.addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit]");
  const toggleButton = event.target.closest("[data-toggle]");
  const deleteButton = event.target.closest("[data-delete]");

  if (editButton) editProduct(editButton.dataset.edit);
  if (toggleButton) toggleAvailability(toggleButton.dataset.toggle);
  if (deleteButton) deleteProduct(deleteButton.dataset.delete);
});

async function init() {
  try {
    await Promise.all([loadConfig(), loadProducts()]);

    if (adminToken) {
      showAdmin(true);
      await loadAdminData();
    }
  } catch (error) {
    elements.productGrid.innerHTML = `<div class="empty-state"><h3>Erreur</h3><p>${escapeHtml(
      error.message || "Impossible de charger la boutique.",
    )}</p></div>`;
    if (adminToken) logoutAdmin();
  }
}

init();
