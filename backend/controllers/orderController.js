const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const autoSeed = require("../utils/autoSeed");

const defaultSampleOrders = [
  {
    _id: "ord_sample_101",
    user: { _id: "demo_john", name: "John Doe", email: "john@example.com" },
    buyerName: "John Doe",
    buyerEmail: "john@example.com",
    buyerMobile: "+91 98765 43210",
    orderItems: [
      {
        _id: "item_101_1",
        name: "Norra Royal Tourbillon Timepiece",
        qty: 1,
        image: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80",
        price: 18999,
        product: "norra_sample_1",
        seller: "demo_admin",
        isDelivered: false,
      },
      {
        _id: "item_101_2",
        name: "Aria Wireless ANC Headphones",
        qty: 1,
        image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
        price: 2499,
        product: "norra_sample_9",
        seller: "demo_seller1",
        isDelivered: true,
      },
    ],
    shippingAddress: {
      address: "14 Rue du Faubourg Saint-Honoré",
      city: "Paris",
      postalCode: "75008",
      country: "France",
      mobile: "+91 98765 43210",
    },
    paymentMethod: "Credit Card (Stripe)",
    itemsPrice: 21498,
    shippingPrice: 0,
    taxPrice: 0,
    totalPrice: 21498,
    isPaid: true,
    paidAt: new Date(Date.now() - 86400000).toISOString(),
    isDelivered: false,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    _id: "ord_sample_102",
    user: { _id: "demo_sarah", name: "Sarah Jenkins", email: "sarah.j@example.com" },
    buyerName: "Sarah Jenkins",
    buyerEmail: "sarah.j@example.com",
    buyerMobile: "+91 98111 22334",
    orderItems: [
      {
        _id: "item_102_1",
        name: "Aura Sculpted Gold Pendant",
        qty: 1,
        image: "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80",
        price: 8499,
        product: "norra_sample_2",
        seller: "demo_admin",
        isDelivered: false,
      },
      {
        _id: "item_102_2",
        name: "Pulse Horizon Smart Watch",
        qty: 1,
        image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80",
        price: 3499,
        product: "norra_sample_10",
        seller: "demo_seller1",
        isDelivered: false,
      },
    ],
    shippingAddress: {
      address: "450 5th Avenue, Suite 1200",
      city: "New York",
      postalCode: "10018",
      country: "United States",
      mobile: "+91 98111 22334",
    },
    paymentMethod: "Apple Pay",
    itemsPrice: 11998,
    shippingPrice: 0,
    taxPrice: 0,
    totalPrice: 11998,
    isPaid: true,
    paidAt: new Date(Date.now() - 172800000).toISOString(),
    isDelivered: false,
    createdAt: new Date(Date.now() - 172800000).toISOString(),
  },
  {
    _id: "ord_sample_103",
    user: { _id: "demo_david", name: "David Miller", email: "david.m@example.com" },
    buyerName: "David Miller",
    buyerEmail: "david.m@example.com",
    buyerMobile: "+91 98222 33445",
    orderItems: [
      {
        _id: "item_103_1",
        name: "Lumina Frame Mirrorless Camera",
        qty: 1,
        image: "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=800&q=80",
        price: 42999,
        product: "norra_sample_12",
        seller: "demo_seller1",
        isDelivered: true,
      },
    ],
    shippingAddress: {
      address: "221B Baker Street",
      city: "London",
      postalCode: "NW1 6XE",
      country: "United Kingdom",
      mobile: "+91 98222 33445",
    },
    paymentMethod: "Credit Card (Visa)",
    itemsPrice: 42999,
    shippingPrice: 0,
    taxPrice: 0,
    totalPrice: 42999,
    isPaid: true,
    paidAt: new Date(Date.now() - 259200000).toISOString(),
    isDelivered: true,
    deliveredAt: new Date(Date.now() - 86400000).toISOString(),
    createdAt: new Date(Date.now() - 259200000).toISOString(),
  },
];

global.fallbackOrders =
  global.fallbackOrders && global.fallbackOrders.length > 0
    ? global.fallbackOrders
    : JSON.parse(JSON.stringify(defaultSampleOrders));

const fallbackProducts = (autoSeed.sampleProducts || []).map((p, idx) => ({
  _id: `norra_sample_${idx + 1}`,
  ...p,
}));

const getOrderUserId = (orderUser) => {
  if (!orderUser) return "";
  return typeof orderUser === "object" ? String(orderUser._id || "") : String(orderUser);
};

const isSellerMatch = (itemSeller, user, item = null) => {
  if (!user) return false;
  if (user.isAdmin) return true;

  const userEmail = (user.email || "").toLowerCase().trim();
  if (item && item.sellerEmail && userEmail && item.sellerEmail.toLowerCase().trim() === userEmail) {
    return true;
  }

  if (!itemSeller) return false;
  const sellerId =
    typeof itemSeller === "object" ? String(itemSeller._id || "") : String(itemSeller);
  const userId = String(user._id || "");

  if (sellerId && userId && sellerId === userId) return true;
  if (
    (userEmail === "seller1@example.com" || userId === "demo_seller1" || user.storeName === "Seller Store") &&
    (sellerId === "demo_seller1" || sellerId === "seller1")
  ) {
    return true;
  }
  if (
    (userEmail === "admin@example.com" || userId === "demo_admin") &&
    (sellerId === "demo_admin" || sellerId === "admin")
  ) {
    return true;
  }
  return false;
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
const addOrderItems = async (req, res) => {
  try {
    const {
      orderItems,
      shippingAddress,
      paymentMethod,
      shippingPrice,
      taxPrice,
    } = req.body;

    if (!orderItems || orderItems.length === 0) {
      return res.status(400).json({ message: "No order items" });
    }

    const resolvedItems = await Promise.all(
      orderItems.map(async (item) => {
        let product = null;
        if (mongoose.connection.readyState === 1) {
          try {
            product = await Product.findById(item.product);
          } catch (e) {}
        }
        if (!product) {
          const pool = [...(global.sellerProducts || []), ...fallbackProducts];
          product = pool.find(
            (p) => String(p._id) === String(item.product)
          );
        }
        const rawSeller = (product && product.user) || item.seller || null;
        const resolvedSeller =
          rawSeller && typeof rawSeller === "object" ? rawSeller._id || null : rawSeller;
        const resolvedSellerEmail =
          (product && product.sellerEmail) || item.sellerEmail || "";
        if (!product) {
          // Resilient fallback: allow client-supplied name/price if product catalog was dynamic
          return {
            name: item.name || "Luxury Atelier Item",
            qty: Number(item.qty) || 1,
            image: item.image || "/images/sample.jpg",
            price: Number(item.price) || 0,
            product: item.product,
            seller: resolvedSeller,
            sellerEmail: resolvedSellerEmail,
          };
        }
        return {
          name: product.name,
          qty: Number(item.qty) || 1,
          image: product.image,
          price: product.price,
          product: product._id,
          seller: resolvedSeller,
          sellerEmail: resolvedSellerEmail,
        };
      })
    );

    const itemsPrice = resolvedItems.reduce(
      (sum, i) => sum + i.price * i.qty,
      0
    );
    const finalShippingPrice = shippingPrice ?? 0;
    const finalTaxPrice = taxPrice ?? 0;
    const totalPrice = itemsPrice + finalShippingPrice + finalTaxPrice;

    const mobile =
      (shippingAddress && shippingAddress.mobile) || req.body.mobile || "+91 98765 43210";

    const fullShippingAddress = {
      address: shippingAddress?.address || "",
      city: shippingAddress?.city || "",
      postalCode: shippingAddress?.postalCode || "",
      country: shippingAddress?.country || "",
      mobile,
    };

    if (mongoose.connection.readyState === 1) {
      const order = new Order({
        user: req.user._id,
        orderItems: resolvedItems,
        shippingAddress: fullShippingAddress,
        buyerMobile: mobile,
        paymentMethod,
        itemsPrice,
        shippingPrice: finalShippingPrice,
        taxPrice: finalTaxPrice,
        totalPrice,
      });

      await Promise.all(
        resolvedItems.map(async (item) => {
          try {
            await Product.findByIdAndUpdate(item.product, {
              $inc: { countInStock: -item.qty },
            });
          } catch (e) {}
        })
      );

      const createdOrder = await order.save();
      return res.status(201).json(createdOrder);
    }

    // Fallback in-memory order for offline preview
    const nowTs = Date.now();
    const fallbackItems = resolvedItems.map((it, idx) => ({
      _id: it._id || `item_${nowTs}_${idx}_${Math.random().toString(36).substring(2, 5)}`,
      isDelivered: false,
      ...it,
    }));

    const fallbackOrder = {
      _id: "ord_" + nowTs + "_" + Math.random().toString(36).substring(2, 7),
      user: req.user._id,
      buyerName: req.user.name || "Customer",
      buyerEmail: req.user.email || "",
      buyerMobile: mobile,
      orderItems: fallbackItems,
      shippingAddress: fullShippingAddress,
      paymentMethod,
      itemsPrice,
      shippingPrice: finalShippingPrice,
      taxPrice: finalTaxPrice,
      totalPrice,
      isPaid: false,
      isDelivered: false,
      createdAt: new Date().toISOString(),
    };

    global.fallbackOrders =
      global.fallbackOrders && global.fallbackOrders.length > 0
        ? global.fallbackOrders
        : JSON.parse(JSON.stringify(defaultSampleOrders));
    global.fallbackOrders.unshift(fallbackOrder);
    return res.status(201).json(fallbackOrder);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get logged-in user's orders
// @route   GET /api/orders/myorders
// @access  Private
const getMyOrders = async (req, res) => {
  const userId = String(req.user._id || "");
  const userEmail = (req.user.email || "").toLowerCase().trim();
  const filterMemOrders = () =>
    (global.fallbackOrders || [])
      .filter((o) => {
        const oid = getOrderUserId(o.user);
        const obuyerEmail = (
          o.buyerEmail || (typeof o.user === "object" ? o.user?.email : "") || ""
        )
          .toLowerCase()
          .trim();
        return (oid && oid === userId) || (userEmail && obuyerEmail === userEmail);
      })
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  try {
    let dbOrders = [];
    if (mongoose.connection.readyState === 1) {
      dbOrders = await Order.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .lean();
    }
    const memOrders = filterMemOrders();
    const map = new Map();
    for (const o of [...dbOrders, ...memOrders]) {
      if (o && o._id && !map.has(String(o._id))) {
        map.set(String(o._id), o);
      }
    }
    const result = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    return res.json(result);
  } catch (error) {
    res.json(filterMemOrders());
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private
const getOrderById = async (req, res) => {
  try {
    let order = null;
    if (mongoose.connection.readyState === 1) {
      try {
        order = await Order.findById(req.params.id)
          .populate("user", "name email mobile")
          .lean();
      } catch (e) {}
    }

    if (!order) {
      order = (global.fallbackOrders || []).find(
        (o) => String(o._id) === String(req.params.id)
      );
    }

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    // Permission check: allow buyer, admin, or seller of any item in this order
    const orderUserId = getOrderUserId(order.user);
    const orderEmail = (
      order.buyerEmail || (typeof order.user === "object" ? order.user?.email : "") || ""
    )
      .toLowerCase()
      .trim();
    const userEmail = (req.user.email || "").toLowerCase().trim();
    const isBuyer =
      orderUserId === String(req.user._id) || (userEmail && orderEmail === userEmail);
    const isAdmin = !!req.user.isAdmin;
    const isSellerOfOrder =
      (req.user.isSeller || req.user.isAdmin) &&
      (order.orderItems || []).some((item) => isSellerMatch(item.seller, req.user, item));

    if (!isBuyer && !isAdmin && !isSellerOfOrder) {
      return res.status(403).json({ message: "Not authorized to view this order" });
    }

    return res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update order to paid
// @route   PUT /api/orders/:id/pay
// @access  Private
const updateOrderToPaid = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      try {
        const order = await Order.findById(req.params.id);
        if (order) {
          order.isPaid = true;
          order.paidAt = Date.now();
          const updatedOrder = await order.save();
          return res.json(updatedOrder);
        }
      } catch (e) {}
    }

    global.fallbackOrders = global.fallbackOrders || JSON.parse(JSON.stringify(defaultSampleOrders));
    let memOrder = global.fallbackOrders.find(
      (o) => String(o._id) === String(req.params.id)
    );
    if (!memOrder && req.body && req.body.fallbackOrder) {
      memOrder = { ...req.body.fallbackOrder, _id: req.params.id };
      global.fallbackOrders.unshift(memOrder);
    }
    if (!memOrder) {
      return res.status(404).json({ message: "Order not found" });
    }

    memOrder.isPaid = true;
    memOrder.paidAt = new Date().toISOString();
    return res.json(memOrder);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update order to delivered
// @route   PUT /api/orders/:id/deliver
// @access  Private/Admin
const updateOrderToDelivered = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      try {
        const order = await Order.findById(req.params.id);
        if (order) {
          order.isDelivered = true;
          order.deliveredAt = Date.now();
          const updatedOrder = await order.save();
          return res.json(updatedOrder);
        }
      } catch (e) {}
    }

    global.fallbackOrders = global.fallbackOrders || JSON.parse(JSON.stringify(defaultSampleOrders));
    const memOrder = global.fallbackOrders.find(
      (o) => String(o._id) === String(req.params.id)
    );
    if (!memOrder) {
      return res.status(404).json({ message: "Order not found" });
    }
    memOrder.isDelivered = true;
    memOrder.deliveredAt = new Date().toISOString();
    (memOrder.orderItems || []).forEach((i) => {
      i.isDelivered = true;
      i.deliveredAt = memOrder.deliveredAt;
    });
    return res.json(memOrder);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all orders
// @route   GET /api/orders
// @access  Private/Admin
const getOrders = async (req, res) => {
  try {
    let orders = [];
    if (mongoose.connection.readyState === 1) {
      try {
        orders = await Order.find({}).populate("user", "id name").sort({
          createdAt: -1,
        }).lean();
      } catch (e) {
        orders = [];
      }
    }
    if (global.fallbackOrders && global.fallbackOrders.length > 0) {
      orders = [...orders, ...global.fallbackOrders];
    }
    res.json(orders);
  } catch (error) {
    res.json(global.fallbackOrders || []);
  }
};

const resolveBuyer = (order) => {
  let buyer = order.user;
  const directMobile =
    order.shippingAddress?.mobile || order.buyerMobile || order.mobile || "";

  if (typeof buyer === "object" && buyer?.name) {
    return {
      name: buyer.name,
      email: buyer.email || "",
      mobile: directMobile || buyer.mobile || "+91 98765 43210",
    };
  }
  const uid = typeof buyer === "string" ? buyer : String(buyer?._id || "");
  const found = [
    { _id: "demo_admin", name: "Admin User", email: "admin@example.com", mobile: "+91 98765 00001" },
    { _id: "demo_john", name: "John Doe", email: "john@example.com", mobile: "+91 98765 43210" },
    { _id: "demo_sarah", name: "Sarah Jenkins", email: "sarah.j@example.com", mobile: "+91 98111 22334" },
    { _id: "demo_david", name: "David Miller", email: "david.m@example.com", mobile: "+91 98222 33445" },
    { _id: "demo_seller1", name: "Seller", email: "seller1@example.com", mobile: "+91 98333 44556" },
    ...(global.fallbackUsers || []),
  ].find((u) => String(u._id) === uid || String(u.email) === uid);

  const mobile = directMobile || (found && found.mobile) || "+91 98765 43210";

  if (found) {
    return { name: found.name, email: found.email, mobile };
  }
  if (order.buyerName) {
    return { name: order.buyerName, email: order.buyerEmail || "", mobile };
  }
  if (order.shippingAddress?.fullName || order.shippingAddress?.name) {
    return { name: order.shippingAddress.fullName || order.shippingAddress.name, email: "", mobile };
  }
  return { name: "Valued Customer", email: "", mobile };
};

// @desc    Get orders containing items sold by the logged-in seller
//          (each order is trimmed down to only that seller's own line items)
// @route   GET /api/orders/seller
// @access  Private/Seller
const getSellerOrders = async (req, res) => {
  try {
    let dbOrders = [];
    if (mongoose.connection.readyState === 1) {
      try {
        const query = req.user.isAdmin
          ? {}
          : { "orderItems.seller": req.user._id };
        dbOrders = await Order.find(query)
          .populate("user", "name email mobile")
          .sort({ createdAt: -1 })
          .lean();
      } catch (err) {
        console.warn("MongoDB getSellerOrders query error:", err.message);
        dbOrders = [];
      }
    }

    // Combine and deduplicate orders by _id
    const combinedMap = new Map();
    for (const ord of [...dbOrders, ...(global.fallbackOrders || [])]) {
      if (ord && ord._id && !combinedMap.has(String(ord._id))) {
        combinedMap.set(String(ord._id), ord);
      }
    }
    const allOrders = Array.from(combinedMap.values());

    // Strict descending sort by createdAt so latest orders are always at the top (#1)
    allOrders.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    const scoped = allOrders
      .map((order) => {
        const myItems = (order.orderItems || []).filter((item) => {
          return isSellerMatch(item.seller, req.user, item);
        });

        if (myItems.length === 0) return null;

        const buyerInfo = resolveBuyer(order);

        return {
          _id: order._id,
          user: {
            _id: getOrderUserId(order.user),
            name: buyerInfo.name,
            email: buyerInfo.email,
            mobile: buyerInfo.mobile,
          },
          buyerName: buyerInfo.name,
          buyerEmail: buyerInfo.email,
          buyerMobile: buyerInfo.mobile,
          shippingAddress: order.shippingAddress,
          paymentMethod: order.paymentMethod,
          isPaid: order.isPaid,
          paidAt: order.paidAt,
          isDelivered: order.isDelivered,
          deliveredAt: order.deliveredAt,
          createdAt: order.createdAt,
          orderItems: myItems,
          myItemsTotal: myItems.reduce((sum, i) => sum + (i.price || 0) * (i.qty || 1), 0),
        };
      })
      .filter(Boolean);

    // Ensure final response list is sorted strictly newest first
    scoped.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    res.json(scoped);
  } catch (error) {
    console.error("getSellerOrders error:", error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark a single order item as delivered (seller can only mark
//          their own items; admin can mark any item)
// @route   PUT /api/orders/:id/items/:itemId/deliver
// @access  Private/Seller
const updateOrderItemDelivered = async (req, res) => {
  try {
    let order = null;
    if (mongoose.connection.readyState === 1) {
      try {
        order = await Order.findById(req.params.id);
      } catch (e) {}
    }

    if (order) {
      const item = order.orderItems.id(req.params.itemId);

      if (!item) {
        return res.status(404).json({ message: "Order item not found" });
      }

      const isOwner = isSellerMatch(item.seller, req.user, item);
      if (!isOwner && !req.user.isAdmin) {
        return res
          .status(403)
          .json({ message: "Not authorized to update this item" });
      }

      item.isDelivered = true;
      item.deliveredAt = Date.now();

      if (order.orderItems.every((i) => i.isDelivered)) {
        order.isDelivered = true;
        order.deliveredAt = Date.now();
      }

      await order.save();
      return res.json(order);
    }

    // In-memory fallback order update
    global.fallbackOrders =
      global.fallbackOrders && global.fallbackOrders.length > 0
        ? global.fallbackOrders
        : JSON.parse(JSON.stringify(defaultSampleOrders));

    let memOrder = global.fallbackOrders.find(
      (o) => String(o._id) === String(req.params.id)
    );

    if (!memOrder && req.body && req.body.fallbackOrder) {
      memOrder = { ...req.body.fallbackOrder, _id: req.params.id };
      global.fallbackOrders.unshift(memOrder);
    }

    if (!memOrder) {
      return res.status(404).json({ message: "Order not found" });
    }

    const memItem = (memOrder.orderItems || []).find(
      (i) =>
        String(i._id || "") === String(req.params.itemId) ||
        String(i.product || "") === String(req.params.itemId)
    );

    if (memItem) {
      const isOwner = isSellerMatch(memItem.seller, req.user, memItem);
      if (!isOwner && !req.user.isAdmin) {
        return res
          .status(403)
          .json({ message: "Not authorized to update this item" });
      }
      memItem.isDelivered = true;
      memItem.deliveredAt = new Date().toISOString();
    }

    if ((memOrder.orderItems || []).every((i) => i.isDelivered)) {
      memOrder.isDelivered = true;
      memOrder.deliveredAt = new Date().toISOString();
    }

    res.json(memOrder);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Sync client-persisted fallback orders into serverless memory
// @route   POST /api/orders/sync
// @access  Private
const syncOrders = async (req, res) => {
  try {
    const { orders } = req.body;
    global.fallbackOrders =
      global.fallbackOrders && global.fallbackOrders.length > 0
        ? global.fallbackOrders
        : JSON.parse(JSON.stringify(defaultSampleOrders));

    if (Array.isArray(orders)) {
      for (const incoming of orders) {
        if (!incoming || !incoming._id) continue;
        const idx = global.fallbackOrders.findIndex(
          (o) => String(o._id) === String(incoming._id)
        );
        if (idx === -1) {
          global.fallbackOrders.push(incoming);
        } else {
          // Merge paid/delivered states monotonically (true wins)
          const existing = global.fallbackOrders[idx];
          if (incoming.isPaid && !existing.isPaid) {
            existing.isPaid = true;
            existing.paidAt = incoming.paidAt || new Date().toISOString();
          }
          if (incoming.isDelivered && !existing.isDelivered) {
            existing.isDelivered = true;
            existing.deliveredAt = incoming.deliveredAt || new Date().toISOString();
          }
          if (Array.isArray(incoming.orderItems) && Array.isArray(existing.orderItems)) {
            existing.orderItems = existing.orderItems.map((exItem) => {
              const incItem = incoming.orderItems.find(
                (i) =>
                  (exItem._id && i._id && String(i._id) === String(exItem._id)) ||
                  (exItem.product && i.product && String(i.product) === String(exItem.product))
              );
              if (incItem && incItem.isDelivered && !exItem.isDelivered) {
                return {
                  ...exItem,
                  isDelivered: true,
                  deliveredAt: incItem.deliveredAt || new Date().toISOString(),
                };
              }
              return exItem;
            });
            if (existing.orderItems.every((i) => i.isDelivered)) {
              existing.isDelivered = true;
              existing.deliveredAt = existing.deliveredAt || new Date().toISOString();
            }
          }
        }
      }
      global.fallbackOrders.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    }

    res.json({ success: true, count: global.fallbackOrders.length });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  addOrderItems,
  getMyOrders,
  getOrderById,
  updateOrderToPaid,
  updateOrderToDelivered,
  getOrders,
  getSellerOrders,
  updateOrderItemDelivered,
  syncOrders,
};
