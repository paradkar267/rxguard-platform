"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Pill, Plus, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { RiskBadge } from "@/components/StatusBadges";

export default function AdminRulesPage() {
  const [tab, setTab] = useState("rules");
  const [rules, setRules] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [pharmacies, setPharmacies] = useState([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [ruleForm, setRuleForm] = useState({
    drugA: "",
    drugB: "",
    severity: "RED",
    reason: "",
    recommendedAction: "",
    sourceNote: "Demo-only clinical interaction rule",
  });
  const [medForm, setMedForm] = useState({
    genericName: "",
    brandNames: "",
    drugClass: "",
    standardStrength: "",
    maxDailyDoseMg: "2000",
  });
  const [pharmForm, setPharmForm] = useState({
    name: "",
    location: "",
    city: "Bengaluru",
    phone: "",
    licenseNumber: "",
  });

  const loadAll = useCallback(async () => {
    const [rRes, mRes, pRes] = await Promise.all([
      fetch("/api/rules", { cache: "no-store" }),
      fetch("/api/medicines", { cache: "no-store" }),
      fetch("/api/pharmacies", { cache: "no-store" }),
    ]);
    const rData = await rRes.json();
    const mData = await mRes.json();
    const pData = await pRes.json();
    setRules(rData.rules || []);
    setMedicines(mData.medicines || []);
    setPharmacies(pData.pharmacies || []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/rules", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/medicines", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/pharmacies", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([rData, mData, pData]) => {
        if (!active) return;
        setRules(rData.rules || []);
        setMedicines(mData.medicines || []);
        setPharmacies(pData.pharmacies || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAddRule = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ruleForm),
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.error);
    setMsg(`Saved interaction rule: ${data.rule.drugA} + ${data.rule.drugB}`);
    setRuleForm({
      drugA: "",
      drugB: "",
      severity: "RED",
      reason: "",
      recommendedAction: "",
      sourceNote: "Demo-only clinical interaction rule",
    });
    loadAll();
  };

  const handleToggleRule = async (id) => {
    await fetch("/api/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    loadAll();
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/medicines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(medForm),
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.error);
    setMsg(`Added medicine "${data.medicine.genericName}" to demo formulary.`);
    setMedForm({
      genericName: "",
      brandNames: "",
      drugClass: "",
      standardStrength: "",
      maxDailyDoseMg: "2000",
    });
    loadAll();
  };

  const handleAddPharmacy = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/pharmacies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pharmForm),
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.error);
    setMsg(`Registered pharmacy "${data.pharmacy.name}".`);
    setPharmForm({ name: "", location: "", city: "Bengaluru", phone: "", licenseNumber: "" });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2744]">
          Clinical Rules, Formulary &amp; Pharmacy Administration
        </h1>
        <p className="text-sm text-slate-600">
          Manage clearly labelled demo interaction rules, normalized medicine records, and registered pharmacies.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("rules")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
            tab === "rules"
              ? "bg-[#0F2744] text-white"
              : "bg-white border border-slate-300 text-slate-700"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Interaction Rules ({rules.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("medicines")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
            tab === "medicines"
              ? "bg-[#0F2744] text-white"
              : "bg-white border border-slate-300 text-slate-700"
          }`}
        >
          <Pill className="h-3.5 w-3.5" />
          Medicine Formulary ({medicines.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("pharmacies")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
            tab === "pharmacies"
              ? "bg-[#0F2744] text-white"
              : "bg-white border border-slate-300 text-slate-700"
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Registered Pharmacies ({pharmacies.length})
        </button>
      </div>

      {err ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {err}
        </div>
      ) : null}
      {msg ? (
        <div className="rounded-lg border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-900">
          {msg}
        </div>
      ) : null}

      {tab === "rules" ? (
        <div className="space-y-5">
          <form
            onSubmit={handleAddRule}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Add Demo Drug-Drug Interaction Rule
            </h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Drug A (Active Ingredient)"
                value={ruleForm.drugA}
                onChange={(e) => setRuleForm({ ...ruleForm, drugA: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Drug B (Active Ingredient)"
                value={ruleForm.drugB}
                onChange={(e) => setRuleForm({ ...ruleForm, drugB: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={ruleForm.severity}
                onChange={(e) => setRuleForm({ ...ruleForm, severity: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="RED">Red — High Risk</option>
                <option value="AMBER">Amber — Doctor Review</option>
              </select>
              <input
                required
                placeholder="Clinical Reason for Alert *"
                value={ruleForm.reason}
                onChange={(e) => setRuleForm({ ...ruleForm, reason: e.target.value })}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Source Note (Demo label)"
                value={ruleForm.sourceNote}
                onChange={(e) => setRuleForm({ ...ruleForm, sourceNote: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <input
              placeholder="Recommended Action (e.g. Doctor review required...)"
              value={ruleForm.recommendedAction}
              onChange={(e) => setRuleForm({ ...ruleForm, recommendedAction: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Interaction Rule
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                <tr>
                  <th className="p-3">Drug Pair</th>
                  <th className="p-3">Risk Level</th>
                  <th className="p-3">Reason &amp; Recommended Action</th>
                  <th className="p-3">Source Note</th>
                  <th className="p-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-bold text-[#0F2744]">
                      {r.drugA} + {r.drugB}
                    </td>
                    <td className="p-3">
                      <RiskBadge level={r.severity} />
                    </td>
                    <td className="p-3 max-w-md space-y-1">
                      <div className="text-slate-800">{r.reason}</div>
                      <div className="text-slate-500">{r.recommendedAction}</div>
                    </td>
                    <td className="p-3 text-slate-600">{r.sourceNote}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleRule(r.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                          r.isActive
                            ? "border-teal-300 bg-teal-50 text-teal-800"
                            : "border-slate-300 bg-slate-100 text-slate-500"
                        }`}
                      >
                        {r.isActive ? "Active" : "Disabled"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "medicines" ? (
        <div className="space-y-5">
          <form
            onSubmit={handleAddMedicine}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#0F2744]">Add Formulary Medicine</h2>
            <div className="grid sm:grid-cols-5 gap-3">
              <input
                required
                placeholder="Generic Name *"
                value={medForm.genericName}
                onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Brand Names (comma sep)"
                value={medForm.brandNames}
                onChange={(e) => setMedForm({ ...medForm, brandNames: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Drug Class"
                value={medForm.drugClass}
                onChange={(e) => setMedForm({ ...medForm, drugClass: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Standard Strength (e.g. 500 mg)"
                value={medForm.standardStrength}
                onChange={(e) => setMedForm({ ...medForm, standardStrength: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="Max Daily Dose (mg)"
                value={medForm.maxDailyDoseMg}
                onChange={(e) => setMedForm({ ...medForm, maxDailyDoseMg: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Medicine Record
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                <tr>
                  <th className="p-3">Generic Name</th>
                  <th className="p-3">Brand Aliases</th>
                  <th className="p-3">Active Ingredients</th>
                  <th className="p-3">Drug Class</th>
                  <th className="p-3">Max Daily Dose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3 font-bold text-[#0F2744]">{m.genericName}</td>
                    <td className="p-3 text-slate-600">{(m.brandNames || []).join(", ")}</td>
                    <td className="p-3">{(m.activeIngredients || []).join(", ")}</td>
                    <td className="p-3">{m.drugClass}</td>
                    <td className="p-3 font-mono">{m.maxDailyDoseMg} mg/day</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "pharmacies" ? (
        <div className="space-y-5">
          <form
            onSubmit={handleAddPharmacy}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#0F2744]">Register Pharmacy</h2>
            <div className="grid sm:grid-cols-5 gap-3">
              <input
                required
                placeholder="Pharmacy Name *"
                value={pharmForm.name}
                onChange={(e) => setPharmForm({ ...pharmForm, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Street / Area *"
                value={pharmForm.location}
                onChange={(e) => setPharmForm({ ...pharmForm, location: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="City"
                value={pharmForm.city}
                onChange={(e) => setPharmForm({ ...pharmForm, city: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Phone"
                value={pharmForm.phone}
                onChange={(e) => setPharmForm({ ...pharmForm, phone: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="License Number"
                value={pharmForm.licenseNumber}
                onChange={(e) => setPharmForm({ ...pharmForm, licenseNumber: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Register Pharmacy
            </button>
          </form>

          <div className="grid md:grid-cols-3 gap-4">
            {pharmacies.map((ph) => (
              <div key={ph.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                <div className="text-sm font-bold text-[#0F2744]">{ph.name}</div>
                <div className="text-xs text-slate-600">
                  {ph.location}, {ph.city}
                </div>
                <div className="text-xs text-slate-500">Phone: {ph.phone}</div>
                <div className="text-xs font-mono text-teal-700">License: {ph.licenseNumber}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
