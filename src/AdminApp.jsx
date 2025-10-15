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

// Brand colors
const ORANGE = "#e9772e";   // primary
const PEACH  = "#f3b184";   // borders/accents
const PEACH_BG = "#fde6d3"; // light background
const PANEL_BG = "#fff7f1"; // sidebar bg

export default function AdminApp() {
  const [session, setSession] = useState(null);
  const [view, setView] = useState("Account Management");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Hard rule: DO NOT auto-login on reload. Nuke any stored session on mount.
  useEffect(() => {
    try {
      sessionStorage.removeItem(LOCAL_KEY);
      localStorage.removeItem(LOCAL_KEY); // kill any lingering old copy too
    } catch {}
  }, []);

  // If you ever want to allow auto-login again, re-enable a loader like:
  // useEffect(() => {
  //   const raw = sessionStorage.getItem(LOCAL_KEY);
  //   if (!raw) return;
  //   try { setSession(JSON.parse(raw)); } catch {}
  // }, []);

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

      // Clear the fields so they don't linger after login/logout cycles
      setLoginUsername("");
      setLoginPassword("");
      setShowLoginPwd(false);
    } catch (err) {
      console.error(err);
      flash(err.message || "Login failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(LOCAL_KEY);
      localStorage.removeItem(LOCAL_KEY); // extra safety
    } catch {}
    setSession(null);
    // Also clear login inputs/toggle so nothing shows after logout
    setLoginUsername("");
    setLoginPassword("");
    setShowLoginPwd(false);
    flash("Logged out.", "success");
  };

  // LOGIN VIEW
  if (!session) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6" style={{ backgroundColor: PEACH_BG }}>
        <div className="w-full max-w-md p-8 bg-white shadow rounded-2xl ring-1" style={{ borderColor: PEACH }}>
          <h1 className="mb-6 text-2xl font-semibold text-center" style={{ color: ORANGE }}>
            Admin Login
          </h1>

          <form onSubmit={handleLogin} className="space-y-4" autoComplete="off" name="noAutoFillForm">
            {/* anti-autofill */}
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

            <div>
              <label className="block mb-1 text-sm">Password</label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2 pr-10 border rounded-lg focus:outline-none focus:ring-2"
                  style={{ borderColor: PEACH }}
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
                    // eye-off
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.584 10.587A3 3 0 0112 9c1.657 0 3 1.343 3 3 0 .417-.085.813-.239 1.173M9.88 9.88C9.336 10.424 9 11.172 9 12a3 3 0 004.829 2.121M6.343 6.343C4.78 7.59 3.6 9.23 3 12c1.5 6 9 6 9 6 2.003 0 3.73-.49 5.157-1.343M17.657 17.657C19.22 16.41 20.4 14.77 21 12c-1.5-6-9-6-9-6-.86 0-1.671.083-2.438.24" />
                    </svg>
                  ) : (
                    // eye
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
              className="w-full py-2 text-white rounded-lg hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: ORANGE }}
            >
              {busy ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <Toast toast={toast} className="mt-4" />
        </div>
      </div>
    );
  }

  // DASHBOARD VIEW
  const navItems = ["Account Management", "Patient Records", "Data Analytics", "Medicine Inventory"];

  return (
    // FULL HEIGHT app
    <div className="flex flex-col h-screen" style={{ backgroundColor: PEACH_BG }}>
      {/* Top bar */}
      <header className="w-full px-6 py-3 text-white shrink-0" style={{ backgroundColor: ORANGE }}>
        <div className="flex items-center justify-between">
          <div className="font-semibold">Caybiga Health Center</div>
          <button
            onClick={handleLogout}
            className="px-3 py-1 text-sm rounded-md hover:opacity-90"
            style={{ backgroundColor: "rgba(255,255,255,0.15)" }}
          >
            Log Out
          </button>
        </div>
      </header>

      {/* Row that consumes the rest of the viewport height */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar — ALWAYS full height */}
        <aside
          className="self-stretch w-64 h-full p-4 overflow-y-auto border-r"
          style={{ backgroundColor: PANEL_BG, borderColor: PEACH }}
        >
          <h2 className="mb-4 font-semibold" style={{ color: ORANGE }}>
            Admin Dashboard
          </h2>

          <nav className="space-y-2">
            {navItems.map((item) => {
              const active = view === item;
              return (
                <button
                  key={item}
                  onClick={() => setView(item)}
                  className="w-full px-3 py-2 text-left transition border rounded-lg"
                  style={{
                    backgroundColor: active ? ORANGE : "#ffffff",
                    color: active ? "#ffffff" : "#1f2937",
                    borderColor: active ? ORANGE : PEACH,
                  }}
                >
                  {item}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main content area */}
        <main className="flex-1 p-6 overflow-y-auto">
          {view === "Account Management" && <AccountManagement flash={flash} />}
          {view === "Patient Records" && <PatientRecords />}
          {view === "Data Analytics" && <DataAnalytics />}
          {view === "Medicine Inventory" && <MedicineInventory flash={flash} />}

          <Toast toast={toast} className="mt-4" />
        </main>
      </div>
    </div>
  );
}
