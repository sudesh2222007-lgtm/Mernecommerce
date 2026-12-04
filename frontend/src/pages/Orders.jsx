import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Store, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import { formatPrice } from "../utils/format";
import { mergeMyOrders, syncOrdersToBackend } from "../utils/persistentStore";

const Orders = () => {
  const { userInfo } = useAuth();
  const [orders, setOrders] = useState(() => mergeMyOrders([], userInfo));
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        await syncOrdersToBackend();
        const { data } = await api.get("/orders/myorders");
        setOrders(mergeMyOrders(data, userInfo));
        setError("");
      } catch (err) {
        const local = mergeMyOrders([], userInfo);
        if (local.length > 0) {
          setOrders(local);
        } else {
          setError(err.response?.data?.message || "Could not load orders");
        }
      }
    };
    fetchOrders();
  }, [userInfo]);

  return (
    <div className="container">
      <h1>My Orders</h1>
      {userInfo && (userInfo.isSeller || userInfo.isAdmin) && (
        <div style={{
          background: "linear-gradient(135deg, rgba(217, 119, 6, 0.08) 0%, rgba(217, 119, 6, 0.03) 100%)",
          border: "1px solid rgba(217, 119, 6, 0.25)",
          borderRadius: "12px",
          padding: "14px 18px",
          marginBottom: "20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Store size={20} className="text-gold" />
            <div>
              <strong style={{ display: "block", color: "var(--text)", fontSize: "0.95rem" }}>
                Looking for customer orders placed for your boutique products?
              </strong>
              <span className="hint" style={{ fontSize: "0.85rem" }}>
                This page lists your personal shopping purchases. Manage customer sales in Seller Studio.
              </span>
            </div>
          </div>
          <Link to="/seller/orders" className="btn-pill" style={{ fontSize: "0.85rem", padding: "6px 14px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            Go to Seller Orders <ArrowRight size={14} />
          </Link>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {orders.length === 0 ? (
        <p>You have no orders yet.</p>
      ) : (
        <div className="responsive-table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Date</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Delivered</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order._id}>
                  <td>{order._id}</td>
                  <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                  <td>{formatPrice(order.totalPrice)}</td>
                  <td>{order.isPaid ? "✅" : "❌"}</td>
                  <td>{order.isDelivered ? "✅" : "❌"}</td>
                  <td>
                    <Link to={`/orders/${order._id}`}>Details</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      )}
    </div>
  );
};

export default Orders;
