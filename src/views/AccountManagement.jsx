// src/views/AccountManagement.jsx
import React, { useEffect, useState } from "react";
import bcrypt from "bcryptjs";
import { supabase } from "../lib/supabaseClient";
import Field from "../components/Field";
import Toast from "../components/Toast";

// theme
const ORANGE = "#e9772e";
const GREEN  = "#22c55e";   // buttons
const GREEN_RING = "#86efac"; // light focus ring

export default function AccountManagement({ flash }) {
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState("");
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadUsers = async () => {
      const { data, error } = await supabase
        .from("users")
        .select("id,surname,firstname,middle_initial,username,role")
        .order("surname", { ascending: true });

      if (!mounted) return;
      if (error) {
        console.error(error);
        flash?.("Failed to load users.", "error");
        return;
      }
      setUsers(data || []);
    };

    loadUsers();

    const chUsers = supabase
      .channel("users_realtime_admin")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "users" },
        loadUsers
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(chUsers);
    };
  }, [flash]);

  const fullname = (u) =>
    [u.firstname, u.middle_initial ? `${u.middle_initial}.` : "", u.surname]
      .filter(Boolean)
      .join(" ");

  const term = q.trim().toLowerCase();
  const filtered = term
    ? users.filter((u) =>
        `${fullname(u)} ${u.username} ${u.role}`.toLowerCase().includes(term)
      )
    : users;

  const doctors = filtered.filter((u) => u.role === "Doctor");
  const nurses = filtered.filter((u) => u.role === "Nurse");
  const bhws = filtered.filter((u) => u.role === "BHW");

  const docInCharge = doctors[0] || null;
  const nurseInCharge = nurses[0] || null;

  return (
    <section className="max-w-4xl">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xl font-semibold">Account Management</h3>
        <button
          className="px-3 py-1.5 rounded-lg text-white hover:opacity-90"
        style={{ backgroundColor: ORANGE }}
          onClick={() => setShowNew(true)}
        >
          + Add New Account
        </button>
      </div>

      <div className="mb-4">
        <div className="relative">
          <input
            className="w-full px-3 py-2 border rounded-lg pr-9"
            placeholder="Search..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <svg
            className="absolute right-2 top-2.5 h-5 w-5 opacity-60"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
              d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.3 6.3a7.5 7.5 0 0 0 10.35 10.35Z"
            />
          </svg>
        </div>
      </div>

      {/* Doctor-in-Charge */}
      <div className="mb-4">
        <div className="mb-1 text-xs text-gray-500">Doctor-in-Charge</div>
        <div className="px-3 py-2 bg-white border rounded-lg">
          {docInCharge ? (
            <div className="flex items-center justify-between">
              <div>{fullname(docInCharge)}</div>
            </div>
          ) : (
            <div className="text-gray-500">No doctor assigned.</div>
          )}
        </div>
      </div>

      {/* Nurse-in-Charge */}
      <div className="mb-4">
        <div className="mb-1 text-xs text-gray-500">Nurse-in-Charge</div>
        <div className="px-3 py-2 bg-white border rounded-lg">
          {nurseInCharge ? (
            <div className="flex items-center justify-between">
              <div>{fullname(nurseInCharge)}</div>
            </div>
          ) : (
            <div className="text-gray-500">No nurse assigned.</div>
          )}
        </div>
      </div>

      {/* Barangay Health Workers */}
      <div className="mb-2 text-xs text-gray-500">Barangay Health Workers</div>
      <div className="bg-white border divide-y rounded-lg">
        {bhws.length ? (
          bhws.map((u) => (
            <div key={u.id} className="flex items-center justify-between px-3 py-2">
              <div>{fullname(u)}</div>
            </div>
          ))
        ) : (
          <div className="px-3 py-6 text-center text-gray-500">
            {term ? "No matching BHW found." : "No BHW registered yet."}
          </div>
        )}
      </div>

      {showNew && (
        <NewAccountModal
          onClose={() => setShowNew(false)}
          onSaved={() => setShowNew(false)}
          flash={flash}
        />
      )}
    </section>
  );
}

/* -------- Modal to create a user (Doctor/Nurse/BHW) -------- */
function NewAccountModal({ onClose, onSaved, flash }) {
  const [surname, setSurname] = useState("");
  const [firstname, setFirstname] = useState("");
  const [middleInitial, setMiddleInitial] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("BHW");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  // show/hide toggles
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const flashLocal = (msg, type = "info", ms = 3500) => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), ms);
  };

  const createUser = async (e) => {
    e.preventDefault();

    if (!surname.trim() || !firstname.trim())
      return flashLocal("Surname and First name are required.", "error");
    if (!email.trim() || !username.trim())
      return flashLocal("Email and Username are required.", "error");
    if (password.length < 8)
      return flashLocal("Password must be at least 8 characters.", "error");
    if (password !== confirmPassword)
      return flashLocal("Passwords do not match.", "error");
    if (!["Doctor", "Nurse", "BHW"].includes(role))
      return flashLocal("Role must be Doctor, Nurse, or BHW.", "error");

    try {
      setBusy(true);

      const { error: fnErr } = await supabase.functions.invoke(
        "mirror_user_to_auth",
        {
          body: {
            email: email.trim(),
            password,
            username: username.trim(),
            role,
            firstname: firstname.trim(),
            surname: surname.trim(),
          },
        }
      );
      if (fnErr) throw fnErr;

      const password_hash = await bcrypt.hash(password, 12);
      const { error: insertErr } = await supabase.from("users").insert({
        surname: surname.trim(),
        firstname: firstname.trim(),
        middle_initial: middleInitial.trim() || null,
        email: email.trim(),
        username: username.trim(),
        password_hash,
        role,
      });
      if (insertErr) throw insertErr;

      flash?.("User created successfully.", "success");
      onSaved?.();
    } catch (err) {
      console.error(err);
      const msg =
        (typeof err?.message === "string" && err.message) ||
        "Failed to create user.";
      if (/unique|duplicate/i.test(msg)) {
        return flashLocal("Email or Username already exists.", "error");
      }
      flashLocal(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-xl p-6 bg-white shadow-lg rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <h4
            className="text-lg font-semibold"
            style={{ color: ORANGE }}   // title in orange
          >
            Add New Account
          </h4>
          <button onClick={onClose} className="text-gray-500 hover:text-black">
            ✕
          </button>
        </div>

        {/* form with green accents */}
        <form onSubmit={createUser} className="space-y-4" autoComplete="off">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field
              label="Surname"
              value={surname}
              setValue={setSurname}
              required
              inputClass="border"
              styleInput={{ borderColor: GREEN }}
              styleWrapper={{}}
            />
            <Field
              label="First name"
              value={firstname}
              setValue={setFirstname}
              required
              inputClass="border"
              styleInput={{ borderColor: GREEN }}
            />
            <Field
              label="Middle initial"
              value={middleInitial}
              setValue={setMiddleInitial}
              maxLength={1}
              inputClass="border"
              styleInput={{ borderColor: GREEN }}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Email"
              type="email"
              value={email}
              setValue={setEmail}
              required
              preventAutofill
              inputClass="border"
              styleInput={{ borderColor: GREEN }}
            />
            <Field
              label="Username"
              value={username}
              setValue={setUsername}
              required
              preventAutofill
              inputClass="border"
              styleInput={{ borderColor: GREEN }}
            />
          </div>

          {/* Passwords */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block mb-1 text-sm">Password</label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2 pr-10 border rounded-lg focus:outline-none focus:ring-2"
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  aria-label={showPwd ? "Hide password" : "Show password"}
                  className="absolute p-1 -translate-y-1/2 rounded right-2 top-1/2 hover:bg-gray-100"
                >
                  {showPwd ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.584 10.587A3 3 0 0112 9c1.657 0 3 1.343 3 3 0 .417-.085.813-.239 1.173M9.88 9.88C9.336 10.424 9 11.172 9 12a3 3 0 004.829 2.121M6.343 6.343C4.78 7.59 3.6 9.23 3 12c1.5 6 9 6 9 6 2.003 0 3.73-.49 5.157-1.343M17.657 17.657C19.22 16.41 20.4 14.77 21 12c-1.5-6-9-6-9-6-.86 0-1.671.083-2.438.24" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" strokeWidth="1.5" />
                    </svg>
                  )}
                </button>
              </div>
              <div className="mt-1 text-xs text-gray-500">At least 8 characters.</div>
            </div>

            <div>
              <label className="block mb-1 text-sm">Confirm Password</label>
              <div className="relative">
                <input
                  className="w-full px-3 py-2 pr-10 border rounded-lg focus:outline-none focus:ring-2"
                  type={showConfirmPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((s) => !s)}
                  aria-label={showConfirmPwd ? "Hide confirm password" : "Show confirm password"}
                  className="absolute p-1 -translate-y-1/2 rounded right-2 top-1/2 hover:bg-gray-100"
                >
                  {showConfirmPwd ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.584 10.587A3 3 0 0112 9c1.657 0 3 1.343 3 3 0 .417-.085.813-.239 1.173M9.88 9.88C9.336 10.424 9 11.172 9 12a3 3 0 004.829 2.121M6.343 6.343C4.78 7.59 3.6 9.23 3 12c1.5 6 9 6 9 6 2.003 0 3.73-.49 5.157-1.343M17.657 17.657C19.22 16.41 20.4 14.77 21 12c-1.5-6-9-6-9-6-.86 0-1.671.083-2.438.24" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" strokeWidth="1.5" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block mb-1 text-sm">Register as</label>
            <select
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="BHW">BHW</option>
              <option value="Nurse">Nurse</option>
              <option value="Doctor">Doctor</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-white rounded-lg"
              style={{ backgroundColor: ORANGE }}
            >
              Cancel
            </button>
            <button
              disabled={busy}
              className="px-4 py-2 text-white rounded-lg disabled:opacity-50"
             style={{ backgroundColor: ORANGE }}
            >
              {busy ? "Saving..." : "Create Account"}
            </button>
          </div>

          <Toast toast={toast} />
        </form>
      </div>
    </div>
  );
}
