"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Package, Search } from "lucide-react";
import { InventoryStatusBadge } from "@/components/StatusBadges";

const STATUS_OPTIONS = [
  "",
  "Available",
  "Low stock",
  "Out of stock",
  "Reserved",
  "Expired",
  "Verification required",
];

export default function InventoryPage() {
  const [inventory, setInventory] = useState([]);
  const [pharmacies, setPharmacies] = useState([]);
  const [approvedRx, setApprovedRx] = useState([]);
  const [query, setQuery] = useState("");
  const [pharmacyId, setPharmacyId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedRxCode, setSelectedRxCode] = useState("");
  const [reserveQty, setReserveQty] = useState(10);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (pharmacyId) params.set("pharmacyId", pharmacyId);
    if (statusFilter) params.set("status", statusFilter);

    const [invRes, rxRes] = await Promise.all([
      fetch(`/api/inventory?${params.toString()}`, { cache: "no-store" }),
      fetch("/api/prescriptions", { cache: "no-store" }),
    ]);
    const invData = await invRes.json();
    const rxData = await rxRes.json();
    setInventory(invData.inventory || []);
    setPharmacies(invData.pharmacies || []);
    const eligible = (rxData.prescriptions || []).filter(
      (r) => r.status === "APPROVED" || r.status === "RESERVED"
    );
    setApprovedRx(eligible);
    setSelectedRxCode((prev) => prev || eligible[0]?.rxCode || "");
  }, [query, pharmacyId, statusFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (pharmacyId) params.set("pharmacyId", pharmacyId);
    if (statusFilter) params.set("status", statusFilter);

    Promise.all([
      fetch(`/api/inventory?${params.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([invData, rxData]) => {
        if (!active) return;
        setInventory(invData.inventory || []);
        setPharmacies(invData.pharmacies || []);
        const eligible = (rxData.prescriptions || []).filter(
          (r) => r.status === "APPROVED" || r.status === "RESERVED"
        );
        setApprovedRx(eligible);
        setSelectedRxCode((prev) => prev || eligible[0]?.rxCode || "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [query, pharmacyId, statusFilter]);

  const handleReserve = async (row) => {
    setError("");
    setFeedback("");
    if (!selectedRxCode) {
      setError("Select an approved prescription first to reserve medicine stock.");
      return;
    }
    const res = await fetch("/api/inventory/reserve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inventoryId: row.id,
        rxCode: selectedRxCode,
        quantity: Number(reserveQty) || 10,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Reservation failed.");
      return;
    }
    setFeedback(
      `Reserved ${reserveQty} units of ${row.medicine?.genericName} (Batch ${row.batch?.batchNumber}) against ${selectedRxCode}.`
    );
    await loadData();
  };

  const handleRouteOrTransfer = async (row, alt, mode) => {
    setError("");
    setFeedback("");
    const qty = Number(reserveQty) || 10;
    const res = await fetch("/api/inventory/route-stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromInventoryId: alt.inventoryId,
        toPharmacyId: row.pharmacyId,
        rxCode: selectedRxCode,
        quantity: Math.min(qty, alt.quantityAvailable),
        mode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Routing or transfer failed.");
      return;
    }
    setFeedback(data.message);
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">
            Smart Pharmacy Inventory &amp; Distribution (P5)
          </h1>
          <p className="text-sm text-slate-600">
            Search live stock across registered locations, monitor expiry &amp; low-stock alerts, and reserve inventory against approved prescriptions.
          </p>
        </div>
      </div>

      {/* Filters + Reservation Target Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Search Medicine, Batch, or Pharmacy
          </label>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Warfarin, Ibuprofen, MedCare..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Pharmacy</label>
          <select
            value={pharmacyId}
            onChange={(e) => setPharmacyId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">All Pharmacies</option>
            {pharmacies.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Stock Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.filter(Boolean).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Reserve For Approved Rx
          </label>
          <div className="flex gap-1.5">
            <select
              value={selectedRxCode}
              onChange={(e) => setSelectedRxCode(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-xs font-mono"
            >
              {approvedRx.length === 0 ? (
                <option value="">No Approved Rx</option>
              ) : (
                approvedRx.map((r) => (
                  <option key={r.id} value={r.rxCode}>
                    {r.rxCode}
                  </option>
                ))
              )}
            </select>
            <input
              type="number"
              min="1"
              value={reserveQty}
              onChange={(e) => setReserveQty(e.target.value)}
              title="Reservation quantity"
              className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-xs"
            />
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-xs font-semibold text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      ) : null}

      {/* Inventory Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
            <Package className="h-4 w-4 text-teal-600" />
            Medicine Stock &amp; Batch Registry ({inventory.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="p-3">Medicine</th>
                <th className="p-3">Pharmacy &amp; Location</th>
                <th className="p-3">Batch Number</th>
                <th className="p-3">Expiry Date</th>
                <th className="p-3">Available</th>
                <th className="p-3">Reserved</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{row.medicine?.genericName}</div>
                    <div className="text-[11px] text-slate-500">
                      {row.medicine?.standardStrength} · {row.medicine?.drugClass}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-[#0F2744]">{row.pharmacy?.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {row.pharmacy?.location}, {row.pharmacy?.city}
                    </div>
                  </td>
                  <td className="p-3 font-mono font-semibold text-slate-800">
                    {row.batch?.batchNumber}
                  </td>
                  <td className="p-3 font-mono">{row.batch?.expiryDate}</td>
                  <td className="p-3 font-bold text-slate-900">{row.quantityAvailable}</td>
                  <td className="p-3">
                    {row.reservedQuantity > 0 ? (
                      <span className="text-indigo-700 font-semibold">
                        {row.reservedQuantity} ({row.reservedForRxCode})
                      </span>
                    ) : (
                      "0"
                    )}
                  </td>
                  <td className="p-3">
                    <InventoryStatusBadge status={row.status} />
                    {row.status === "Out of stock" && row.nearbyAlternatives?.length > 0 ? (
                      <div className="mt-1.5 rounded border border-blue-200 bg-blue-50 p-1.5 text-[11px] text-blue-950 space-y-1 max-w-xs">
                        <div>
                          Available nearby at{" "}
                          <strong>{row.nearbyAlternatives[0].pharmacyName}</strong> (
                          {row.nearbyAlternatives[0].location} ·{" "}
                          {row.nearbyAlternatives[0].quantityAvailable} avail)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {selectedRxCode ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleRouteOrTransfer(
                                  row,
                                  row.nearbyAlternatives[0],
                                  "RESERVE_NEARBY"
                                )
                              }
                              className="rounded bg-[#0F2744] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#16365d]"
                            >
                              Route Rx
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              handleRouteOrTransfer(row, row.nearbyAlternatives[0], "TRANSFER")
                            }
                            className="rounded border border-blue-700 bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-900 hover:bg-blue-100"
                          >
                            Stock Transfer (+{Math.min(Number(reserveQty) || 10, row.nearbyAlternatives[0].quantityAvailable)})
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      disabled={
                        !selectedRxCode ||
                        row.status === "Expired" ||
                        row.status === "Out of stock" ||
                        row.status === "Verification required"
                      }
                      onClick={() => handleReserve(row)}
                      className="rounded-md bg-[#0F2744] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#16365d] disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      Reserve
                    </button>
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
