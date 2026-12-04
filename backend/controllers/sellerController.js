const mongoose = require("mongoose");
const Product = require("../models/Product");
const autoSeed = require("../utils/autoSeed");

global.sellerProducts = global.sellerProducts || [];
global.deletedProductIds = global.deletedProductIds || new Set();

const fallbackCatalog = (autoSeed.sampleProducts || []).map((p, idx) => ({
  _id: `norra_sample_${idx + 1}`,
  ...p,
  createdAt: new Date().toISOString(),
}));

const isProductOwner = (product, user) => {
  if (!user) return false;
  if (user.isAdmin) return true;
  const uid = String(user._id || "");
  const uemail = (user.email || "").toLowerCase().trim();
  if (product.sellerEmail && uemail && product.sellerEmail.toLowerCase().trim() === uemail) {
    return true;
  }
  const puser = typeof product.user === "object" ? String(product.user?._id || "") : String(product.user || "");
  if (puser && uid && puser === uid) return true;
  if (
    (uemail === "seller1@example.com" || uid === "demo_seller1") &&
    (puser === "demo_seller1" || puser === "seller1")
  ) {
    return true;
  }
  return false;
};

const getSellerCatalog = (user) => {
  if (!user) return [];
  const uid = String(user._id);
  const notDeleted = (p) => !(global.deletedProductIds && global.deletedProductIds.has(String(p._id)));
  // Match by user._id or fallback demo ids
  if (user.isAdmin || uid === "demo_admin") {
    // Admin has access to their atelier creations as well as overview
    const adminItems = fallbackCatalog.filter(
      (p) => notDeleted(p) && (String(p.user) === "demo_admin" || String(p.user) === uid)
    );
    return adminItems.length > 0 ? adminItems : fallbackCatalog.filter(notDeleted);
  }
  return fallbackCatalog.filter((p) => notDeleted(p) && isProductOwner(p, user));
};

// @desc    Get products belonging to the logged-in seller
// @route   GET /api/seller/products
// @access  Private/Seller
const getMyProducts = async (req, res) => {
  try {
    let products = [];
    if (mongoose.connection.readyState === 1) {
      try {
        const query = req.user.isAdmin ? {} : { user: req.user._id };
        products = await Product.find(query).sort({
          createdAt: -1,
        }).lean();
      } catch (e) {
        console.warn("MongoDB getMyProducts error:", e.message);
        products = [];
      }
    }

    const sellerCatalog = getSellerCatalog(req.user);

    const deletedSet = global.deletedProductIds || new Set();
    const memProducts = (global.sellerProducts || []).filter((p) =>
      isProductOwner(p, req.user) && !deletedSet.has(String(p._id))
    );

    // Merge: DB items, seller's catalog products, and created in-memory items (dedup by _id)
    const combined = [...products, ...sellerCatalog, ...memProducts];
    const seen = new Set();
    const deduped = combined
      .filter((p) => {
        const id = String(p._id);
        if (seen.has(id) || deletedSet.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((p) => {
        if (!p.image || String(p.image).includes("1539533018447")) {
          return {
            ...p,
            image: "https://images.unsplash.com/photo-1544923246-77307dd654cb?auto=format&fit=crop&w=800&q=80",
          };
        }
        return p;
      });

    res.json(deduped);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create a new product owned by the logged-in seller
// @route   POST /api/seller/products
// @access  Private/Seller
const createMyProduct = async (req, res) => {
  try {
    const { name, price, mrp, description, image, brand, category, countInStock } =
      req.body;

    if (!name || !price || !description || !category) {
      return res.status(400).json({
        message: "name, price, description and category are required",
      });
    }

    if (mongoose.connection.readyState === 1) {
      try {
        const product = new Product({
          user: req.user._id,
          name,
          price: Number(price),
          mrp: Number(mrp) || 0,
          description,
          image: image || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
          brand: brand || "Generic",
          category,
          countInStock: countInStock !== undefined ? Number(countInStock) : 0,
        });

        const createdProduct = await product.save();
        return res.status(201).json(createdProduct);
      } catch (dbErr) {
        console.warn("MongoDB createMyProduct save error:", dbErr.message);
      }
    }

    const newProduct = {
      _id: "prod_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
      user: req.user._id,
      sellerEmail: req.user.email || "",
      name,
      price: Number(price),
      mrp: Number(mrp) || Number(price),
      description,
      image: image || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
      brand: brand || "Norra Atelier",
      category,
      countInStock: countInStock !== undefined ? Number(countInStock) : 10,
      createdAt: new Date().toISOString(),
    };

    global.sellerProducts = global.sellerProducts || [];
    global.sellerProducts.unshift(newProduct);
    res.status(201).json(newProduct);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update a product — only if it belongs to the logged-in seller
// @route   PUT /api/seller/products/:id
// @access  Private/Seller
const updateMyProduct = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      try {
        const product = await Product.findById(req.params.id);

        if (product) {
          const isOwner = product.user && String(product.user) === String(req.user._id);
          if (!isOwner && !req.user.isAdmin) {
            return res
              .status(403)
              .json({ message: "You can only edit your own products" });
          }

          const { name, price, mrp, description, image, brand, category, countInStock } =
            req.body;

          product.name = name ?? product.name;
          product.price = price !== undefined ? Number(price) : product.price;
          product.mrp = mrp !== undefined ? Number(mrp) : product.mrp;
          product.description = description ?? product.description;
          product.image = image ?? product.image;
          product.brand = brand ?? product.brand;
          product.category = category ?? product.category;
          product.countInStock = countInStock !== undefined ? Number(countInStock) : product.countInStock;

          const updatedProduct = await product.save();
          return res.json(updatedProduct);
        }
      } catch (e) {}
    }

    const mem = (global.sellerProducts || []).find((p) => String(p._id) === String(req.params.id));
    if (mem) {
      if (!isProductOwner(mem, req.user)) {
        return res
          .status(403)
          .json({ message: "You can only edit your own products" });
      }

      const { name, price, mrp, description, image, brand, category, countInStock } =
        req.body;

      mem.name = name ?? mem.name;
      mem.price = price !== undefined ? Number(price) : mem.price;
      mem.mrp = mrp !== undefined ? Number(mrp) : mem.mrp;
      mem.description = description ?? mem.description;
      mem.image = image ?? mem.image;
      mem.brand = brand ?? mem.brand;
      mem.category = category ?? mem.category;
      mem.countInStock = countInStock !== undefined ? Number(countInStock) : mem.countInStock;

      return res.json(mem);
    }

    const sampleItem = fallbackCatalog.find((p) => String(p._id) === String(req.params.id));
    if (sampleItem) {
      if (!isProductOwner(sampleItem, req.user)) {
        return res
          .status(403)
          .json({ message: "You can only edit your own products" });
      }
      const { name, price, mrp, description, image, brand, category, countInStock } =
        req.body;
      const updated = {
        ...sampleItem,
        name: name ?? sampleItem.name,
        price: price !== undefined ? Number(price) : sampleItem.price,
        mrp: mrp !== undefined ? Number(mrp) : sampleItem.mrp,
        description: description ?? sampleItem.description,
        image: image ?? sampleItem.image,
        brand: brand ?? sampleItem.brand,
        category: category ?? sampleItem.category,
        countInStock: countInStock !== undefined ? Number(countInStock) : sampleItem.countInStock,
      };
      global.sellerProducts = global.sellerProducts || [];
      global.sellerProducts.unshift(updated);
      return res.json(updated);
    }

    res.status(404).json({ message: "Product not found" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete a product — only if it belongs to the logged-in seller
// @route   DELETE /api/seller/products/:id
// @access  Private/Seller
const deleteMyProduct = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      try {
        const product = await Product.findById(req.params.id);

        if (product) {
          const isOwner = product.user && String(product.user) === String(req.user._id);
          if (!isOwner && !req.user.isAdmin) {
            return res
              .status(403)
              .json({ message: "You can only delete your own products" });
          }

          await product.deleteOne();
          return res.json({ message: "Product removed" });
        }
      } catch (e) {}
    }

    const idx = (global.sellerProducts || []).findIndex(
      (p) => String(p._id) === String(req.params.id)
    );
    if (idx !== -1) {
      const mem = global.sellerProducts[idx];
      if (!isProductOwner(mem, req.user)) {
        return res
          .status(403)
          .json({ message: "You can only delete your own products" });
      }
      global.sellerProducts.splice(idx, 1);
      global.deletedProductIds = global.deletedProductIds || new Set();
      global.deletedProductIds.add(String(req.params.id));
      return res.json({ message: "Product removed" });
    }

    const sampleItem = fallbackCatalog.find((p) => String(p._id) === String(req.params.id));
    if (sampleItem) {
      if (!isProductOwner(sampleItem, req.user)) {
        return res
          .status(403)
          .json({ message: "You can only delete your own products" });
      }
      global.deletedProductIds = global.deletedProductIds || new Set();
      global.deletedProductIds.add(String(req.params.id));
      return res.json({ message: "Product removed" });
    }

    res.status(404).json({ message: "Product not found" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get a quick stats summary for the seller's dashboard
// @route   GET /api/seller/summary
// @access  Private/Seller
const getSellerSummary = async (req, res) => {
  try {
    let products = [];
    if (mongoose.connection.readyState === 1) {
      try {
        const query = req.user.isAdmin ? {} : { user: req.user._id };
        products = await Product.find(query).lean();
      } catch (e) {
        products = [];
      }
    }

    const sellerCatalog = getSellerCatalog(req.user);
    const deletedSet = global.deletedProductIds || new Set();
    const memProducts = (global.sellerProducts || []).filter((p) =>
      isProductOwner(p, req.user) && !deletedSet.has(String(p._id))
    );
    const combined = [...products, ...sellerCatalog, ...memProducts];
    const seen = new Set();
    const deduped = combined.filter((p) => {
      const id = String(p._id);
      if (seen.has(id) || deletedSet.has(id)) return false;
      seen.add(id);
      return true;
    });

    const totalProducts = deduped.length;
    const outOfStock = deduped.filter((p) => Number(p.countInStock) === 0).length;
    const lowStock = deduped.filter(
      (p) => Number(p.countInStock) > 0 && Number(p.countInStock) <= 5
    ).length;

    res.json({
      totalProducts,
      outOfStock,
      lowStock,
      storeName: req.user.storeName || req.user.name || "Norra Atelier",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Sync client-cached seller products & deletions into serverless memory
// @route   POST /api/seller/products/sync
// @access  Private/Seller
const syncSellerProducts = async (req, res) => {
  try {
    const { products, deletedIds } = req.body;
    global.deletedProductIds = global.deletedProductIds || new Set();
    if (Array.isArray(deletedIds)) {
      deletedIds.forEach((id) => global.deletedProductIds.add(String(id)));
    }
    global.sellerProducts = global.sellerProducts || [];
    if (Array.isArray(products)) {
      for (const p of products) {
        if (!p || !p._id || global.deletedProductIds.has(String(p._id))) continue;
        const idx = global.sellerProducts.findIndex((x) => String(x._id) === String(p._id));
        if (idx === -1) {
          global.sellerProducts.unshift(p);
        } else {
          global.sellerProducts[idx] = { ...global.sellerProducts[idx], ...p };
        }
      }
    }
    res.json({ success: true, count: global.sellerProducts.length });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getMyProducts,
  createMyProduct,
  updateMyProduct,
  deleteMyProduct,
  getSellerSummary,
  syncSellerProducts,
};
