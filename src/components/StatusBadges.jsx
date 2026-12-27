import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, ShieldCheck, PackageCheck } from "lucide-react";

export function RiskBadge({ level }) {
  const norm = String(level || "").toUpperCase();
  if (norm === "RED" || norm === "HIGH" || norm === "HIGH_RISK") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800">
        <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
        High Risk (Red)
      </span>
    );
  }
  if (norm === "AMBER" || norm === "MODERATE" || norm === "NEEDS_REVIEW") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
        Doctor Review (Amber)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
      <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
      No Major Issue (Demo)
    </span>
  );
}

export function RxStatusBadge({ status }) {
  const s = String(status || "").toUpperCase();
  const map = {
    DRAFT: "border-slate-300 bg-slate-100 text-slate-700",
    ANALYSED: "border-amber-300 bg-amber-50 text-amber-800",
    REVIEWED: "border-blue-300 bg-blue-50 text-blue-800",
    APPROVED: "border-teal-300 bg-teal-50 text-teal-800",
    RESERVED: "border-indigo-300 bg-indigo-50 text-indigo-800",
    DISPENSED: "border-emerald-400 bg-emerald-50 text-emerald-900",
  };
  const labelMap = {
    DRAFT: "Draft",
    ANALYSED: "Analysed — Needs Review",
    REVIEWED: "Reviewed",
    APPROVED: "Safety-Validated & Approved",
    RESERVED: "Reserved at Pharmacy",
    DISPENSED: "Dispensed",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        map[s] || map.DRAFT
      }`}
    >
      {s === "APPROVED" || s === "DISPENSED" ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : (
        <Clock className="h-3.5 w-3.5" />
      )}
      {labelMap[s] || status}
    </span>
  );
}

export function InventoryStatusBadge({ status }) {
  const map = {
    Available: "border-teal-300 bg-teal-50 text-teal-800",
    "Low stock": "border-amber-300 bg-amber-50 text-amber-800",
    "Out of stock": "border-red-300 bg-red-50 text-red-800",
    Reserved: "border-indigo-300 bg-indigo-50 text-indigo-800",
    Expired: "border-red-400 bg-red-100 text-red-900",
    "Verification required": "border-amber-400 bg-amber-100 text-amber-900",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        map[status] || "border-slate-300 bg-slate-100 text-slate-700"
      }`}
    >
      <PackageCheck className="h-3 w-3" />
      {status}
    </span>
  );
}

export function VerificationBadge({ status }) {
  const map = {
    Verified: "border-teal-400 bg-teal-50 text-teal-900",
    Expired: "border-red-400 bg-red-100 text-red-900",
    "Batch mismatch": "border-red-400 bg-red-50 text-red-800",
    "Unknown batch": "border-red-400 bg-red-50 text-red-800",
    "Tampered QR": "border-red-500 bg-red-100 text-red-950",
    "Duplicate Scan / Counterfeit Alert": "border-red-500 bg-red-100 text-red-950",
    "Verification required": "border-amber-400 bg-amber-50 text-amber-900",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
        map[status] || "border-slate-300 bg-slate-100 text-slate-800"
      }`}
    >
      {status === "Verified" ? (
        <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
      ) : (
        <ShieldAlert className="h-3.5 w-3.5 text-red-700" />
      )}
      {status}
    </span>
  );
}
