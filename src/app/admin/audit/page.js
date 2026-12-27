"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { History, Search, ShieldCheck } from "lucide-react";
import AuditTimeline from "@/components/AuditTimeline";
import { RxStatusBadge, VerificationBadge } from "@/components/StatusBadges";

function AuditLogContent() {
  const searchParams = useSearchParams();
  const [rxCodeFilter, setRxCodeFilter] = useState(searchParams.get("rxCode") || "");
  const [stageFilter, setStageFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [events, setEvents] = useState([]);
  const [vlogs, setVlogs] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [inspectedRxId, setInspectedRxId] = useState("");

  const loadData = useCallback(async () => {
    const params = new URLSearchParams();
    if (rxCodeFilter) params.set("rxCode", rxCodeFilter);
    if (stageFilter) params.set("stage", stageFilter);
    if (roleFilter) params.set("role", roleFilter);

    const [aRes, rxRes] = await Promise.all([
      fetch(`/api/audit?${params.toString()}`, { cache: "no-store" }),
      fetch("/api/prescriptions", { cache: "no-store" }),
    ]);
    const aData = await aRes.json();
    const rxData = await rxRes.json();

    setEvents(aData.events || []);
    setVlogs(aData.verificationLogs || []);
    const allRx = rxData.prescriptions || [];
    setPrescriptions(allRx);
    setInspectedRxId((prev) => prev || allRx[0]?.id || "");
  }, [rxCodeFilter, stageFilter, roleFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (rxCodeFilter) params.set("rxCode", rxCodeFilter);
    if (stageFilter) params.set("stage", stageFilter);
    if (roleFilter) params.set("role", roleFilter);

    Promise.all([
      fetch(`/api/audit?${params.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([aData, rxData]) => {
        if (!active) return;
        setEvents(aData.events || []);
        setVlogs(aData.verificationLogs || []);
        const allRx = rxData.prescriptions || [];
        setPrescriptions(allRx);
        setInspectedRxId((prev) => prev || allRx[0]?.id || "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [rxCodeFilter, stageFilter, roleFilter]);

  const inspectedRx =
    prescriptions.find((r) => r.id === inspectedRxId || r.rxCode === inspectedRxId) || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2744]">System Audit Trail &amp; Timeline</h1>
        <p className="text-sm text-slate-600">
          Complete immutable audit record covering prescription creation, safety analysis, doctor review, approval, pharmacy inspection, batch verification, and dispensing.
        </p>
      </div>

      {/* 6-Stage Prescription Lifecycle Inspector */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Prescription Lifecycle Timeline Inspector
          </h2>
          <div className="flex items-center gap-2">
            <select
              value={inspectedRxId}
              onChange={(e) => setInspectedRxId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono font-semibold"
            >
              {prescriptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.rxCode} — {r.patient?.name} ({r.status})
                </option>
              ))}
            </select>
            {inspectedRx ? <RxStatusBadge status={inspectedRx.status} /> : null}
          </div>
        </div>

        {inspectedRx ? <AuditTimeline auditEvents={inspectedRx.auditEvents || []} /> : null}
      </section>

      {/* Filter Bar for Global Audit Events */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            placeholder="Filter by Rx ID (e.g. RX-2026-1000)"
            value={rxCodeFilter}
            onChange={(e) => setRxCodeFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="">All Workflow Stages</option>
          <option>Created</option>
          <option>Analysed</option>
          <option>Reviewed</option>
          <option>Approved</option>
          <option>Viewed by pharmacy</option>
          <option>Verification Blocked</option>
          <option>Dispensed</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="">All Actor Roles</option>
          <option value="DOCTOR">Doctor</option>
          <option value="SYSTEM">Safety Engine</option>
          <option value="PHARMACY">Pharmacy</option>
        </select>
      </section>

      {/* Audit Events Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
            <History className="h-4 w-4" />
            All Prescription Audit Events ({events.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="p-3">Timestamp</th>
                <th className="p-3">Rx Code</th>
                <th className="p-3">Stage</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Summary</th>
                <th className="p-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="p-3 text-slate-500 whitespace-nowrap">
                    {new Date(ev.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3 font-mono font-bold text-[#0F2744]">
                    <Link href={`/prescriptions/${ev.prescriptionId}`} className="hover:underline">
                      {ev.rxCode}
                    </Link>
                  </td>
                  <td className="p-3 font-semibold">{ev.stage}</td>
                  <td className="p-3">
                    {ev.actorName} <span className="text-slate-500">({ev.actorRole})</span>
                  </td>
                  <td className="p-3 font-medium text-slate-900">{ev.summary}</td>
                  <td className="p-3 text-slate-600">{ev.details || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Batch Verification Log History */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0F2744]">
            Medicine Batch Verification Logs ({vlogs.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Rx Code</th>
                <th className="p-3">Batch</th>
                <th className="p-3">Medicine</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vlogs.map((v) => (
                <tr key={v.id}>
                  <td className="p-3 text-slate-500">{new Date(v.createdAt).toLocaleString()}</td>
                  <td className="p-3 font-mono">{v.rxCode || "—"}</td>
                  <td className="p-3 font-mono font-bold">{v.batchNumber}</td>
                  <td className="p-3">{v.medicineName}</td>
                  <td className="p-3">
                    <VerificationBadge status={v.resultStatus} />
                  </td>
                  <td className="p-3 text-slate-600">{v.blockedReason || "Verified clean"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function AuditLogPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading audit logs...</div>}>
      <AuditLogContent />
    </Suspense>
  );
}
