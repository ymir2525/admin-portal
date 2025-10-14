// src/AdminApp.jsx
import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import Field from "./components/Field";
import Toast from "./components/Toast";

import AccountManagement from "./views/AccountManagement";
import PatientRecords from "./views/PatientRecords";
import DataAnalytics from "./views/DataAnalytics";
import MedicineInventory from "./views/MedicineInventory";

const LOCAL_KEY = "admin_session";

export default function AdminApp() {
  const [session, setSession] = useState(null);
  const [view, setView] = useState("Account Management");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false); // NEW: toggle

  // (Optional) one-time migration: move any old localStorage value to sessionStorage, then clear it
  useEffect(() => {
    const old = localStorage.getItem(LOCAL_KEY);
    if (old && !sessionStorage.getItem(LOCAL_KEY)) {
      sessionStorage.setItem(LOCAL_KEY, old);
      localStorage.removeItem(LOCAL_KEY);
    }
  }, []);

  // Load session from sessionStorage (clears when tab/browser closes)
  useEffect(() => {
    const raw = sessionStorage.getItem(LOCAL_KEY);
    if (raw) {
      try {
        setSession(JSON.parse(raw));
      } catch {}
    }
  }, []);

  const flash = (msg, type = "info", ms = 3500) => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), ms);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("admin_login_username", {
        p_username: loginUsername.trim(),
        p_password: loginPassword,
      });
      if (error) throw error;
      if (!data?.length) throw new Error("Invalid username or password.");

      const admin = { id: data[0].admin_id, email: data[0].username };
      sessionStorage.setItem(LOCAL_KEY, JSON.stringify(admin));
      setSession(admin);
      flash("Logged in successfully.", "success");
    } catch (err) {
      console.error(err);
      flash(err.message || "Login failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(LOCAL_KEY);
    setSession(null);
    flash("Logged out.", "success");
  };

  // LOGIN VIEW
  if (!session) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6 bg-gray-50">
        <div className="w-full max-w-md p-8 bg-white shadow rounded-2xl">
          <h1 className="mb-6 text-2xl font-semibold text-center">Admin Login</h1>

          <form onSubmit={handleLogin} className="space-y-4" autoComplete="off" name="noAutoFillForm">
            {/* Anti-autofill dummies */}
            <input type="text" style={{ display: "none" }} name="fakeusernameremembered" autoComplete="off" />
            <input type="password" style={{ display: "none" }} name="fakepasswordremembered" autoComplete="new-password" />

            <Field
              label="Username"
              type="text"
              value={loginUsername}
              setValue={setLoginUsername}
              required
              autoComplete="off"
              name="noUsername"
              preventAutofill
            />

            {/* Password with show/hide toggle */}
            <div>
              <label className="block mb-1 text-sm">Password</label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2 pr-10 border rounded-lg"
                  type={showLoginPwd ? "text" : "password"}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  name="noPassword"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPwd((s) => !s)}
                  aria-label={showLoginPwd ? "Hide password" : "Show password"}
                  className="absolute p-1 -translate-y-1/2 rounded right-2 top-1/2 hover:bg-gray-100"
                >
                  {showLoginPwd ? (
                    // Eye-off icon
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.584 10.587A3 3 0 0112 9c1.657 0 3 1.343 3 3 0 .417-.085.813-.239 1.173M9.88 9.88C9.336 10.424 9 11.172 9 12a3 3 0 004.829 2.121M6.343 6.343C4.78 7.59 3.6 9.23 3 12c1.5 6 9 6 9 6 2.003 0 3.73-.49 5.157-1.343M17.657 17.657C19.22 16.41 20.4 14.77 21 12c-1.5-6-9-6-9-6-.86 0-1.671.083-2.438.24" />
                    </svg>
                  ) : (
                    // Eye icon
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" strokeWidth="1.5" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              disabled={busy}
              className="w-full py-2 text-white bg-black rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <Toast toast={toast} className="mt-4" />
        </div>
      </div>
    );
  }

  // DASHBOARD VIEW (just switches views)
  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="w-64 p-4 bg-white border-r">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-semibold">Admin Dashboard</h2>
          <button onClick={handleLogout} className="px-2 py-1 text-xs border rounded hover:bg-gray-100">
            Logout
          </button>
        </div>
        <nav className="space-y-2">
          {["Account Management", "Patient Records", "Data Analytics", "Medicine Inventory"].map((item) => (
            <button
              key={item}
              onClick={() => setView(item)}
              className={`w-full text-left px-3 py-2 rounded-lg ${
                view === item ? "bg-black text-white" : "hover:bg-gray-100 text-gray-800"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-6">
        {view === "Account Management" && <AccountManagement flash={flash} />}
        {view === "Patient Records" && <PatientRecords />}
        {view === "Data Analytics" && <DataAnalytics />}
        {view === "Medicine Inventory" && <MedicineInventory flash={flash} />}
        <Toast toast={toast} className="mt-4" />
      </main>
    </div>
  );
}
