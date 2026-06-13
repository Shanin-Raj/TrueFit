const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Database Path
const DB_PATH = path.join(__dirname, "data", "products.json");

// Helper to read database
function getProductsFromDb() {
  try {
    const data = fs.readFileSync(DB_PATH, "utf8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading database:", error);
    return [];
  }
}

// REST API Endpoints

// 1. Get products list (supports category and search query filters)
app.get("/api/products", (req, finalRes) => {
  const products = getProductsFromDb();
  let filtered = [...products];

  // Category filter (e.g. ?category=Footwear)
  const category = req.query.category;
  if (category) {
    filtered = filtered.filter(p => p.category.toLowerCase() === category.toLowerCase());
  }

  // Text search filter (e.g. ?search=runner)
  const search = req.query.search;
  if (search) {
    const query = search.trim().toLowerCase();
    filtered = filtered.filter(p => {
      const matchTitle = p.title.toLowerCase().includes(query);
      const matchTagLine = p.tagLine ? p.tagLine.toLowerCase().includes(query) : false;
      const matchDesc = p.description ? p.description.toLowerCase().includes(query) : false;
      return matchTitle || matchTagLine || matchDesc;
    });
  }

  return finalRes.json(filtered);
});

// 2. Get single product detail by ID
app.get("/api/products/:id", (req, finalRes) => {
  const products = getProductsFromDb();
  const productId = req.params.id;
  
  const product = products.find(p => p.id === productId);
  if (!product) {
    return finalRes.status(404).json({ error: "Product not found" });
  }

  return finalRes.json(product);
});

// Authentication middleware check for mutations
const ADMIN_PASSCODE = "admin123";
function requireAdmin(req, res, next) {
  const passcode = req.headers["x-admin-passcode"];
  if (passcode !== ADMIN_PASSCODE) {
    return res.status(401).json({ error: "Unauthorized. Invalid admin passcode." });
  }
  next();
}

// 3. Save (Create or Update) product
app.post("/api/products", requireAdmin, (req, res) => {
  const products = getProductsFromDb();
  const prod = req.body;

  if (!prod.id || !prod.title || !prod.category) {
    return res.status(400).json({ error: "Missing required fields: id, title, category" });
  }

  // Ensure ID is lowercase and url-friendly
  prod.id = prod.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "-");

  // Ensure price is a number
  prod.price = Number(prod.price) || 0;
  // Automatically format priceStr
  prod.priceStr = "$" + prod.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const existingIdx = products.findIndex(p => p.id === prod.id);
  if (existingIdx > -1) {
    // Update existing product
    products[existingIdx] = prod;
  } else {
    // Append new product
    products.push(prod);
  }

  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(products, null, 2), "utf8");
    // Also sync fallback JS file
    const fallbackPath = path.join(__dirname, "data", "products-fallback.js");
    fs.writeFileSync(fallbackPath, `window.PRODUCTS_DB = ${JSON.stringify(products, null, 2)};`, "utf8");
    return res.json({ success: true, product: prod });
  } catch (error) {
    console.error("Error writing database:", error);
    return res.status(500).json({ error: "Failed to write database" });
  }
});

// 4. Delete product
app.delete("/api/products/:id", requireAdmin, (req, res) => {
  const products = getProductsFromDb();
  const productId = req.params.id;

  const filtered = products.filter(p => p.id !== productId);
  if (filtered.length === products.length) {
    return res.status(404).json({ error: "Product not found" });
  }

  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(filtered, null, 2), "utf8");
    // Also sync fallback JS file
    const fallbackPath = path.join(__dirname, "data", "products-fallback.js");
    fs.writeFileSync(fallbackPath, `window.PRODUCTS_DB = ${JSON.stringify(filtered, null, 2)};`, "utf8");
    return res.json({ success: true });
  } catch (error) {
    console.error("Error writing database:", error);
    return res.status(500).json({ error: "Failed to write database" });
  }
});

// Database paths for admins and orders
const ADMINS_PATH = path.join(__dirname, "data", "admins.json");
const ORDERS_PATH = path.join(__dirname, "data", "orders.json");

function getAdminsFromDb() {
  try {
    const data = fs.readFileSync(ADMINS_PATH, "utf8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading admins database:", error);
    return { currentIndex: 0, admins: [{ number: "919048424214", active: true }] };
  }
}

function getOrdersFromDb() {
  try {
    const data = fs.readFileSync(ORDERS_PATH, "utf8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading orders database:", error);
    return [];
  }
}

// 5. Get next admin & create order
app.get("/api/order/next-admin", (req, res) => {
  const { productId, size, color, note, code, isCart, cartItems, totalPrice } = req.query;

  const adminsData = getAdminsFromDb();
  const { admins } = adminsData;
  let { currentIndex } = adminsData;

  // Find next active admin
  let selectedAdmin = null;
  let selectedIndex = -1;

  for (let i = 0; i < admins.length; i++) {
    const idx = (currentIndex + i) % admins.length;
    if (admins[idx].active) {
      selectedAdmin = admins[idx];
      selectedIndex = idx;
      break;
    }
  }

  if (!selectedAdmin) {
    return res.status(500).json({ error: "No active admins configured." });
  }

  // Update round robin index
  adminsData.currentIndex = (selectedIndex + 1) % admins.length;
  try {
    fs.writeFileSync(ADMINS_PATH, JSON.stringify(adminsData, null, 2), "utf8");
  } catch (error) {
    console.error("Failed to update admins queue index:", error);
  }

  // Get orders list
  const orders = getOrdersFromDb();
  const nextNum = orders.length + 1001;
  const orderId = "TF-" + nextNum;

  let orderObj = {};
  let messageText = "";

  const promoCodeText = code ? code.trim() : "N/A";
  const noteText = note ? note.trim() : "None";

  if (isCart === "true") {
    // Cart checkout
    let parsedItems = [];
    try {
      parsedItems = JSON.parse(cartItems || "[]");
    } catch (e) {
      console.error("Error parsing cart items:", e);
    }

    orderObj = {
      orderId,
      timestamp: new Date().toISOString(),
      type: "cart",
      items: parsedItems,
      totalPriceStr: totalPrice || "$0.00",
      promoCode: promoCodeText,
      customerNote: noteText,
      assignedAdmin: selectedAdmin.number,
      status: "pending"
    };

    // Format cart message
    let itemsListText = parsedItems.map((item, idx) => {
      return `${idx + 1}. ${item.title} - ${item.color} / ${item.size} x ${item.quantity} (${item.priceStr} each)`;
    }).join("\n");

    messageText = `🛍️ *TRUE FIT — Cart Order Request*\n\n` +
      `🛒 *Items:*\n${itemsListText}\n\n` +
      `💰 *Estimated Total:* ${totalPrice || "$0.00"}\n` +
      `🏷️ *Code:* ${promoCodeText}\n` +
      `📝 *Note:* ${noteText}\n` +
      `🆔 *Ref:* ${orderId}`;
  } else {
    // Single product buy now
    const products = getProductsFromDb();
    const product = products.find(p => p.id === productId);
    
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    orderObj = {
      orderId,
      timestamp: new Date().toISOString(),
      type: "single",
      productId: product.id,
      productTitle: product.title,
      size: size || "N/A",
      color: color || "N/A",
      priceStr: product.priceStr,
      image: product.mainImage,
      promoCode: promoCodeText,
      customerNote: noteText,
      assignedAdmin: selectedAdmin.number,
      status: "pending"
    };

    // Format single message
    messageText = `🛍️ *TRUE FIT — Order Request*\n\n` +
      `📦 *Product:* ${product.title}\n` +
      `🎨 *Color:* ${color || "N/A"}\n` +
      `📐 *Size:* ${size || "N/A"}\n` +
      `💰 *Price:* ${product.priceStr}\n` +
      `🔗 *Image:* ${product.mainImage}\n` +
      `🏷️ *Code:* ${promoCodeText}\n` +
      `📝 *Note:* ${noteText}\n` +
      `🆔 *Ref:* ${orderId}`;
  }

  // Save order log
  orders.push(orderObj);
  try {
    fs.writeFileSync(ORDERS_PATH, JSON.stringify(orders, null, 2), "utf8");
  } catch (error) {
    console.error("Failed to save order:", error);
  }

  // Create WhatsApp Link
  const waLink = `https://wa.me/${selectedAdmin.number}?text=${encodeURIComponent(messageText)}`;

  return res.json({
    success: true,
    orderId,
    waLink,
    adminNumber: selectedAdmin.number
  });
});

// 6. Get orders (admin only)
app.get("/api/orders", requireAdmin, (req, res) => {
  const orders = getOrdersFromDb();
  return res.json(orders);
});

// 7. Update order status (admin only)
app.patch("/api/orders/:orderId", requireAdmin, (req, res) => {
  const orders = getOrdersFromDb();
  const orderId = req.params.orderId;
  const { status } = req.body;

  const orderIdx = orders.findIndex(o => o.orderId === orderId);
  if (orderIdx === -1) {
    return res.status(404).json({ error: "Order not found" });
  }

  orders[orderIdx].status = status || orders[orderIdx].status;

  try {
    fs.writeFileSync(ORDERS_PATH, JSON.stringify(orders, null, 2), "utf8");
    return res.json({ success: true, order: orders[orderIdx] });
  } catch (error) {
    console.error("Error writing orders database:", error);
    return res.status(500).json({ error: "Failed to update order status" });
  }
});

// 8. Get admins list (admin only)
app.get("/api/admins", requireAdmin, (req, res) => {
  const adminsData = getAdminsFromDb();
  return res.json(adminsData);
});

// 9. Update admins configuration (admin only)
app.post("/api/admins", requireAdmin, (req, res) => {
  const { admins, currentIndex } = req.body;

  if (!Array.isArray(admins)) {
    return res.status(400).json({ error: "Admins must be an array." });
  }

  const adminsData = {
    currentIndex: Number(currentIndex) || 0,
    admins: admins.map(a => ({
      number: String(a.number).trim().replace(/[^0-9]/g, ""),
      active: typeof a.active === "boolean" ? a.active : true
    }))
  };

  try {
    fs.writeFileSync(ADMINS_PATH, JSON.stringify(adminsData, null, 2), "utf8");
    return res.json({ success: true, adminsData });
  } catch (error) {
    console.error("Error writing admins database:", error);
    return res.status(500).json({ error: "Failed to save admins configuration" });
  }
});

// Serve Frontend Static Files
app.use(express.static(path.join(__dirname, ".")));

// Fallback to serve index.html for undefined HTML routes if needed (standard SPA but we use multi-page)
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Start Server
app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` TRUE FIT server initialized successfully.`);
  console.log(` Serving application at: http://localhost:${PORT}`);
  console.log(` REST API endpoints active at: http://localhost:${PORT}/api/products`);
  console.log(`===================================================`);
});
