"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { RiskBadge, RxStatusBadge } from "@/components/StatusBadges";
import { MEDICAL_DISCLAIMER } from "@/lib/seed-data";

export default function PrescriptionAnalysisPage() {
  const { id } = useParams();
  const router = useRouter();

  const [rx, setRx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(false);
  const [editItems, setEditItems] = useState([]);
  const [commentByAlert, setCommentByAlert] = useState({});
  const [doctorNotes, setDoctorNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/prescriptions/${id}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Could not load prescription.");
          return;
        }
        setRx(data.prescription);
        setEditItems(data.prescription.items || []);
        setDoctorNotes(data.prescription.doctorNotes || "");
      })
      .catch(() => {
        if (active) setError("Network error loading prescription.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleAcknowledge = async (alertId) => {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/prescriptions/${id}/alerts/${alertId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorComment:
            commentByAlert[alertId] ||
            "Reviewed clinically by prescribing physician; monitoring plan documented.",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not acknowledge alert.");
        return;
      }
      setRx(data.prescription);
      setFeedback("Alert review status updated by doctor.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdits = async () => {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/prescriptions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: editItems, doctorNotes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not re-analyse edited prescription.");
        return;
      }
      setRx(data.prescription);
      setEditItems(data.prescription.items || []);
      setEditing(false);
      setFeedback("Prescription updated and clinical safety checks re-run.");
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/prescriptions/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorNotes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Approval blocked by safety policy.");
        return;
      }
      router.push(`/prescriptions/${id}/digital`);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-slate-600">Running clinical safety view...</div>;
  }

  if (!rx) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error || "Prescription not found."}
      </div>
    );
  }

  const summary = rx.summary || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F2744]">
              Prescription Safety Analysis · {rx.rxCode}
            </h1>
            <RiskBadge level={rx.riskLevel} />
            <RxStatusBadge status={rx.status} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Patient: <strong className="text-slate-900">{rx.patient?.name}</strong> ({rx.patient?.age}y,{" "}
            {rx.patient?.gender}) · Allergies:{" "}
            <strong className={rx.patient?.allergies?.length ? "text-red-700" : "text-teal-700"}>
              {rx.patient?.allergies?.length
                ? rx.patient.allergies.map((a) => `${a.allergen} (${a.severity})`).join(", ")
                : "None recorded"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/prescriptions/${rx.id}`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Detail &amp; Audit Trail
          </Link>
          {rx.approvedAt ? (
            <Link
              href={`/prescriptions/${rx.id}/digital`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <QrCode className="h-4 w-4" />
              Open QR Digital Prescription
            </Link>
          ) : null}
        </div>
      </div>

      {/* Step Progress Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold">
        <div className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-teal-900">
          1. Created &amp; Normalized
        </div>
        <div className="rounded-lg border border-[#0F2744] bg-[#0F2744] px-3 py-2 text-white">
          2. Safety Analysis &amp; Review
        </div>
        <div
          className={`rounded-lg border px-3 py-2 ${
            rx.approvedAt
              ? "border-teal-300 bg-teal-50 text-teal-900"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          3. Doctor Approval &amp; QR
        </div>
        <div
          className={`rounded-lg border px-3 py-2 ${
            rx.status === "DISPENSED"
              ? "border-teal-300 bg-teal-50 text-teal-900"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          4. Pharmacy Batch Verify &amp; Dispense
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      ) : null}

      {/* Safety Summary Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F2744]">Clinical Safety Summary</h2>
          <span className="text-xs font-semibold text-slate-600">
            Status: <strong className="text-[#0F2744]">{summary.approvalStatus}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Total Medicines</div>
            <div className="mt-1 text-2xl font-bold text-[#0F2744]">{summary.totalMedicines}</div>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-3.5">
            <div className="text-[11px] font-semibold uppercase text-red-700">High-Risk Alerts</div>
            <div className="mt-1 text-2xl font-bold text-red-700">{summary.highRiskCount}</div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
            <div className="text-[11px] font-semibold uppercase text-amber-800">Doctor Warnings</div>
            <div className="mt-1 text-2xl font-bold text-amber-800">{summary.warningCount}</div>
          </div>
          <div className="rounded-lg border border-teal-200 bg-teal-50 p-3.5">
            <div className="text-[11px] font-semibold uppercase text-teal-800">Passed Checks</div>
            <div className="mt-1 text-2xl font-bold text-teal-800">{summary.passedCount}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Unresolved Red</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {summary.unresolvedRedCount ?? 0}
            </div>
          </div>
        </div>
      </section>

      {/* Explainable Alerts Panel */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F2744]">
            Explainable Safety Alerts &amp; Verification Checks
          </h2>
          <span className="text-xs text-slate-500">
            RxGuard never substitutes or prescribes medicines autonomously — doctor review required.
          </span>
        </div>

        <div className="space-y-3">
          {(rx.alerts || []).map((al) => {
            const isRed = al.severity === "RED";
            const isAmber = al.severity === "AMBER";
            const boxStyle = isRed
              ? "border-red-300 bg-red-50/60"
              : isAmber
                ? "border-amber-300 bg-amber-50/60"
                : "border-teal-300 bg-teal-50/50";

            return (
              <div key={al.id} className={`rounded-xl border p-4 space-y-2.5 ${boxStyle}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={al.severity} />
                    <span className="text-sm font-bold text-slate-900">{al.title}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                      al.reviewStatus === "Acknowledged by Doctor"
                        ? "border-blue-300 bg-blue-50 text-blue-800"
                        : al.reviewStatus === "Passed"
                          ? "border-teal-300 bg-white text-teal-800"
                          : "border-red-300 bg-white text-red-800"
                    }`}
                  >
                    Doctor Review Status: {al.reviewStatus}
                  </span>
                </div>

                <div className="grid md:grid-cols-2 gap-3 text-xs text-slate-800">
                  <div>
                    <span className="font-bold text-slate-700">Medicines Involved: </span>
                    {(al.medicineNames || []).join(" · ")}
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Rule Source: </span>
                    {al.sourceNote}
                  </div>
                </div>

                <p className="text-xs text-slate-800 leading-relaxed">
                  <strong>Reason for Alert:</strong> {al.reason}
                </p>

                <p className="text-xs text-slate-900 leading-relaxed">
                  <strong>Recommended Action:</strong> {al.recommendedAction}
                </p>

                {al.doctorComment ? (
                  <p className="text-xs text-blue-900 bg-white/80 rounded-md px-3 py-1.5 border border-blue-200">
                    <strong>Doctor Note:</strong> {al.doctorComment}
                  </p>
                ) : null}

                {al.severity !== "GREEN" && al.reviewStatus === "Pending Review" && rx.status !== "DISPENSED" ? (
                  <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row gap-2">
                    <input
                      placeholder="Optional doctor review note (e.g. Discontinuing duplicate / monitoring INR)"
                      value={commentByAlert[al.id] || ""}
                      onChange={(e) =>
                        setCommentByAlert((prev) => ({ ...prev, [al.id]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAcknowledge(al.id)}
                      className="rounded-lg bg-[#0F2744] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#16365d] disabled:opacity-60"
                    >
                      Acknowledge Warning
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Medicines Inline to Resolve Warnings/Duplicates */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0F2744]">
              Prescribed Medicines ({rx.items.length})
            </h2>
            <p className="text-xs text-slate-600">
              Edit dosage, duration, or remove duplicate/conflicting medicines and re-run safety validation live.
            </p>
          </div>
          {rx.status !== "DISPENSED" ? (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editing ? "Close Editor" : "Edit Prescription Items"}
            </button>
          ) : null}
        </div>

        {editing ? (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
                  <tr>
                    <th className="p-2">Medicine</th>
                    <th className="p-2">Strength</th>
                    <th className="p-2">Dosage</th>
                    <th className="p-2">Frequency</th>
                    <th className="p-2">Duration</th>
                    <th className="p-2">Qty</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {editItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-2">
                        <input
                          value={it.rawName}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, rawName: e.target.value } : r))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={it.strength}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, strength: e.target.value } : r))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={it.dosage}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, dosage: e.target.value } : r))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={it.frequency}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, frequency: e.target.value } : r))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={it.duration}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, duration: e.target.value } : r))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2 w-16">
                        <input
                          type="number"
                          min="1"
                          value={it.dispenseQuantity ?? 10}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, dispenseQuantity: Number(e.target.value) } : r
                              )
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditItems((prev) =>
                              prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                            )
                          }
                          className="rounded p-1 text-red-600 hover:bg-red-50"
                          title="Remove medicine"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setEditItems((prev) => [
                    ...prev,
                    {
                      rawName: "",
                      strength: "",
                      dosage: "",
                      frequency: "",
                      duration: "",
                      instructions: "",
                      dispenseQuantity: 10,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Line
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleSaveEdits}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Save Edits &amp; Re-Run Safety Check
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
                <tr>
                  <th className="p-2.5">Entered / Normalized</th>
                  <th className="p-2.5">Active Ingredients</th>
                  <th className="p-2.5">Strength</th>
                  <th className="p-2.5">Dosage &amp; Frequency</th>
                  <th className="p-2.5">Duration</th>
                  <th className="p-2.5">Safety Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rx.items.map((it) => (
                  <tr key={it.id}>
                    <td className="p-2.5">
                      <div className="font-bold text-slate-900">{it.normalizedName || it.rawName}</div>
                      {it.rawName && it.rawName !== it.normalizedName ? (
                        <div className="text-[11px] text-slate-500">Entered as: {it.rawName}</div>
                      ) : null}
                    </td>
                    <td className="p-2.5 text-slate-700">
                      {(it.activeIngredients || []).join(", ") || "Unregistered"}
                    </td>
                    <td className="p-2.5">{it.strength || "—"}</td>
                    <td className="p-2.5">
                      {it.dosage || "—"} · {it.frequency || "—"}
                    </td>
                    <td className="p-2.5">{it.duration || "—"}</td>
                    <td className="p-2.5">
                      <RiskBadge level={it.safetyStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Doctor Final Approval Bar */}
      <section className="rounded-xl border border-slate-300 bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 flex-1">
          <label className="block text-xs font-bold uppercase text-slate-600">
            Doctor Approval Sign-Off Notes
          </label>
          <input
            value={doctorNotes}
            onChange={(e) => setDoctorNotes(e.target.value)}
            placeholder="Document clinical approval rationale or monitoring instructions..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="text-[11px] text-slate-500">{MEDICAL_DISCLAIMER}</p>
        </div>

        <div className="flex flex-col items-end gap-2">
          {!summary.canApprove && rx.status !== "APPROVED" && rx.status !== "DISPENSED" ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
              <AlertTriangle className="h-4 w-4" />
              Resolve or acknowledge all Red high-risk alerts before approving
            </div>
          ) : null}

          <button
            type="button"
            disabled={busy || !summary.canApprove || rx.status === "DISPENSED"}
            onClick={handleApprove}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-6 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:bg-slate-300 disabled:text-slate-600"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {rx.approvedAt
              ? "Re-Issue Approved QR Prescription"
              : "Approve Safety-Validated Prescription & Generate QR"}
          </button>
        </div>
      </section>
    </div>
  );
}
