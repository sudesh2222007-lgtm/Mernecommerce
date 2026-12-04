import { createContext, useContext, useState, useEffect } from "react";
import api from "../api/axios";
import {
  syncOrdersToBackend,
  syncSellerProductsToBackend,
} from "../utils/persistentStore";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [userInfo, setUserInfo] = useState(() => {
    try {
      const stored = localStorage.getItem("userInfo");
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  });

  const [savedAccounts, setSavedAccounts] = useState(() => {
    try {
      const stored = localStorage.getItem("norra_accounts");
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  const saveAccountLocally = (userRecord, rawPassword = "") => {
    try {
      const existing = JSON.parse(localStorage.getItem("norra_accounts") || "[]");
      const cleanEmail = (userRecord.email || "").toLowerCase().trim();
      const updated = existing.filter((u) => (u.email || "").toLowerCase().trim() !== cleanEmail);
      const newEntry = {
        _id: userRecord._id,
        name: userRecord.name,
        email: cleanEmail,
        isAdmin: !!userRecord.isAdmin,
        isSeller: !!userRecord.isSeller,
        storeName: userRecord.storeName || "",
        password: rawPassword || userRecord.password || "",
        token: userRecord.token,
      };
      updated.unshift(newEntry);
      localStorage.setItem("norra_accounts", JSON.stringify(updated.slice(0, 10)));
      setSavedAccounts(updated.slice(0, 10));
    } catch (e) {}
  };

  // On mount: sync known accounts (and stored orders/products if logged in) to serverless backend
  useEffect(() => {
    try {
      const accounts = JSON.parse(localStorage.getItem("norra_accounts") || "[]");
      if (accounts.length > 0) {
        api.post("/auth/sync", { users: accounts }).catch(() => {});
      }
      const currentRaw = localStorage.getItem("userInfo");
      if (currentRaw) {
        const current = JSON.parse(currentRaw);
        if (current && current.token) {
          syncOrdersToBackend();
          if (current.isSeller || current.isAdmin) {
            syncSellerProductsToBackend();
          }
        }
      }
    } catch (e) {}
  }, []);

  const login = async (email, password) => {
    const cleanEmail = email.toLowerCase().trim();
    const localMatch = savedAccounts.find(
      (a) => (a.email || "").toLowerCase().trim() === cleanEmail
    );

    try {
      // 1. Try standard login request
      const { data } = await api.post("/auth/login", {
        email: cleanEmail,
        password,
        fallbackUser: localMatch ? { ...localMatch, password } : undefined,
      });

      localStorage.setItem("userInfo", JSON.stringify(data));
      setUserInfo(data);
      saveAccountLocally(data, password);
      return data;
    } catch (err) {
      // 2. If backend serverless container restart lost the session, check local registered cache
      if (localMatch && (!localMatch.password || localMatch.password === password)) {
        try {
          // Re-register in background to heal backend state (preserving original _id)
          const { data: healed } = await api.post("/auth/register", {
            _id: localMatch._id,
            name: localMatch.name,
            email: cleanEmail,
            password,
            isSeller: localMatch.isSeller,
            storeName: localMatch.storeName,
          });
          localStorage.setItem("userInfo", JSON.stringify(healed));
          setUserInfo(healed);
          saveAccountLocally(healed, password);
          return healed;
        } catch (healErr) {
          // If register says user exists or network down, use local authenticated data
          const selfData = {
            _id: localMatch._id || "usr_" + Date.now(),
            name: localMatch.name,
            email: cleanEmail,
            isAdmin: localMatch.isAdmin,
            isSeller: localMatch.isSeller,
            storeName: localMatch.storeName,
            token: localMatch.token,
          };
          localStorage.setItem("userInfo", JSON.stringify(selfData));
          setUserInfo(selfData);
          return selfData;
        }
      }
      throw err;
    }
  };

  const register = async (name, email, password, isSeller = false, storeName = "") => {
    const { data } = await api.post("/auth/register", {
      name,
      email: email.toLowerCase().trim(),
      password,
      isSeller,
      storeName,
    });
    localStorage.setItem("userInfo", JSON.stringify(data));
    setUserInfo(data);
    saveAccountLocally(data, password);
    return data;
  };

  const logout = () => {
    localStorage.removeItem("userInfo");
    setUserInfo(null);
  };

  return (
    <AuthContext.Provider value={{ userInfo, savedAccounts, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
