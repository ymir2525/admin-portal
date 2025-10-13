// src/views/PatientRecords.jsx
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function PatientRecords() {
  const [patients, setPatients] = useState([]);
  const [doctorName, setDoctorName] = useState("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  // Load all patients from public.patients
  const loadPatients = async () => {
    try {
      setErr("");
      const { data } = await supabase
        .from("patients")
        .select("id, family_number, surname, first_name, middle_name, created_at")
        .order("created_at", { ascending: false })
        .throwOnError(); // ← surface RLS/permission errors

      setPatients(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("❌ Failed to load patients:", e);
      setErr(e.message || "Failed to load patients");
      setPatients([]);
    }
  };

  // Optional “Doctor-in-Charge”; ignore errors entirely
  const loadDoctorInCharge = async () => {
    try {
      const { data } = await supabase
        .from("users")
        .select("surname, firstname, middle_initial, role")
        .eq("role", "Doctor")
        .order("surname", { ascending: true })
        .limit(1)
        .maybeSingle()
        .throwOnError();

      if (!data) { setDoctorName(""); return; }
      const name = [data.firstname, data.middle_initial ? `${data.middle_initial}.` : "", data.surname]
        .filter(Boolean)
        .join(" ");
      setDoctorName(name);
    } catch {
      // If RLS blocks the users table, just leave it blank
      setDoctorName("");
    }
  };

  useEffect(() => {
    loadPatients();
    loadDoctorInCharge();

    // Realtime updates (optional)
    const chPatients = supabase
      .channel("patients_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "patients" }, loadPatients)
      .subscribe();

    const chUsers = supabase
      .channel("doctor_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "users" }, loadDoctorInCharge)
      .subscribe();

    return () => {
      supabase.removeChannel(chPatients);
      supabase.removeChannel(chUsers);
    };
  }, []); // mount only

  const term = q.trim().toLowerCase();
  const rows = useMemo(() => {
    if (!term) return patients;
    return patients.filter((p) => {
      const name = [p.first_name, p.middle_name || "", p.surname].join(" ").toLowerCase();
      const fam = (p.family_number || "").toLowerCase();
      const doc = (doctorName || "").toLowerCase();
      return name.includes(term) || fam.includes(term) || doc.includes(term);
    });
  }, [patients, term, doctorName]);

  const fullName = (p) =>
    [p.first_name, p.middle_name ? `${p.middle_name}` : "", p.surname].filter(Boolean).join(" ");

  return (
    <section className="max-w-5xl">
      <h3 className="mb-2 text-sm font-semibold text-gray-700">Patient Records</h3>

      <div className="mb-3">
        <div className="relative">
          <input
            className="w-full px-3 py-2 border rounded pr-9"
            placeholder="Search by name, family number, or doctor..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <svg
            className="absolute right-2 top-2.5 h-5 w-5 opacity-60"
            xmlns="http://www.w3.org/2000/svg"
            fill="none" viewBox="0 0 24 24" stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
              d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.3 6.3a7.5 7.5 0 0 0 10.35 10.35Z"/>
          </svg>
        </div>
        {err && <div className="px-2 py-1 mt-2 text-xs text-red-600 border border-red-200 rounded bg-red-50">{err}</div>}
      </div>

      <div className="p-2 bg-white border rounded">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-100">
            <tr>
              <th className="border px-3 py-2 text-left w-[180px]">Family Number</th>
              <th className="px-3 py-2 text-left border">Name</th>
              <th className="border px-3 py-2 text-left w-[220px]">Doctor-in-Charge</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 border">{p.family_number || "—"}</td>
                  <td className="px-3 py-2 border">{fullName(p)}</td>
                  <td className="px-3 py-2 border">{doctorName || "—"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-gray-500 border">
                  No patients found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
