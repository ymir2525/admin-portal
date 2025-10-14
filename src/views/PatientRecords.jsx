// src/views/PatientRecords.jsx
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function PatientRecords() {
  const [err, setErr] = useState("");

  // families table view
  const [families, setFamilies] = useState([]); // [{ family_number, surname }]
  const [doctorName, setDoctorName] = useState("");

  // search
  const [q, setQ] = useState("");

  // modal with members of a selected family
  const [showModal, setShowModal] = useState(false);
  const [selectedFamNo, setSelectedFamNo] = useState("");
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // ---------------------------------------------------
  // Load families: group patients by family_number
  // ---------------------------------------------------
  const loadFamilies = async () => {
    try {
      setErr("");
      // fetch minimal columns; order helps stable grouping
      const { data } = await supabase
        .from("patients")
        .select("id, family_number, surname")
        .order("family_number", { ascending: true })
        .throwOnError();

      // group to unique families; pick the first surname for display
      const map = new Map();
      (data || []).forEach((p) => {
        const fam = p.family_number || "—";
        if (!map.has(fam)) map.set(fam, { family_number: fam, surname: p.surname || "—" });
      });
      setFamilies(Array.from(map.values()));
    } catch (e) {
      console.error("❌ Failed to load families:", e);
      setErr(e.message || "Failed to load families");
      setFamilies([]);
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
      setDoctorName("");
    }
  };

  // open modal & load all members for a family_number
  const openFamily = async (familyNumber) => {
    setSelectedFamNo(familyNumber);
    setShowModal(true);
    setLoadingMembers(true);
    try {
      const { data } = await supabase
        .from("patients")
        .select("id, family_number, surname, first_name, middle_name, created_at")
        .eq("family_number", familyNumber)
        .order("surname", { ascending: true })
        .order("first_name", { ascending: true })
        .throwOnError();

      setMembers(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("❌ Failed to load family members:", e);
      setMembers([]);
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    loadFamilies();
    loadDoctorInCharge();

    // realtime: refresh when patients/users change
    const chPatients = supabase
      .channel("patients_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "patients" }, loadFamilies)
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

  // ------- SEARCH (family_number, surname, or doctor) -------
  const term = q.trim().toLowerCase();
  const filteredFamilies = useMemo(() => {
    if (!term) return families;
    return families.filter((f) => {
      const fam = (f.family_number || "").toLowerCase();
      const sur = (f.surname || "").toLowerCase();
      const doc = (doctorName || "").toLowerCase();
      return fam.includes(term) || sur.includes(term) || (doc && doc.includes(term));
    });
  }, [families, doctorName, term]);

  return (
    <section className="max-w-5xl">
      <h3 className="mb-2 text-sm font-semibold text-gray-700">Patient Records</h3>

      {/* Search */}
      <div className="mb-3">
        <div className="relative">
          <input
            className="w-full px-3 py-2 border rounded pr-9"
            placeholder="Search by family number, surname, or doctor…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <svg
            className="absolute right-2 top-2.5 h-5 w-5 opacity-60 pointer-events-none"
            xmlns="http://www.w3.org/2000/svg"
            fill="none" viewBox="0 0 24 24" stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
              d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.3 6.3a7.5 7.5 0 0 0 10.35 10.35Z"/>
          </svg>
        </div>

        {err && (
          <div className="px-2 py-1 mt-2 text-xs text-red-600 border border-red-200 rounded bg-red-50">
            {err}
          </div>
        )}
      </div>

      <div className="p-2 bg-white border rounded">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-100">
            <tr>
              <th className="border px-3 py-2 text-left w-[180px]">Family Number</th>
              <th className="px-3 py-2 text-left border">Surname</th>
              <th className="border px-3 py-2 text-left w-[220px]">Doctor-in-Charge</th>
            </tr>
          </thead>
          <tbody>
            {filteredFamilies.length ? (
              filteredFamilies.map((f) => (
                <tr
                  key={f.family_number}
                  className="cursor-pointer hover:bg-gray-50"
                  onClick={() => openFamily(f.family_number)}
                  title="View family members"
                >
                  <td className="px-3 py-2 border">{f.family_number}</td>
                  <td className="px-3 py-2 border">{f.surname}</td>
                  <td className="px-3 py-2 border">{doctorName || "—"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-gray-500 border">
                  No families found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: family members */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-2xl p-5 bg-white shadow-lg rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-lg font-semibold">
                Family {selectedFamNo} — Members
              </h4>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 rounded hover:bg-gray-100"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="border rounded">
              <table className="w-full text-sm border-collapse">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-3 py-2 text-left border">Name</th>
                    <th className="border px-3 py-2 text-left w-[180px]">Created</th>
                    <th className="border px-3 py-2 text-left w-[120px]">Patient ID</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingMembers ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-gray-500 border">
                        Loading…
                      </td>
                    </tr>
                  ) : members.length ? (
                    members.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 border">
                          {[m.first_name, m.middle_name, m.surname].filter(Boolean).join(" ")}
                        </td>
                        <td className="px-3 py-2 border">
                          {m.created_at ? new Date(m.created_at).toLocaleDateString() : "—"}
                        </td>
                        <td className="px-3 py-2 truncate border">{m.id}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-gray-500 border">
                        No members in this family.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 text-right">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
