"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, MapPin, Pill, QrCode, Search, ShieldAlert, UserCheck } from "lucide-react";
import { InventoryStatusBadge, RxStatusBadge } from "@/components/StatusBadges";

export default function PatientDashboardPage() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("pat-rohan");
  const [prescriptions, setPrescriptions] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/patients", { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/prescriptions?patientId=${selectedPatientId}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch(`/api/inventory?q=${encodeURIComponent(searchQuery)}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/audit?notifRole=PATIENT", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([pData, rxData, invData, audData]) => {
        if (!active) return;
        setPatients(pData.patients || []);
        setPrescriptions(rxData.prescriptions || []);
        setInventory(invData.inventory || []);
        setNotifications(audData.notifications || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedPatientId, searchQuery]);

  const patient = patients.find((p) => p.id === selectedPatientId) || null;
  const approvedRx = prescriptions.filter(
    (r) => r.status === "APPROVED" || r.status === "RESERVED" || r.status === "DISPENSED"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">Patient Health &amp; Prescription Portal</h1>
          <p className="text-sm text-slate-600">
            View safety-validated prescriptions, medication instructions, nearby pharmacy availability, and dispensing status.
          </p>
        </div>
        <select
          aria-label="Select Patient Demo View"
          value={selectedPatientId}
          onChange={(e) => setSelectedPatientId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#0F2744]"
        >
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              Viewing as: {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Patient Profile + Notifications */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#0F2744]">
            <UserCheck className="h-5 w-5" />
            <h2 className="text-base font-bold">My Medication &amp; Allergy Profile</h2>
          </div>
          {patient ? (
            <div className="text-xs space-y-2 text-slate-700">
              <div className="text-base font-bold text-slate-900">
                {patient.name} ({patient.age}y, {patient.gender})
              </div>
              <p>
                <strong>Conditions:</strong> {patient.conditions || "None recorded"}
              </p>
              <p>
                <strong>Active Medication History:</strong> {patient.currentMedications || "None"}
              </p>
              <div className="pt-1 flex flex-wrap gap-1.5">
                {patient.allergies?.length > 0 ? (
                  patient.allergies.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 font-semibold text-red-800"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Allergy: {a.allergen} ({a.severity})
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500">No known drug allergies recorded</span>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#0F2744]">
            <Bell className="h-5 w-5" />
            <h2 className="text-base font-bold">Prescription &amp; Dispensing Updates</h2>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500">No notifications yet.</p>
          ) : (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-[#0F2744]">{n.title}</div>
                    <div className="text-slate-600">{n.message}</div>
                  </div>
                  {n.prescriptionId ? (
                    <Link
                      href={`/prescriptions/${n.prescriptionId}/digital`}
                      className="shrink-0 rounded border border-teal-600 px-2.5 py-1 font-semibold text-teal-700 hover:bg-teal-50"
                    >
                      Open Rx
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Approved Prescriptions & Instructions */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
            <Pill className="h-4 w-4 text-teal-600" />
            Approved Prescriptions &amp; Medicine Instructions
          </h2>
          <span className="text-xs text-slate-500">{approvedRx.length} approved prescription(s)</span>
        </div>

        {approvedRx.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            No approved prescriptions yet for {patient?.name || "this patient"}. Once Dr. Aarav Mehta approves a safety-validated prescription, it appears here with QR verification.
          </div>
        ) : (
          <div className="space-y-4">
            {approvedRx.map((rx) => (
              <div key={rx.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#0F2744]">{rx.rxCode}</span>
                    <RxStatusBadge status={rx.status} />
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/prescriptions/${rx.id}`}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Timeline
                    </Link>
                    <Link
                      href={`/prescriptions/${rx.id}/digital`}
                      className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Digital QR Rx
                    </Link>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {rx.items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                    >
                      <div className="font-bold text-slate-900">
                        {it.normalizedName} ({it.strength || "Standard"})
                      </div>
                      <div className="text-slate-700">
                        <strong>Take:</strong> {it.dosage} · {it.frequency}
                      </div>
                      <div className="text-slate-700">
                        <strong>Duration:</strong> {it.duration}
                      </div>
                      <div className="text-teal-800 font-medium">
                        {it.instructions || "Follow physician instructions"}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSearchQuery(it.normalizedName)}
                        className="mt-1 text-[11px] font-semibold text-[#0F2744] hover:underline"
                      >
                        Check pharmacy stock for {it.normalizedName} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Nearby Pharmacy Availability Search (P5) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
              <MapPin className="h-4 w-4 text-teal-600" />
              Search Nearby Pharmacy Availability
            </h2>
            <p className="text-xs text-slate-600">
              Real-time stock visibility across registered pharmacies before you visit.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search medicine (e.g. Warfarin, Ibuprofen)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="p-2.5">Medicine</th>
                <th className="p-2.5">Pharmacy &amp; Location</th>
                <th className="p-2.5">Available Qty</th>
                <th className="p-2.5">Expiry</th>
                <th className="p-2.5">Stock Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory.map((row) => (
                <tr key={row.id}>
                  <td className="p-2.5 font-bold text-slate-900">
                    {row.medicine?.genericName}{" "}
                    <span className="font-normal text-slate-500">
                      ({row.medicine?.standardStrength})
                    </span>
                  </td>
                  <td className="p-2.5">
                    <div className="font-semibold text-[#0F2744]">{row.pharmacy?.name}</div>
                    <div className="text-slate-500">
                      {row.pharmacy?.location}, {row.pharmacy?.city}
                    </div>
                  </td>
                  <td className="p-2.5 font-semibold">{row.quantityAvailable}</td>
                  <td className="p-2.5 font-mono">{row.batch?.expiryDate}</td>
                  <td className="p-2.5">
                    <InventoryStatusBadge status={row.status} />
                    {row.status === "Out of stock" && row.nearbyAlternatives?.length > 0 ? (
                      <div className="mt-1 text-[11px] font-medium text-blue-800">
                        Available nearby at <strong>{row.nearbyAlternatives[0].pharmacyName}</strong>{" "}
                        ({row.nearbyAlternatives[0].location} ·{" "}
                        {row.nearbyAlternatives[0].quantityAvailable} avail)
                      </div>
                    ) : null}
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
