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
