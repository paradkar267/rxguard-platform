"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Package,
  QrCode,
  Search,
  ShieldCheck,
} from "lucide-react";
import { InventoryStatusBadge, RiskBadge, RxStatusBadge } from "@/components/StatusBadges";

export default function PharmacyDashboardPage() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [pharmacies, setPharmacies] = useState([]);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState("pharm-medcare");
  const [selectedRx, setSelectedRx] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (q = "") => {
    const [rxRes, invRes] = await Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }),
      fetch(`/api/inventory?q=${encodeURIComponent(q)}`, { cache: "no-store" }),
    ]);
    const rxData = await rxRes.json();
    const invData = await invRes.json();
    const allRx = (rxData.prescriptions || []).filter((r) =>
      ["APPROVED", "RESERVED", "DISPENSED"].includes(r.status)
    );
    setPrescriptions(allRx);
    setPharmacies(invData.pharmacies || []);
    setInventory(invData.inventory || []);
    setSelectedRx((prev) => {
      if (prev) return allRx.find((r) => r.id === prev.id) || allRx[0] || null;
      return allRx[0] || null;
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/inventory?q=${encodeURIComponent(searchQuery)}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
    ])
      .then(([rxData, invData]) => {
        if (!active) return;
        const allRx = (rxData.prescriptions || []).filter((r) =>
          ["APPROVED", "RESERVED", "DISPENSED"].includes(r.status)
        );
        setPrescriptions(allRx);
        setPharmacies(invData.pharmacies || []);
        setInventory(invData.inventory || []);
        setSelectedRx((prev) => {
          if (prev) return allRx.find((r) => r.id === prev.id) || allRx[0] || null;
          return allRx[0] || null;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [searchQuery]);

  const handleInspectRx = async (rx) => {
    setError("");
    setFeedback("");
    const res = await fetch(`/api/prescriptions/${rx.id}?viewerRole=PHARMACY`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (res.ok && data.prescription) {
      setSelectedRx(data.prescription);
      setFeedback(`Opened ${data.prescription.rxCode} — logged "Viewed by pharmacy" in audit trail.`);
    }
  };

  const handleReserveStock = async (invRow, qty) => {
    if (!selectedRx) return;
    setError("");
    setFeedback("");
    const res = await fetch("/api/inventory/reserve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inventoryId: invRow.id,
        rxCode: selectedRx.rxCode,
        quantity: qty,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not reserve stock.");
      return;
    }
    setFeedback(
      `Reserved ${qty} unit(s) of ${invRow.medicine?.genericName} (Batch ${invRow.batch?.batchNumber}) for ${selectedRx.rxCode}.`
    );
    await loadDashboard(searchQuery);
  };

  const handleRouteOrTransfer = async (alt, mode, qty = 10) => {
    setError("");
    setFeedback("");
    const res = await fetch("/api/inventory/route-stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromInventoryId: alt.inventoryId,
        toPharmacyId: selectedPharmacyId,
        rxCode: selectedRx?.rxCode || "",
        quantity: qty,
        mode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not route or transfer stock.");
      return;
    }
    setFeedback(data.message);
    await loadDashboard(searchQuery);
  };

  const selectedMedIds = new Set((selectedRx?.items || []).map((i) => i.medicineId).filter(Boolean));
  const rxStockRows = selectedRx
    ? inventory.filter((row) => selectedMedIds.has(row.medicineId))
    : inventory;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">Pharmacy Fulfillment &amp; Safety Desk</h1>
          <p className="text-sm text-slate-600">
            Review doctor-approved prescriptions, inspect real-time stock, reserve medicines, and verify batch authenticity before dispensing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Active Pharmacy"
            value={selectedPharmacyId}
            onChange={(e) => setSelectedPharmacyId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2744]"
          >
            {pharmacies.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name} ({ph.location})
              </option>
            ))}
          </select>
          <Link
            href="/pharmacy/inventory"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
          >
            <Package className="h-4 w-4" />
            Full Inventory
          </Link>
          <Link
            href="/pharmacy/verify"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
          >
            <QrCode className="h-4 w-4" />
            Verify Medicine Batch
          </Link>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      ) : null}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Approved Prescriptions Queue */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F2744]">Approved Digital Prescriptions</h2>
            <span className="text-xs text-slate-500">{prescriptions.length} queue</span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {prescriptions.map((rx) => {
              const active = selectedRx?.id === rx.id;
              return (
                <button
                  type="button"
                  key={rx.id}
                  onClick={() => handleInspectRx(rx)}
                  className={`w-full text-left block p-4 cursor-pointer transition-colors ${
                    active ? "bg-teal-50/60 border-l-4 border-l-teal-600" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#0F2744]">{rx.rxCode}</span>
                    <RxStatusBadge status={rx.status} />
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900">
                    {rx.patient?.name} · {rx.items.length} medicine(s)
                  </div>
                  <div className="mt-1 text-xs text-slate-600 truncate">
                    {rx.items.map((i) => i.normalizedName).join(", ")}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <RiskBadge level={rx.riskLevel} />
                    <span className="text-[11px] font-semibold text-teal-700">
                      Inspect Stock &amp; Verify →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Prescription Fulfillment & Stock Panel */}
        <section className="lg:col-span-7 space-y-5">
          {selectedRx ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0F2744]">
                    Fulfilling {selectedRx.rxCode} · {selectedRx.patient?.name}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Approved by {selectedRx.doctor?.name} on{" "}
                    {selectedRx.approvedAt
                      ? new Date(selectedRx.approvedAt).toLocaleString()
                      : "Pending"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/prescriptions/${selectedRx.id}/digital`}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Digital QR
                  </Link>
                  {selectedRx.status !== "DISPENSED" ? (
                    <>
                      <Link
                        href={`/pharmacy/verify?rx=${selectedRx.rxCode}&pharmacyId=${selectedPharmacyId}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#16365d]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verify Batches
                      </Link>
                      <Link
                        href={`/pharmacy/dispense?rx=${selectedRx.rxCode}&pharmacyId=${selectedPharmacyId}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Dispense Rx
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Prescribed Items */}
              <div className="grid sm:grid-cols-2 gap-2.5">
                {selectedRx.items.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="font-bold text-[#0F2744]">
                      {it.normalizedName} ({it.strength || "Standard"})
                    </div>
                    <div className="text-slate-600">
                      {it.dosage} · {it.frequency} · {it.duration} · Qty: {it.dispenseQuantity}
                    </div>
                  </div>
                ))}
              </div>

              {/* Stock Availability Search for Prescribed Meds */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F2744]">
                    Stock Check &amp; Reservation (Available vs Unavailable)
                  </h3>
                  <div className="relative w-full sm:w-60">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Filter medicine or pharmacy..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                      <tr>
                        <th className="p-2.5">Medicine</th>
                        <th className="p-2.5">Pharmacy</th>
                        <th className="p-2.5">Batch / Expiry</th>
                        <th className="p-2.5">Qty</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(searchQuery ? inventory : rxStockRows).map((row) => {
                        const matchedItem = selectedRx.items.find(
                          (it) => it.medicineId === row.medicineId
                        );
                        const qtyToReserve = matchedItem?.dispenseQuantity || 10;
                        const canReserve =
                          selectedRx.status !== "DISPENSED" &&
                          row.status !== "Expired" &&
                          row.status !== "Verification required" &&
                          row.quantityAvailable >= qtyToReserve;

                        return (
                          <tr
                            key={row.id}
                            className={
                              row.pharmacyId === selectedPharmacyId ? "bg-white" : "bg-slate-50/50"
                            }
                          >
                            <td className="p-2.5 font-bold text-slate-900">
                              {row.medicine?.genericName}
                            </td>
                            <td className="p-2.5">
                              <div className="font-medium text-slate-800">{row.pharmacy?.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {row.pharmacy?.location}
                              </div>
                            </td>
                            <td className="p-2.5 font-mono text-[11px]">
                              <div>{row.batch?.batchNumber}</div>
                              <div className="text-slate-500">Exp: {row.batch?.expiryDate}</div>
                            </td>
                            <td className="p-2.5">
                              <div>Avail: {row.quantityAvailable}</div>
                              {row.reservedQuantity > 0 ? (
                                <div className="text-[11px] text-indigo-700">
                                  Res: {row.reservedQuantity} ({row.reservedForRxCode})
                                </div>
                              ) : null}
                            </td>
                            <td className="p-2.5">
                              <InventoryStatusBadge status={row.status} />
                              {row.status === "Out of stock" && row.nearbyAlternatives?.length > 0 ? (
                                <div className="mt-1.5 rounded border border-blue-200 bg-blue-50 p-1.5 text-[11px] text-blue-950 space-y-1">
                                  <div>
                                    Available nearby at{" "}
                                    <strong>{row.nearbyAlternatives[0].pharmacyName}</strong> (
                                    {row.nearbyAlternatives[0].location} ·{" "}
                                    {row.nearbyAlternatives[0].quantityAvailable} avail)
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRouteOrTransfer(
                                          row.nearbyAlternatives[0],
                                          "RESERVE_NEARBY",
                                          qtyToReserve
                                        )
                                      }
                                      className="rounded bg-[#0F2744] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#16365d]"
                                    >
                                      Route Rx
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRouteOrTransfer(
                                          row.nearbyAlternatives[0],
                                          "TRANSFER",
                                          Math.min(10, row.nearbyAlternatives[0].quantityAvailable)
                                        )
                                      }
                                      className="rounded border border-blue-700 bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-900 hover:bg-blue-100"
                                    >
                                      Stock Transfer (+10)
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </td>
                            <td className="p-2.5 text-right">
                              <button
                                type="button"
                                disabled={!canReserve}
                                onClick={() => handleReserveStock(row, qtyToReserve)}
                                className="rounded-md bg-[#0F2744] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#16365d] disabled:bg-slate-200 disabled:text-slate-500"
                              >
                                Reserve ({qtyToReserve})
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Select an approved prescription to check inventory and verify medicine batches.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
