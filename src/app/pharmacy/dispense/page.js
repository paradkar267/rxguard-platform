"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import AuditTimeline from "@/components/AuditTimeline";
import { RxStatusBadge } from "@/components/StatusBadges";

function DispenseContent() {
  const searchParams = useSearchParams();
  const initialRx = searchParams.get("rx") || "";
  const initialPharmacy = searchParams.get("pharmacyId") || "pharm-medcare";
  const verifiedJson = searchParams.get("verified") || "";

  const [prescriptions, setPrescriptions] = useState([]);
  const [pharmacies, setPharmacies] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedRxId, setSelectedRxId] = useState(initialRx);
  const [pharmacyId, setPharmacyId] = useState(initialPharmacy);
  const [batchSelections, setBatchSelections] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dispensedRx, setDispensedRx] = useState(null);

  const loadData = useCallback(async () => {
    const [rxRes, invRes, vRes] = await Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }),
      fetch("/api/inventory", { cache: "no-store" }),
      fetch("/api/verify", { cache: "no-store" }),
    ]);
    const rxData = await rxRes.json();
    const invData = await invRes.json();
    const vData = await vRes.json();

    const allRx = rxData.prescriptions || [];
    setPrescriptions(allRx);
    setPharmacies(invData.pharmacies || []);
    setBatches(vData.batches || []);

    setSelectedRxId((prev) => {
      if (prev) return prev;
      const ready = allRx.find((r) => r.status === "APPROVED" || r.status === "RESERVED");
      return ready?.rxCode || allRx[0]?.rxCode || "";
    });
  }, []);

  const buildBatchDefaults = useCallback(
    (rx, batchList) => {
      if (!rx) return {};
      let preVerified = {};
      try {
        if (verifiedJson) preVerified = JSON.parse(verifiedJson);
      } catch {
        preVerified = {};
      }
      const defaults = {};
      for (const item of rx.items || []) {
        const key = item.normalizedName;
        if (preVerified[key]) {
          defaults[key] = preVerified[key];
        } else {
          const validBatch = batchList.find(
            (b) =>
              b.medicineId === item.medicineId &&
              b.authenticityStatus === "VERIFIED" &&
              b.expiryDate >= "2026-12-27"
          );
          defaults[key] = validBatch?.batchNumber || "";
        }
      }
      return defaults;
    },
    [verifiedJson]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/inventory", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/verify", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([rxData, invData, vData]) => {
        if (!active) return;
        const allRx = rxData.prescriptions || [];
        const batchList = vData.batches || [];
        setPrescriptions(allRx);
        setPharmacies(invData.pharmacies || []);
        setBatches(batchList);

        const targetId =
          selectedRxId ||
          allRx.find((r) => r.status === "APPROVED" || r.status === "RESERVED")?.rxCode ||
          allRx[0]?.rxCode ||
          "";
        if (!selectedRxId && targetId) setSelectedRxId(targetId);

        const targetRx =
          allRx.find((r) => r.rxCode === targetId || r.id === targetId) || null;
        setBatchSelections((prev) => ({
          ...buildBatchDefaults(targetRx, batchList),
          ...prev,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [buildBatchDefaults, selectedRxId]);

  const activeRx =
    prescriptions.find((r) => r.rxCode === selectedRxId || r.id === selectedRxId) || null;

  const handleConfirmDispense = async () => {
    if (!activeRx) return;
    setError("");
    setBusy(true);
    try {
      const batchInputs = (activeRx.items || []).map((it) => ({
        medicineName: it.normalizedName,
        batchNumber: batchSelections[it.normalizedName] || "",
        quantity: it.dispenseQuantity || 10,
      }));
      const res = await fetch(`/api/prescriptions/${activeRx.id}/dispense`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pharmacyId, batchInputs }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Dispensing blocked.");
        return;
      }
      setDispensedRx(data.prescription);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const displayRx = dispensedRx || activeRx;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">Dispensing Confirmation Gate</h1>
          <p className="text-sm text-slate-600">
            Final validation checkpoint: confirms doctor approval, stock availability, and verified non-expired batch numbers before dispensing.
          </p>
        </div>
        <Link
          href="/pharmacy/verify"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
        >
          <QrCode className="h-4 w-4" />
          Back to Batch Scanner
        </Link>
      </div>

      {/* Selector */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
            Prescription to Dispense
          </label>
          <select
            value={selectedRxId}
            onChange={(e) => {
              setSelectedRxId(e.target.value);
              setBatchSelections({});
              setDispensedRx(null);
              setError("");
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono font-semibold"
          >
            {prescriptions.map((r) => (
              <option key={r.id} value={r.rxCode}>
                {r.rxCode} — {r.patient?.name} ({r.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
            Dispensing Pharmacy
          </label>
          <select
            value={pharmacyId}
            onChange={(e) => setPharmacyId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {pharmacies.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name} ({ph.location})
              </option>
            ))}
          </select>
        </div>
      </section>

      {error ? (
        <div className="rounded-xl border-2 border-red-400 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-red-700 shrink-0" />
          {error}
        </div>
      ) : null}

      {dispensedRx ? (
        <section className="rounded-xl border-2 border-teal-400 bg-teal-50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 text-teal-700" />
              <div>
                <h2 className="text-lg font-bold text-teal-950">
                  Prescription {dispensedRx.rxCode} Successfully Dispensed
                </h2>
                <p className="text-xs text-teal-900">
                  Inventory updated and full audit timeline finalized on{" "}
                  {new Date(dispensedRx.dispensedAt).toLocaleString()}.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Link
                href={`/prescriptions/${dispensedRx.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
              >
                <History className="h-4 w-4" />
                View Full Rx Timeline
              </Link>
              <Link
                href={`/admin/audit?rxCode=${dispensedRx.rxCode}`}
                className="rounded-lg border border-teal-700 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                Open Audit Log
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Batch Assignment & Confirmation */}
      {displayRx ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F2744]">
                Batch Mapping for {displayRx.rxCode} · {displayRx.patient?.name}
              </h2>
              <p className="text-xs text-slate-600">
                Each medicine must have a verified, non-expired batch number matching the prescribed drug.
              </p>
            </div>
            <RxStatusBadge status={displayRx.status} />
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                <tr>
                  <th className="p-3">Prescribed Medicine</th>
                  <th className="p-3">Strength &amp; Qty</th>
                  <th className="p-3">Verified Batch Number *</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayRx.items.map((it) => (
                  <tr key={it.id}>
                    <td className="p-3 font-bold text-slate-900">{it.normalizedName}</td>
                    <td className="p-3 text-slate-600">
                      {it.strength} · {it.dispenseQuantity} unit(s)
                    </td>
                    <td className="p-3">
                      <input
                        disabled={displayRx.status === "DISPENSED"}
                        value={batchSelections[it.normalizedName] || ""}
                        onChange={(e) =>
                          setBatchSelections((prev) => ({
                            ...prev,
                            [it.normalizedName]: e.target.value,
                          }))
                        }
                        placeholder="Enter verified batch (e.g. WAR-2026-881)"
                        className="w-full max-w-xs rounded border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {displayRx.status !== "DISPENSED" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                Doctor approval, inventory availability, and batch expiry are validated server-side before completion.
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDispense}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                <ClipboardCheck className="h-4 w-4" />
                {busy ? "Validating & Dispensing..." : "Confirm & Mark Medicine as Dispensed"}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Full Audit Timeline */}
      {displayRx ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0F2744]">
            Complete Lifecycle Audit Timeline ({displayRx.rxCode})
          </h2>
          <AuditTimeline auditEvents={displayRx.auditEvents || []} />
        </section>
      ) : null}
    </div>
  );
}

export default function DispensingConfirmationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading dispensing gate...</div>}>
      <DispenseContent />
    </Suspense>
  );
}
