import api from "../api/axios";

const ORDERS_KEY = "norra_orders_v1";
const PRODUCTS_KEY = "norra_seller_products_v1";
const DELETED_PRODUCTS_KEY = "norra_deleted_products_v1";

const safeParse = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
};

const safeSave = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
};

// ---------------- Orders Persistence ----------------

export const getStoredOrders = () => {
  const list = safeParse(ORDERS_KEY, []);
  return Array.isArray(list) ? list : [];
};

const mergeTwoOrders = (existing, incoming) => {
  if (!existing) return incoming;
  if (!incoming) return existing;

  const isPaid = !!(existing.isPaid || incoming.isPaid);
  const paidAt = existing.paidAt || incoming.paidAt;

  const existingItems = Array.isArray(existing.orderItems) ? existing.orderItems : [];
  const incomingItems = Array.isArray(incoming.orderItems) ? incoming.orderItems : [];

  const mergedItems = (incomingItems.length >= existingItems.length ? incomingItems : existingItems).map(
    (item) => {
      const otherList = incomingItems.length >= existingItems.length ? existingItems : incomingItems;
      const peer = otherList.find(
        (x) =>
          (item._id && x._id && String(x._id) === String(item._id)) ||
          (item.product && x.product && String(x.product) === String(item.product))
      );
      return {
        ...peer,
        ...item,
        seller: item.seller || peer?.seller || null,
        sellerEmail: item.sellerEmail || peer?.sellerEmail || "",
        isDelivered: !!(item.isDelivered || peer?.isDelivered),
        deliveredAt: item.deliveredAt || peer?.deliveredAt,
      };
    }
  );

  const allItemsDelivered = mergedItems.length > 0 && mergedItems.every((i) => i.isDelivered);
  const isDelivered = !!(existing.isDelivered || incoming.isDelivered || allItemsDelivered);
  const deliveredAt = existing.deliveredAt || incoming.deliveredAt;

  return {
    ...existing,
    ...incoming,
    isPaid,
    paidAt,
    isDelivered,
    deliveredAt,
    orderItems: mergedItems,
  };
};

export const saveStoredOrder = (order) => {
  if (!order || !order._id) return;
  const list = getStoredOrders();
  const idx = list.findIndex((o) => String(o._id) === String(order._id));
  if (idx === -1) {
    list.unshift(order);
  } else {
    list[idx] = mergeTwoOrders(list[idx], order);
  }
  list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  safeSave(ORDERS_KEY, list.slice(0, 100));
};

export const getStoredOrderById = (orderId) => {
  return getStoredOrders().find((o) => String(o._id) === String(orderId)) || null;
};

export const markStoredOrderPaid = (orderId) => {
  const list = getStoredOrders();
  const idx = list.findIndex((o) => String(o._id) === String(orderId));
  if (idx !== -1) {
    list[idx] = {
      ...list[idx],
      isPaid: true,
      paidAt: list[idx].paidAt || new Date().toISOString(),
    };
    safeSave(ORDERS_KEY, list);
  }
};

export const markStoredOrderItemDelivered = (orderId, itemId) => {
  const list = getStoredOrders();
  const idx = list.findIndex((o) => String(o._id) === String(orderId));
  if (idx !== -1) {
    const order = { ...list[idx] };
    const nowIso = new Date().toISOString();
    order.orderItems = (order.orderItems || []).map((item) => {
      if (
        String(item._id || "") === String(itemId) ||
        String(item.product || "") === String(itemId)
      ) {
        return { ...item, isDelivered: true, deliveredAt: item.deliveredAt || nowIso };
      }
      return item;
    });
    if (order.orderItems.every((i) => i.isDelivered)) {
      order.isDelivered = true;
      order.deliveredAt = order.deliveredAt || nowIso;
    }
    list[idx] = order;
    safeSave(ORDERS_KEY, list);
  }
};

export const syncOrdersToBackend = async () => {
  const orders = getStoredOrders();
  if (orders.length === 0) return;
  try {
    await api.post("/orders/sync", { orders });
  } catch (e) {}
};

const getOrderUserId = (orderUser) => {
  if (!orderUser) return "";
  return typeof orderUser === "object" ? String(orderUser._id || "") : String(orderUser);
};

export const isSellerMatchClient = (item, user) => {
  if (!user) return false;
  if (user.isAdmin) return true;

  const userEmail = (user.email || "").toLowerCase().trim();
  if (item?.sellerEmail && userEmail && item.sellerEmail.toLowerCase().trim() === userEmail) {
    return true;
  }

  const rawSeller = item?.seller;
  if (!rawSeller) return false;
  const sellerId =
    typeof rawSeller === "object" ? String(rawSeller._id || "") : String(rawSeller);
  const userId = String(user._id || "");

  if (sellerId && userId && sellerId === userId) return true;
  if (
    (userEmail === "seller1@example.com" || userId === "demo_seller1" || user.storeName === "Seller Store") &&
    (sellerId === "demo_seller1" || sellerId === "seller1")
  ) {
    return true;
  }
  return false;
};

export const mergeSellerOrders = (serverOrders, user) => {
  const map = new Map();
  const stored = getStoredOrders();

  for (const sOrder of Array.isArray(serverOrders) ? serverOrders : []) {
    if (sOrder && sOrder._id) {
      map.set(String(sOrder._id), sOrder);
    }
  }

  for (const localOrder of stored) {
    if (!localOrder || !localOrder._id) continue;
    const myItems = (localOrder.orderItems || []).filter((item) =>
      isSellerMatchClient(item, user)
    );
    if (myItems.length === 0) continue;

    const existing = map.get(String(localOrder._id));
    if (existing) {
      const merged = mergeTwoOrders(existing, {
        ...localOrder,
        orderItems: myItems,
        myItemsTotal: myItems.reduce((sum, i) => sum + (i.price || 0) * (i.qty || 1), 0),
      });
      map.set(String(localOrder._id), merged);
    } else {
      map.set(String(localOrder._id), {
        ...localOrder,
        orderItems: myItems,
        myItemsTotal: myItems.reduce((sum, i) => sum + (i.price || 0) * (i.qty || 1), 0),
      });
    }
  }

  const mergedList = Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  // Persist merged snapshot locally
  for (const o of mergedList) {
    saveStoredOrder(o);
  }

  return mergedList;
};

export const mergeMyOrders = (serverOrders, user) => {
  const map = new Map();
  const userId = String(user?._id || "");
  const userEmail = (user?.email || "").toLowerCase().trim();

  for (const sOrder of Array.isArray(serverOrders) ? serverOrders : []) {
    if (sOrder && sOrder._id) {
      map.set(String(sOrder._id), sOrder);
    }
  }

  for (const localOrder of getStoredOrders()) {
    if (!localOrder || !localOrder._id) continue;
    const oid = getOrderUserId(localOrder.user);
    const obuyerEmail = (
      localOrder.buyerEmail ||
      (typeof localOrder.user === "object" ? localOrder.user?.email : "") ||
      ""
    )
      .toLowerCase()
      .trim();

    if ((oid && oid === userId) || (userEmail && obuyerEmail === userEmail)) {
      const existing = map.get(String(localOrder._id));
      map.set(String(localOrder._id), existing ? mergeTwoOrders(existing, localOrder) : localOrder);
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
};

// ---------------- Products Persistence ----------------

export const getStoredProducts = () => {
  const list = safeParse(PRODUCTS_KEY, []);
  return Array.isArray(list) ? list : [];
};

export const getDeletedProductIds = () => {
  const list = safeParse(DELETED_PRODUCTS_KEY, []);
  return Array.isArray(list) ? list.map(String) : [];
};

export const clearCatalogSessionCache = () => {
  try {
    const toRemove = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && (key.startsWith("norra_c_") || key.startsWith("norra_single_"))) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
};

export const saveStoredProduct = (product) => {
  if (!product || !product._id) return;
  const list = getStoredProducts();
  const idx = list.findIndex((p) => String(p._id) === String(product._id));
  if (idx === -1) {
    list.unshift(product);
  } else {
    list[idx] = { ...list[idx], ...product };
  }
  safeSave(PRODUCTS_KEY, list.slice(0, 100));

  const deleted = getDeletedProductIds().filter((id) => id !== String(product._id));
  safeSave(DELETED_PRODUCTS_KEY, deleted);
  clearCatalogSessionCache();
};

export const markStoredProductDeleted = (productId) => {
  const idStr = String(productId);
  const list = getStoredProducts().filter((p) => String(p._id) !== idStr);
  safeSave(PRODUCTS_KEY, list);

  const deleted = Array.from(new Set([...getDeletedProductIds(), idStr]));
  safeSave(DELETED_PRODUCTS_KEY, deleted);
  clearCatalogSessionCache();
};

export const syncSellerProductsToBackend = async () => {
  const products = getStoredProducts();
  const deletedIds = getDeletedProductIds();
  if (products.length === 0 && deletedIds.length === 0) return;
  try {
    await api.post("/seller/products/sync", { products, deletedIds });
  } catch (e) {}
};

export const mergeSellerProducts = (serverProducts, user) => {
  const deletedSet = new Set(getDeletedProductIds());
  const map = new Map();

  for (const p of Array.isArray(serverProducts) ? serverProducts : []) {
    if (p && p._id && !deletedSet.has(String(p._id))) {
      map.set(String(p._id), p);
    }
  }

  const uid = String(user?._id || "");
  const uemail = (user?.email || "").toLowerCase().trim();

  for (const p of getStoredProducts()) {
    if (!p || !p._id || deletedSet.has(String(p._id))) continue;
    const puser = typeof p.user === "object" ? String(p.user?._id || "") : String(p.user || "");
    const pemail = (p.sellerEmail || "").toLowerCase().trim();
    const owns =
      user?.isAdmin ||
      (uid && puser === uid) ||
      (uemail && pemail === uemail) ||
      (uemail === "seller1@example.com" && (puser === "demo_seller1" || puser === "seller1"));

    if (owns) {
      map.set(String(p._id), { ...map.get(String(p._id)), ...p });
    }
  }

  return Array.from(map.values());
};

export const mergeCatalogProducts = (serverProducts, category = "All", keyword = "") => {
  const deletedSet = new Set(getDeletedProductIds());
  const map = new Map();

  for (const p of Array.isArray(serverProducts) ? serverProducts : []) {
    if (p && p._id && !deletedSet.has(String(p._id))) {
      map.set(String(p._id), p);
    }
  }

  for (const p of getStoredProducts()) {
    if (!p || !p._id || deletedSet.has(String(p._id))) continue;
    if (category && category !== "All" && p.category?.toLowerCase() !== category.toLowerCase()) {
      continue;
    }
    if (keyword) {
      const k = keyword.toLowerCase();
      const matches =
        (p.name && p.name.toLowerCase().includes(k)) ||
        (p.brand && p.brand.toLowerCase().includes(k)) ||
        (p.category && p.category.toLowerCase().includes(k));
      if (!matches) continue;
    }
    map.set(String(p._id), { ...map.get(String(p._id)), ...p });
  }

  return Array.from(map.values());
};
