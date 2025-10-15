// src/pages/MedicineInventory.jsx
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import Field from "../components/Field";

const BASE_CLASSIFICATIONS = [
  "Antibiotics",
  "Antihistamine",
  "NSAID",
  "Herbal",
  "Multivitamins",
  "Proton Pump Inhibitor (PPI)",
  "Anti - hypertensive",
  "Anti - Diabetic",
  "Others",
];

export default function MedicineInventory({ flash }) {
  const [classification, setClassification] = useState("");
  const [customClassification, setCustomClassification] = useState("");
  const [medicineName, setMedicineName] = useState("");
  const [customMedicine, setCustomMedicine] = useState("");
  const [quantity, setQuantity] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [inventory, setInventory] = useState([]);
  const [busy, setBusy] = useState(false);

  // Catalog state (for medicine dropdown)
  const [catalog, setCatalog] = useState([]); // [{ classification, medicine_name }]
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Group catalog for quick lookups
  const groupedOptions = useMemo(() => {
    const map = {};
    for (const row of catalog) {
      if (!map[row.classification]) map[row.classification] = [];
      map[row.classification].push(row.medicine_name);
    }
    Object.keys(map).forEach((k) => map[k].sort((a, b) => a.localeCompare(b)));
    return map;
  }, [catalog]);

  // Loaders
  const loadCatalog = async () => {
    setLoadingCatalog(true);
    const { data, error } = await supabase
      .from("medicine_catalog")
      .select("classification, medicine_name")
      .order("classification", { ascending: true })
      .order("medicine_name", { ascending: true });

    if (error) {
      console.error("❌ Error loading catalog:", error);
      flash?.("Failed to load medicine catalog.", "error");
    } else {
      setCatalog(data || []);
    }
    setLoadingCatalog(false);
  };

  const loadInventory = async () => {
    const { data, error } = await supabase
      .from("medicine_inventory")
      .select("*")
      .order("id", { ascending: false });

    if (error) {
      console.error("❌ Error loading inventory:", error);
      flash?.("Failed to load inventory.", "error");
    } else {
      setInventory(data || []);
    }
  };

  useEffect(() => {
    loadCatalog();
    loadInventory();

    // realtime for inventory table
    const invCh = supabase
      .channel("realtime_inventory")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "medicine_inventory" },
        () => loadInventory()
      )
      .subscribe();

    // realtime for catalog table
    const catCh = supabase
      .channel("realtime_catalog")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "medicine_catalog" },
        () => loadCatalog()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(invCh);
      supabase.removeChannel(catCh);
    };
    // eslint-disable-next-line
  }, []);

  // Helpers
  const onClassificationChange = (val) => {
    setClassification(val);
    setCustomClassification("");
    setMedicineName("");
    setCustomMedicine("");
  };

  const effectiveClassification =
    classification === "Others" ? customClassification.trim() : classification;

  const medicinesForSelectedClass = useMemo(() => {
    return effectiveClassification ? groupedOptions[effectiveClassification] || [] : [];
  }, [effectiveClassification, groupedOptions]);

  // ========= LIVE VALIDATION =========
  // Build today's local YYYY-MM-DD (avoid UTC off-by-one)
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const qtyNum = Number(quantity);
  const qtyError =
    quantity === ""
      ? ""
      : !Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum <= 0
      ? "Quantity must be a positive whole number."
      : "";

  // Expiration date must be >= today (full date, not just year)
  const expError =
    !expirationDate
      ? ""
      : expirationDate < todayStr
      ? "Expiration date cannot be earlier than today."
      : "";

  const hasErrors = Boolean(qtyError || expError);

  // Submit with confirm, then inventory insert + catalog upsert
  const handleAddInventory = async (e) => {
    e.preventDefault();

    if (!effectiveClassification) return flash?.("Classification is required.", "error");

    const finalMedicine =
      medicineName === "Others" ? customMedicine.trim() : (medicineName || "").trim();

    if (!finalMedicine || !quantity || !expirationDate) {
      return flash?.("All fields are required.", "error");
    }

    if (!Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum <= 0) {
      return flash?.("Quantity must be a positive whole number.", "error");
    }

    if (expirationDate < todayStr) {
      return flash?.("Expiration date cannot be earlier than today.", "error");
    }

    const confirmMsg =
      `Please confirm:\n\n` +
      `Classification: ${effectiveClassification}\n` +
      `Medicine: ${finalMedicine}\n` +
      `Quantity: ${qtyNum}\n` +
      `Expiration: ${new Date(expirationDate).toLocaleDateString()}\n\n` +
      `Do you want to save this to the inventory?`;
    if (!window.confirm(confirmMsg)) {
      flash?.("Cancelled. No changes were saved.", "info");
      return;
    }

    setBusy(true);
    try {
      // 1) Save to inventory
      const { data, error } = await supabase
        .from("medicine_inventory")
        .insert([
          {
            classification: effectiveClassification,
            medicine_name: finalMedicine,
            quantity: qtyNum,
            expiration_date: expirationDate,
          },
        ])
        .select();

      if (error) throw error;

      // 2) Upsert into catalog so it appears next time
      await supabase
        .from("medicine_catalog")
        .upsert(
          [{ classification: effectiveClassification, medicine_name: finalMedicine }],
          { onConflict: "classification,medicine_name", ignoreDuplicates: false }
        );

      flash?.("Medicine added to inventory.", "success");
      setInventory((prev) => [...data, ...prev]);

      // Reset form
      setClassification("");
      setCustomClassification("");
      setMedicineName("");
      setCustomMedicine("");
      setQuantity("");
      setExpirationDate("");
    } catch (err) {
      console.error("❌ Insert error:", err);
      flash?.("Failed to add medicine to inventory.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
  <section className="max-w-4xl">
    <h3 className="mb-4 text-xl font-semibold text-[#e9772e]">
      Medicine Inventory Management
    </h3>

    {/* Card */}
    <form
      onSubmit={handleAddInventory}
      className="p-6 mb-8 bg-white rounded-2xl shadow ring-1 ring-[#f3b184]/60"
    >
      {/* STACKED (1 column) */}
      <div className="grid grid-cols-1 gap-4">
        {/* Classification */}
        <div>
          <label className="block mb-1 text-sm text-gray-700">
            Classification of Medicine *
          </label>
          <select
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f0a06b] border-[#f3b184]"
            value={classification}
            onChange={(e) => onClassificationChange(e.target.value)}
            required
            disabled={loadingCatalog}
          >
            <option value="">
              {loadingCatalog ? "Loading..." : "Select Classification"}
            </option>
            {BASE_CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {classification === "Others" && (
            <input
              className="w-full px-3 py-2 mt-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f0a06b] border-[#f3b184]"
              placeholder="Type classification (e.g., Antitubercular)"
              value={customClassification}
              onChange={(e) => setCustomClassification(e.target.value)}
              required
            />
          )}
        </div>

        {/* Medicine Name */}
        <div>
          <label className="block mb-1 text-sm text-gray-700">
            Search or Select Medicine *
          </label>
          <select
            className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f0a06b] border-[#f3b184]"
            value={medicineName}
            onChange={(e) => setMedicineName(e.target.value)}
            disabled={
              loadingCatalog ||
              (!classification
                ? true
                : classification === "Others" && !customClassification.trim())
            }
            required
          >
            <option value="">
              {!classification ? "Select classification first" : "Select Medicine"}
            </option>

            {medicinesForSelectedClass.map((med) => (
              <option key={med} value={med}>
                {med}
              </option>
            ))}

            {effectiveClassification && <option value="Others">Others</option>}
          </select>

          {medicineName === "Others" && (
            <input
              className="w-full px-3 py-2 mt-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f0a06b] border-[#f3b184]"
              placeholder="Type medicine name"
              value={customMedicine}
              onChange={(e) => setCustomMedicine(e.target.value)}
              required
            />
          )}
        </div>

        {/* Quantity */}
        <div>
          <label className="block mb-1 text-sm text-gray-700">Quantity *</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 border-[#f3b184] focus:ring-[#f0a06b] ${
              qtyError ? "!border-red-500 !focus:ring-red-500" : ""
            }`}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
            aria-invalid={qtyError ? "true" : "false"}
            aria-describedby={qtyError ? "qty-error" : undefined}
          />
          {qtyError && (
            <p
              id="qty-error"
              className="mt-1 text-xs text-red-600"
              role="alert"
              aria-live="polite"
            >
              {qtyError}
            </p>
          )}
        </div>

        {/* Expiration Date */}
        <div>
          <label className="block mb-1 text-sm text-gray-700">
            Expiration Date *
          </label>
          <input
            type="date"
            min={todayStr}
            className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 border-[#f3b184] focus:ring-[#f0a06b] ${
              expError ? "!border-red-500 !focus:ring-red-500" : ""
            }`}
            value={expirationDate}
            onChange={(e) => setExpirationDate(e.target.value)}
            required
            aria-invalid={expError ? "true" : "false"}
            aria-describedby={expError ? "exp-error" : undefined}
          />
          {expError && (
            <p
              id="exp-error"
              className="mt-1 text-xs text-red-600"
              role="alert"
              aria-live="polite"
            >
              {expError}
            </p>
          )}
        </div>
      </div>

      {/* Orange primary button */}
      <button
        disabled={busy || hasErrors}
        className="px-4 py-2 mt-5 text-white rounded-lg bg-[#e9772e] hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Adding..." : "Add to Inventory"}
      </button>
    </form>

    {/* Inventory table */}
    <div className="p-6 bg-white rounded-2xl shadow ring-1 ring-[#f3b184]/60">
      <h4 className="mb-4 font-semibold text-gray-800">Current Inventory</h4>
      <table className="w-full text-sm border border-[#f3b184]">
        <thead className="bg-[#fde6d3] text-gray-800">
          <tr>
            <th className="px-3 py-2 text-left border border-[#f3b184]">Classification</th>
            <th className="px-3 py-2 text-left border border-[#f3b184]">Medicine Name</th>
            <th className="px-3 py-2 text-left border border-[#f3b184]">Quantity</th>
            <th className="px-3 py-2 text-left border border-[#f3b184]">Expiration Date</th>
          </tr>
        </thead>
        <tbody>
          {inventory.length ? (
            inventory.map((item) => (
              <tr key={item.id} className="odd:bg-white even:bg-[#fff7f1]">
                <td className="px-3 py-2 border border-[#f3b184]">
                  {item.classification}
                </td>
                <td className="px-3 py-2 border border-[#f3b184]">
                  {item.medicine_name}
                </td>
                <td className="px-3 py-2 border border-[#f3b184]">{item.quantity}</td>
                <td className="px-3 py-2 border border-[#f3b184]">
                  {item.expiration_date
                    ? new Date(item.expiration_date).toLocaleDateString()
                    : ""}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="4" className="py-3 text-center text-gray-500">
                No medicines found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </section>
);

}
