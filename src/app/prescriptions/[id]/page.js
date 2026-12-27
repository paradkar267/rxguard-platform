"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QrCode, ShieldCheck, Package, ClipboardCheck } from "lucide-react";
import AuditTimeline from "@/components/AuditTimeline";
import { InventoryStatusBadge, RiskBadge, RxStatusBadge } from "@/components/StatusBadges";

export default function PrescriptionDetailPage() {
  const { id } = useParams();
  const [rx, setRx] = useState(null);
  const [stockMatches, setStockMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch(`/api/prescriptions/${id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/inventory", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([rxData, invData]) => {
        const p = rxData.prescription || null;
        setRx(p);
        if (p && invData.inventory) {
          const medIds = new Set(p.items.map((i) => i.medicineId).filter(Boolean));
          setStockMatches(invData.inventory.filter((row) => medIds.has(row.medicineId)));
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-600">Loading prescription details...</div>;
  }

  if (!rx) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Prescription not found.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F2744]">Prescription {rx.rxCode}</h1>
            <RiskBadge level={rx.riskLevel} />
            <RxStatusBadge status={rx.status} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Patient: <strong>{rx.patient?.name}</strong> · Doctor: <strong>{rx.doctor?.name}</strong> ({rx.doctor?.licenseNumber})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/prescriptions/${rx.id}/analysis`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
          >
            Safety Analysis
          </Link>
          {rx.approvedAt ? (
            <>
              <Link
                href={`/prescriptions/${rx.id}/digital`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <QrCode className="h-4 w-4" />
                Digital QR View
              </Link>
              <Link
                href={`/pharmacy/verify?rx=${rx.rxCode}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
              >
                <ClipboardCheck className="h-4 w-4" />
                Pharmacy Verify &amp; Dispense
              </Link>
            </>
          ) : null}
        </div>
      </div>

      {/* Prescribed Medicines */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Medicines &amp; Safety Classification
          </h2>
          <span className="text-xs text-slate-500">
            Created {new Date(rx.createdAt).toLocaleString()}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Active Ingredients</th>
                <th className="px-4 py-3">Strength</th>
                <th className="px-4 py-3">Dosage &amp; Frequency</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Instructions</th>
                <th className="px-4 py-3">Safety</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rx.items.map((it) => (
                <tr key={it.id}>
                  <td className="px-4 py-3 font-bold text-slate-900">
                    {it.normalizedName || it.rawName}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {(it.activeIngredients || []).join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3">{it.strength || "—"}</td>
                  <td className="px-4 py-3">
                    {it.dosage} · {it.frequency}
                  </td>
                  <td className="px-4 py-3">{it.duration || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{it.instructions || "—"}</td>
                  <td className="px-4 py-3">
                    <RiskBadge level={it.safetyStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pharmacy Availability Snapshot (P5) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
            <Package className="h-4 w-4 text-teal-600" />
            Pharmacy Stock Availability for Prescribed Medicines
          </h2>
          <Link
            href="/pharmacy/inventory"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Open Full Inventory →
          </Link>
        </div>
        {stockMatches.length === 0 ? (
          <p className="text-xs text-slate-500">No inventory records matched.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stockMatches.map((row) => (
              <div
                key={row.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F2744]">{row.medicine?.genericName}</span>
                  <InventoryStatusBadge status={row.status} />
                </div>
                <div className="text-slate-700">{row.pharmacy?.name}</div>
                <div className="text-slate-500">
                  Batch {row.batch?.batchNumber} · Avail: {row.quantityAvailable} · Reserved:{" "}
                  {row.reservedQuantity}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full Audit Timeline */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-[#0F2744]">Full Prescription Audit Timeline</h2>
        <AuditTimeline auditEvents={rx.auditEvents || []} />
      </section>
    </div>
  );
}
