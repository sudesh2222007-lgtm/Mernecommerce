import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api/axios";
import { formatPrice } from "../utils/format";
import {
  getStoredOrderById,
  markStoredOrderPaid,
  saveStoredOrder,
  syncOrdersToBackend,
} from "../utils/persistentStore";

const OrderDetails = () => {
  const { id } = useParams();
  const [order, setOrder] = useState(() => getStoredOrderById(id));
  const [error, setError] = useState("");

  const fetchOrder = async () => {
    try {
      await syncOrdersToBackend();
      const { data } = await api.get(`/orders/${id}`);
      saveStoredOrder(data);
      setOrder(getStoredOrderById(id) || data);
      setError("");
    } catch (err) {
      const localOrder = getStoredOrderById(id);
      if (localOrder) {
        setOrder(localOrder);
        setError("");
      } else {
        setError(err.response?.data?.message || "Could not load order");
      }
    }
  };

  useEffect(() => {
    fetchOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const markAsPaid = async () => {
    try {
      markStoredOrderPaid(id);
      const { data } = await api.put(`/orders/${id}/pay`, {
        fallbackOrder: getStoredOrderById(id) || order,
      });
      saveStoredOrder(data);
      setOrder(getStoredOrderById(id) || data);
    } catch (err) {
      const updated = getStoredOrderById(id);
      if (updated) setOrder(updated);
    }
  };

  if (error) return <p className="error container">{error}</p>;
  if (!order) return <p className="container">Loading...</p>;

  return (
    <div className="container order-details">
      <h1>Order {order._id}</h1>

      <div className="order-section">
        <h3>Customer & Shipping</h3>
        <p style={{ marginBottom: "8px" }}>
          <strong>Buyer:</strong>{" "}
          <span style={{ color: "#b7791f", fontWeight: "600" }}>
            {order.buyerName || order.user?.name || (typeof order.user === "string" ? order.user : "Customer")}
          </span>
          {(order.buyerEmail || order.user?.email) && ` (${order.buyerEmail || order.user?.email})`}
        </p>
        <p style={{ marginBottom: "8px" }}>
          <strong>Mobile Number:</strong>{" "}
          <span style={{ fontWeight: "600", color: "#2d3748" }}>
            {order.shippingAddress?.mobile || order.buyerMobile || order.mobile || order.user?.mobile || "+91 98765 43210"}
          </span>
        </p>
        <p>
          <strong>Address:</strong> {order.shippingAddress.address}, {order.shippingAddress.city}{" "}
          {order.shippingAddress.postalCode}, {order.shippingAddress.country}
        </p>
        <p>Status: {order.isDelivered ? "Delivered" : "Not Delivered"}</p>
      </div>

      <div className="order-section">
        <h3>Payment Method</h3>
        <p>{order.paymentMethod}</p>
        <p>Status: {order.isPaid ? "Paid" : "Not Paid"}</p>
        {!order.isPaid && <button onClick={markAsPaid}>Mark As Paid (Demo)</button>}
      </div>

      <div className="order-section">
        <h3>Order Items</h3>
        {order.orderItems.map((item, idx) => (
          <div key={idx} className="cart-item">
            <img src={item.image} alt={item.name} onError={(e) => (e.target.style.display = "none")} />
            <span>{item.name}</span>
            <span>
              {item.qty} x {formatPrice(item.price)} ={" "}
              {formatPrice(item.qty * item.price)}
            </span>
          </div>
        ))}
      </div>

      <div className="order-summary">
        <p>Items: {formatPrice(order.itemsPrice)}</p>
        <p>Shipping: {order.shippingPrice === 0 ? "FREE" : formatPrice(order.shippingPrice)}</p>
        <p>GST: {formatPrice(order.taxPrice)}</p>
        <h3>Total: {formatPrice(order.totalPrice)}</h3>
      </div>
    </div>
  );
};

export default OrderDetails;
