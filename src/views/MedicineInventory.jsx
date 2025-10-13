import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import Field from "../components/Field";

export default function MedicineInventory({ flash }) {
  const [classification, setClassification] = useState("");
  const [medicineName, setMedicineName] = useState("");
  const [customMedicine, setCustomMedicine] = useState("");
  const [quantity, setQuantity] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [inventory, setInventory] = useState([]);
  const [busy, setBusy] = useState(false);

  const medicineOptions = {
    Antibiotics: ["Amoxicillin", "Doxycycline", "Azithromycin", "Cloxacillin", "Ciprofloxacin"],
    Antihistamine: ["Cetirizine", "Chlorphenamine maleate", "Betahistine"],
    "Proton Pump Inhibitor": ["Omeprazole"],
    NSAID: ["Celecoxib", "Mefenamic", "Diclofenac"],
    Paracetamol: ["Paracetamol"],
    Herbal: ["Oregano", "Lagundi"],
    "Anti Hypertensives": ["Losartan", "Amlodipine"],
    "Anti Diabetic": ["Metformin", "Gliclaside"],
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
    loadInventory();

    const channel = supabase
      .channel("realtime_inventory")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "medicine_inventory" },
        () => loadInventory()
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []); // eslint-disable-line

  const handleAdd = async (e) => {
    e.preventDefault();
    const finalMedicineName =
      medicineName === "Others" ? customMedicine.trim() : medicineName.trim();

    if (!classification || !finalMedicineName || !quantity || !expirationDate)
      return flash?.("All fields are required.", "error");

    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("medicine_inventory")
        .insert([
          {
            classification,
            medicine_name: finalMedicineName,
            quantity: parseInt(quantity, 10),
            expiration_date: expirationDate,
          },
        ])
        .select();

      if (error) throw error;

      flash?.("Medicine added successfully.", "success");
      setInventory((prev) => [...data, ...prev]);
      setClassification("");
      setMedicineName("");
      setCustomMedicine("");
      setQuantity("");
      setExpirationDate("");
    } catch (err) {
      console.error("❌ Insert error:", err);
      flash?.("Failed to add medicine.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-4xl">
      <h3 className="mb-4 text-xl font-semibold">Medicine Inventory Management</h3>

      <form onSubmit={handleAdd} className="p-6 mb-8 bg-white shadow rounded-2xl">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block mb-1 text-sm">Classification *</label>
            <select
              className="w-full px-3 py-2 border rounded-lg"
              value={classification}
              onChange={(e) => {
                setClassification(e.target.value);
                setMedicineName("");
                setCustomMedicine("");
              }}
              required
            >
              <option value="">Select Classification</option>
              {Object.keys(medicineOptions).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block mb-1 text-sm">Medicine Name *</label>
            <select
              className="w-full px-3 py-2 border rounded-lg"
              value={medicineName}
              onChange={(e) => {
                setMedicineName(e.target.value);
                if (e.target.value !== "Others") setCustomMedicine("");
              }}
              disabled={!classification}
              required
            >
              <option value="">Select Medicine</option>
              {classification &&
                medicineOptions[classification]?.map((med) => (
                  <option key={med} value={med}>
                    {med}
                  </option>
                ))}
              {classification && <option value="Others">Others</option>}
            </select>
          </div>

          {medicineName === "Others" && (
            <div>
              <label className="block mb-1 text-sm">Enter New Medicine Name *</label>
              <input
                type="text"
                className="w-full px-3 py-2 border rounded-lg"
                value={customMedicine}
                onChange={(e) => setCustomMedicine(e.target.value)}
                placeholder="Enter new medicine name"
                required
              />
            </div>
          )}

          <Field label="Quantity" type="number" value={quantity} setValue={setQuantity} required />
          <Field label="Expiration Date" type="date" value={expirationDate} setValue={setExpirationDate} required />
        </div>

        <button
          disabled={busy}
          className="px-4 py-2 mt-4 text-white bg-black rounded-lg hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Adding..." : "Add to Inventory"}
        </button>
      </form>

      <div className="p-6 bg-white shadow rounded-2xl">
        <h4 className="mb-4 font-semibold">Current Inventory</h4>
        <table className="w-full text-sm border">
          <thead className="bg-gray-100">
            <tr>
              <th className="px-3 py-2 text-left border">Classification</th>
              <th className="px-3 py-2 text-left border">Medicine Name</th>
              <th className="px-3 py-2 text-left border">Quantity</th>
              <th className="px-3 py-2 text-left border">Expiration Date</th>
            </tr>
          </thead>
          <tbody>
            {inventory.length ? (
              inventory.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 border">{item.classification}</td>
                  <td className="px-3 py-2 border">{item.medicine_name}</td>
                  <td className="px-3 py-2 border">{item.quantity}</td>
                  <td className="px-3 py-2 border">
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
