"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  FilePlus2,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  FileText,
} from "lucide-react";
import { RiskBadge, RxStatusBadge } from "@/components/StatusBadges";

export default function DoctorDashboardPage() {
  const [patients, setPatients] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "Female",
    phone: "",
    conditions: "",
    currentMedications: "",
    allergen: "",
    allergySeverity: "Severe",
    reactionNote: "",
  });
  const [formMsg, setFormMsg] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, rxRes] = await Promise.all([
        fetch("/api/patients", { cache: "no-store" }),
        fetch("/api/prescriptions", { cache: "no-store" }),
      ]);
      const pData = await pRes.json();
      const rxData = await rxRes.json();
      setPatients(pData.patients || []);
      setPrescriptions(rxData.prescriptions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/patients", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([pData, rxData]) => {
        if (!active) return;
        setPatients(pData.patients || []);
        setPrescriptions(rxData.prescriptions || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreatePatient = async (e) => {
    e.preventDefault();
    setFormMsg("");
    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          age: Number(form.age),
          gender: form.gender,
          phone: form.phone,
          conditions: form.conditions,
          currentMedications: form.currentMedications,
          allergies: form.allergen
            ? [
                {
                  allergen: form.allergen,
                  severity: form.allergySeverity,
                  reactionNote: form.reactionNote,
                },
              ]
            : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormMsg(data.error || "Could not save patient profile.");
        return;
      }
      setShowNewPatient(false);
      setForm({
        name: "",
        age: "",
        gender: "Female",
        phone: "",
        conditions: "",
        currentMedications: "",
        allergen: "",
        allergySeverity: "Severe",
        reactionNote: "",
      });
      await loadData();
    } catch {
      setFormMsg("Network error creating patient.");
    }
  };

  const highRiskCount = prescriptions.filter((r) => r.riskLevel === "RED").length;
  const pendingReviewCount = prescriptions.filter(
    (r) => r.status === "ANALYSED" || r.status === "REVIEWED"
  ).length;
  const approvedCount = prescriptions.filter(
    (r) => r.status === "APPROVED" || r.status === "RESERVED" || r.status === "DISPENSED"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">Doctor Clinical Workspace</h1>
          <p className="text-sm text-slate-600">
            Dr. Aarav Mehta · Internal Medicine · Review prescription safety alerts and issue safety-validated QR prescriptions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowNewPatient((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0F2744] hover:bg-slate-50"
          >
            <UserPlus className="h-4 w-4" />
            New Patient Profile
          </button>
          <Link
            href="/prescriptions/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16365d]"
          >
            <FilePlus2 className="h-4 w-4" />
            New Prescription
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Prescriptions</div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-2xl font-bold text-[#0F2744]">{prescriptions.length}</span>
            <FileText className="h-5 w-5 text-slate-400" />
          </div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-4">
          <div className="text-xs font-semibold text-red-700 uppercase">High-Risk Flagged</div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-2xl font-bold text-red-700">{highRiskCount}</span>
            <ShieldAlert className="h-5 w-5 text-red-600" />
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="text-xs font-semibold text-amber-800 uppercase">Awaiting Approval</div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-2xl font-bold text-amber-800">{pendingReviewCount}</span>
            <AlertTriangle className="h-5 w-5 text-amber-600" />
          </div>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
          <div className="text-xs font-semibold text-teal-800 uppercase">Safety-Validated</div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-2xl font-bold text-teal-800">{approvedCount}</span>
            <ShieldCheck className="h-5 w-5 text-teal-600" />
          </div>
        </div>
      </div>

      {/* Create Patient Form */}
      {showNewPatient ? (
        <form
          onSubmit={handleCreatePatient}
          className="rounded-xl border border-slate-300 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F2744]">Create Patient Profile</h2>
            <button
              type="button"
              onClick={() => setShowNewPatient(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          {formMsg ? (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formMsg}
            </div>
          ) : null}
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Patient Full Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="number"
              min="1"
              max="120"
              placeholder="Age *"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
            <input
              placeholder="Chronic Conditions (e.g. Hypertension)"
              value={form.conditions}
              onChange={(e) => setForm({ ...form, conditions: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Active Medications (e.g. Warfarin 5 mg)"
              value={form.currentMedications}
              onChange={(e) => setForm({ ...form, currentMedications: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
            <input
              placeholder="Known Allergy (e.g. Penicillin, NSAID)"
              value={form.allergen}
              onChange={(e) => setForm({ ...form, allergen: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.allergySeverity}
              onChange={(e) => setForm({ ...form, allergySeverity: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option>Severe</option>
              <option>Moderate</option>
              <option>Mild</option>
            </select>
            <input
              placeholder="Reaction Note"
              value={form.reactionNote}
              onChange={(e) => setForm({ ...form, reactionNote: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            Save Patient Profile
          </button>
        </form>
      ) : null}

      {/* Patient Profiles Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
            <Users className="h-4 w-4" />
            Patient Profiles &amp; Allergy Alerts
          </h2>
          <Link
            href="/prescriptions/new?patientId=pat-rohan&sample=sample-polypharmacy"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            Launch Main Demo Flow (Rohan Verma) →
          </Link>
        </div>

        {loading ? (
          <div className="text-sm text-slate-500 py-4">Loading patient profiles...</div>
        ) : (
          <div className="grid md:grid-cols-3 gap-4">
            {patients.map((pat) => (
              <div
                key={pat.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">{pat.name}</h3>
                    <span className="text-xs text-slate-600">
                      {pat.age}y · {pat.gender}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>Conditions:</strong> {pat.conditions || "None recorded"}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>Active Meds:</strong> {pat.currentMedications || "None"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pat.allergies?.length > 0 ? (
                      pat.allergies.map((a) => (
                        <span
                          key={a.id}
                          className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800"
                        >
                          <ShieldAlert className="h-3 w-3" />
                          Allergy: {a.allergen} ({a.severity})
                        </span>
                      ))
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-500">
                        No known allergies
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2">
                  <Link
                    href={`/prescriptions/new?patientId=${pat.id}`}
                    className="flex-1 text-center rounded-lg bg-[#0F2744] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#16365d]"
                  >
                    Create Rx
                  </Link>
                  {pat.id === "pat-rohan" ? (
                    <Link
                      href="/prescriptions/new?patientId=pat-rohan&sample=sample-polypharmacy"
                      className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                    >
                      Demo Case
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Prescription History Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2744]">Prescription History</h2>
          <span className="text-xs text-slate-500">{prescriptions.length} total records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Rx ID</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Medicines</th>
                <th className="px-4 py-3">Safety Risk</th>
                <th className="px-4 py-3">Workflow Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prescriptions.map((rx) => (
                <tr key={rx.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F2744]">
                    {rx.rxCode}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{rx.patient?.name}</div>
                    <div className="text-xs text-slate-500">
                      {new Date(rx.createdAt).toLocaleDateString()}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {rx.items.map((i) => i.normalizedName || i.rawName).join(", ")}
                  </td>
                  <td className="px-4 py-3">
                    <RiskBadge level={rx.riskLevel} />
                  </td>
                  <td className="px-4 py-3">
                    <RxStatusBadge status={rx.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <Link
                        href={`/prescriptions/${rx.id}/analysis`}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
                      >
                        Safety Review
                      </Link>
                      <Link
                        href={`/prescriptions/${rx.id}`}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Details
                      </Link>
                      {rx.approvedAt ? (
                        <Link
                          href={`/prescriptions/${rx.id}/digital`}
                          className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <QrCode className="h-3 w-3" />
                          Digital QR
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
