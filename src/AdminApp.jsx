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

  useEffect(() => {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      try { setSession(JSON.parse(raw)); } catch {}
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
      localStorage.setItem(LOCAL_KEY, JSON.stringify(admin));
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
    localStorage.removeItem(LOCAL_KEY);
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
            <Field
              label="Password"
              type="password"
              value={loginPassword}
              setValue={setLoginPassword}
              required
              autoComplete="new-password"
              name="noPassword"
              preventAutofill
            />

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
