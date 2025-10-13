// src/views/AccountManagement.jsx
import React, { useEffect, useState } from "react";
import bcrypt from "bcryptjs";
import { supabase } from "../lib/supabaseClient";
import Field from "../components/Field";
import Toast from "../components/Toast";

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

    // initial load
    loadUsers();

    // realtime on `users` only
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
          className="px-3 py-1.5 rounded-lg bg-black text-white hover:opacity-90"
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

      // 1) Auth user + profiles via Edge Function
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

      // 2) (legacy) also insert to public.users so the list works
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
          <h4 className="text-lg font-semibold">Add New Account</h4>
          <button onClick={onClose} className="text-gray-500 hover:text-black">
            ✕
          </button>
        </div>
        <form onSubmit={createUser} className="space-y-4" autoComplete="off">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Surname" value={surname} setValue={setSurname} required />
            <Field label="First name" value={firstname} setValue={setFirstname} required />
            <Field label="Middle initial" value={middleInitial} setValue={setMiddleInitial} maxLength={1} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Email" type="email" value={email} setValue={setEmail} required preventAutofill />
            <Field label="Username" value={username} setValue={setUsername} required preventAutofill />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Password" type="password" value={password} setValue={setPassword} required preventAutofill />
            <Field label="Confirm Password" type="password" value={confirmPassword} setValue={setConfirmPassword} required preventAutofill />
          </div>

          <div>
            <label className="block mb-1 text-sm">Register as</label>
            <select
              className="w-full px-3 py-2 border rounded-lg"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="BHW">BHW</option>
              <option value="Nurse">Nurse</option>
              <option value="Doctor">Doctor</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-2 border rounded-lg">
              Cancel
            </button>
            <button disabled={busy} className="px-4 py-2 text-white bg-black rounded-lg disabled:opacity-50">
              {busy ? "Saving..." : "Create Account"}
            </button>
          </div>
          <Toast toast={toast} />
        </form>
      </div>
    </div>
  );
}
