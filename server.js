const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "moulaye123";
const CONTACT_PHONE = process.env.CONTACT_PHONE || "22200000";
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const PRODUCTS_FILE = path.join(DATA_DIR, "products.json");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

const sessions = new Map();

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

async function ensureDataFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await ensureFile(PRODUCTS_FILE, "[]");
  await ensureFile(ORDERS_FILE, "[]");
}

async function ensureFile(file, fallback) {
  try {
    await fs.access(file);
  } catch {
    await fs.writeFile(file, fallback, "utf8");
  }
}

async function readJson(file) {
  await ensureDataFiles();
  const raw = await fs.readFile(file, "utf8");
  return JSON.parse(raw || "[]");
}

async function writeJson(file, value) {
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Payload trop grand"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("JSON invalide"));
      }
    });
  });
}

function createToken() {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 1000 * 60 * 60 * 8;
  sessions.set(token, expiresAt);
  return { token, expiresAt };
}

function isAdmin(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expiresAt = sessions.get(token);

  if (!expiresAt || expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }

  return true;
}

function requireAdmin(req, res) {
  if (isAdmin(req)) return true;
  sendJson(res, 401, { error: "Connexion admin obligatoire." });
  return false;
}

function sanitizeProduct(input, existing = {}) {
  const name = String(input.name || "").trim();
  const category = String(input.category || "").trim();
  const price = Number(input.price);
  const promoPrice = input.promoPrice === "" || input.promoPrice == null ? "" : Number(input.promoPrice);

  if (!name) throw new Error("Le nom de l'article est obligatoire.");
  if (!category) throw new Error("La categorie est obligatoire.");
  if (!Number.isFinite(price) || price < 0) throw new Error("Le prix normal est invalide.");
  if (promoPrice !== "" && (!Number.isFinite(promoPrice) || promoPrice < 0)) {
    throw new Error("Le prix promo est invalide.");
  }

  return {
    id: existing.id || crypto.randomUUID(),
    name,
    category,
    price,
    promoPrice,
    sizes: String(input.sizes || "").trim(),
    image:
      String(input.image || "").trim() ||
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80",
    isPromo: Boolean(input.isPromo),
    isAvailable: Boolean(input.isAvailable),
    createdAt: existing.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function productForClient(product) {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    promoPrice: product.promoPrice,
    sizes: product.sizes,
    image: product.image,
    isPromo: product.isPromo,
    isAvailable: product.isAvailable,
  };
}

function buildWhatsAppLink(product, order) {
  const price = product.isPromo && product.promoPrice ? product.promoPrice : product.price;
  const lines = [
    `Bonjour Moulaye, je veux commander: ${product.name}`,
    `Prix: ${price} MRU`,
    `Nom: ${order.customerName}`,
    `Telephone: ${order.customerPhone}`,
    `Taille: ${order.customerSize || "A confirmer"}`,
    `Message: ${order.customerMessage || "Aucun message"}`,
  ];

  return `https://wa.me/${CONTACT_PHONE}?text=${encodeURIComponent(lines.join("\n"))}`;
}

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/config") {
    sendJson(res, 200, { contactPhone: CONTACT_PHONE });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/login") {
    const body = await readBody(req);
    if (body.password !== ADMIN_PASSWORD) {
      sendJson(res, 401, { error: "Mot de passe admin incorrect." });
      return;
    }

    sendJson(res, 200, createToken());
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/products") {
    const products = await readJson(PRODUCTS_FILE);
    sendJson(res, 200, {
      products: products.filter((product) => product.isAvailable).map(productForClient),
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/admin/products") {
    if (!requireAdmin(req, res)) return;
    const products = await readJson(PRODUCTS_FILE);
    sendJson(res, 200, { products: products.map(productForClient) });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/admin/products") {
    if (!requireAdmin(req, res)) return;
    const body = await readBody(req);
    const products = await readJson(PRODUCTS_FILE);
    const product = sanitizeProduct(body);
    products.unshift(product);
    await writeJson(PRODUCTS_FILE, products);
    sendJson(res, 201, { product: productForClient(product) });
    return;
  }

  const productMatch = url.pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (productMatch && req.method === "PUT") {
    if (!requireAdmin(req, res)) return;
    const id = decodeURIComponent(productMatch[1]);
    const body = await readBody(req);
    const products = await readJson(PRODUCTS_FILE);
    const index = products.findIndex((product) => product.id === id);

    if (index === -1) {
      sendJson(res, 404, { error: "Article introuvable." });
      return;
    }

    products[index] = sanitizeProduct(body, products[index]);
    await writeJson(PRODUCTS_FILE, products);
    sendJson(res, 200, { product: productForClient(products[index]) });
    return;
  }

  if (productMatch && req.method === "PATCH") {
    if (!requireAdmin(req, res)) return;
    const id = decodeURIComponent(productMatch[1]);
    const body = await readBody(req);
    const products = await readJson(PRODUCTS_FILE);
    const index = products.findIndex((product) => product.id === id);

    if (index === -1) {
      sendJson(res, 404, { error: "Article introuvable." });
      return;
    }

    products[index] = {
      ...products[index],
      isAvailable: Boolean(body.isAvailable),
      updatedAt: new Date().toISOString(),
    };
    await writeJson(PRODUCTS_FILE, products);
    sendJson(res, 200, { product: productForClient(products[index]) });
    return;
  }

  if (productMatch && req.method === "DELETE") {
    if (!requireAdmin(req, res)) return;
    const id = decodeURIComponent(productMatch[1]);
    const products = await readJson(PRODUCTS_FILE);
    const nextProducts = products.filter((product) => product.id !== id);

    if (nextProducts.length === products.length) {
      sendJson(res, 404, { error: "Article introuvable." });
      return;
    }

    await writeJson(PRODUCTS_FILE, nextProducts);
    sendJson(res, 200, { success: true });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/orders") {
    const body = await readBody(req);
    const products = await readJson(PRODUCTS_FILE);
    const product = products.find((item) => item.id === body.productId && item.isAvailable);

    if (!product) {
      sendJson(res, 404, { error: "Cet article n'est plus disponible." });
      return;
    }

    const order = {
      id: crypto.randomUUID(),
      productId: product.id,
      productName: product.name,
      price: product.isPromo && product.promoPrice ? product.promoPrice : product.price,
      customerName: String(body.customerName || "").trim(),
      customerPhone: String(body.customerPhone || "").trim(),
      customerSize: String(body.customerSize || "").trim(),
      customerMessage: String(body.customerMessage || "").trim(),
      status: "nouvelle",
      createdAt: new Date().toISOString(),
    };

    if (!order.customerName || !order.customerPhone) {
      sendJson(res, 400, { error: "Le nom et le telephone sont obligatoires." });
      return;
    }

    const orders = await readJson(ORDERS_FILE);
    orders.unshift(order);
    await writeJson(ORDERS_FILE, orders);
    sendJson(res, 201, { order, whatsappUrl: buildWhatsAppLink(product, order) });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/admin/orders") {
    if (!requireAdmin(req, res)) return;
    const orders = await readJson(ORDERS_FILE);
    sendJson(res, 200, { orders });
    return;
  }

  sendJson(res, 404, { error: "Route API introuvable." });
}

async function serveStatic(req, res, url) {
  const requestPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(ROOT, requestPath));

  if (!filePath.startsWith(ROOT) || filePath.includes(`${path.sep}data${path.sep}`)) {
    res.writeHead(403);
    res.end("Interdit");
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": contentTypes[ext] || "application/octet-stream",
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Page introuvable");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    await serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Erreur serveur." });
  }
});

ensureDataFiles().then(() => {
  server.listen(PORT, () => {
    console.log(`Mahal Moulaye demarre sur http://127.0.0.1:${PORT}`);
    console.log(`Mot de passe admin: ${ADMIN_PASSWORD}`);
  });
});
