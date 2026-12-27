"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Printer,
  ShieldAlert,
  ShieldCheck,
  PackageSearch,
} from "lucide-react";
import QrCodeSvg from "@/components/QrCodeSvg";
import AuditTimeline from "@/components/AuditTimeline";
import { RiskBadge, RxStatusBadge } from "@/components/StatusBadges";
import { MEDICAL_DISCLAIMER } from "@/lib/seed-data";

function DigitalPrescriptionContent() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const verifiedByQr = searchParams.get("verified") === "qr";
  const sigParam = searchParams.get("sig") || "";

  const [rx, setRx] = useState(null);
  const [sigCheck, setSigCheck] = useState(null);
  const [qrUrl, setQrUrl] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = sigParam ? `?sig=${encodeURIComponent(sigParam)}` : "";
    fetch(`/api/prescriptions/${id}${query}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setRx(data.prescription || null);
        setSigCheck(data.qrSignatureCheck || null);
        if (typeof window !== "undefined" && data.prescription) {
          const payload =
            data.prescription.qrPayload ||
            `/prescriptions/${data.prescription.id}/digital?verified=qr`;
          setQrUrl(`${window.location.origin}${payload}`);
        }
      })
      .finally(() => setLoading(false));
  }, [id, sigParam]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-600">Loading digital prescription...</div>;
  }

  if (!rx) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Digital prescription not found.
      </div>
    );
  }

  const isApproved = Boolean(rx.approvedAt);
  const sigTampered = sigCheck?.provided && !sigCheck?.valid;
  const sigVerified = sigCheck?.provided && sigCheck?.valid;

  return (
    <div className="space-y-6">
      {/* Verification Banner */}
      {sigTampered ? (
        <div className="rounded-xl border-2 border-red-400 bg-red-50 p-4 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-red-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-red-950">
                TAMPERED QR SIGNATURE ALERT — Verification Failed
              </h2>
              <p className="text-xs text-red-900">
                The HMAC-SHA256 signature on this QR link does not match prescription{" "}
                <strong>{rx.rxCode}</strong>. Do not dispense until verified directly with the doctor.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {isApproved ? (
        <div className="rounded-xl border border-teal-400 bg-teal-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-teal-950">
                {sigVerified
                  ? "HMAC-Signed QR Digital Prescription Verified — Authentic Record"
                  : verifiedByQr
                    ? "QR Digital Prescription Verified — Safety-Validated Record"
                    : "Safety-Validated Digital Prescription Ready"}
              </h2>
              <p className="text-xs text-teal-900">
                Prescription <strong>{rx.rxCode}</strong> was reviewed and approved by{" "}
                <strong>{rx.doctor?.name}</strong> on{" "}
                {new Date(rx.approvedAt).toLocaleString()}.
                {rx.qrSignature ? (
                  <span className="ml-2 font-mono text-[11px] bg-white/80 border border-teal-300 rounded px-1.5 py-0.5">
                    HMAC: {rx.qrSignature}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <a
              href={`/api/prescriptions/${rx.id}/pdf`}
              download={`${rx.rxCode}.pdf`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Digital Rx
            </button>
            <Link
              href={`/pharmacy/verify?rx=${rx.rxCode}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#16365d]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Verify Batch &amp; Dispense
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
            <ShieldAlert className="h-5 w-5" />
            This prescription is NOT yet approved by a doctor and cannot be dispensed.
          </div>
          <Link
            href={`/prescriptions/${rx.id}/analysis`}
            className="rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
          >
            Return to Safety Analysis
          </Link>
        </div>
      )}

      {/* Official Digital Prescription Document Card */}
      <section className="rounded-2xl border-2 border-[#0F2744] bg-white overflow-hidden shadow-xs">
        <div className="bg-[#0F2744] text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-300" />
              <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
                RxGuard Safety-Validated Digital Prescription
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold font-mono">{rx.rxCode}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={rx.riskLevel} />
            <RxStatusBadge status={rx.status} />
          </div>
        </div>

        <div className="p-6 grid lg:grid-cols-12 gap-6">
          {/* Metadata + Medicines */}
          <div className="lg:col-span-8 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="space-y-1">
                <div className="font-bold uppercase text-slate-500">Patient Details</div>
                <div className="text-sm font-bold text-[#0F2744]">{rx.patient?.name}</div>
                <div className="text-slate-600">
                  Age {rx.patient?.age} · {rx.patient?.gender}
                </div>
                <div className="text-slate-700">
                  <strong>Allergies:</strong>{" "}
                  {rx.patient?.allergies?.length
                    ? rx.patient.allergies.map((a) => a.allergen).join(", ")
                    : "None recorded"}
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-bold uppercase text-slate-500">Prescribing Physician</div>
                <div className="text-sm font-bold text-[#0F2744]">{rx.doctor?.name}</div>
                <div className="text-slate-600">
                  {rx.doctor?.specialty} · License {rx.doctor?.licenseNumber}
                </div>
                <div className="text-slate-700">
                  <strong>Approval Timestamp:</strong>{" "}
                  {rx.approvedAt ? new Date(rx.approvedAt).toLocaleString() : "Pending approval"}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#0F2744] mb-2">
                Safety-Validated Medications
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                    <tr>
                      <th className="p-3">Medicine</th>
                      <th className="p-3">Strength</th>
                      <th className="p-3">Dosage</th>
                      <th className="p-3">Frequency</th>
                      <th className="p-3">Duration</th>
                      <th className="p-3">Instructions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rx.items.map((it) => (
                      <tr key={it.id}>
                        <td className="p-3 font-bold text-slate-900">
                          {it.normalizedName || it.rawName}
                        </td>
                        <td className="p-3">{it.strength || "—"}</td>
                        <td className="p-3">{it.dosage || "—"}</td>
                        <td className="p-3">{it.frequency || "—"}</td>
                        <td className="p-3">{it.duration || "—"}</td>
                        <td className="p-3 text-slate-600">{it.instructions || "As directed"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <div>
                <strong>Safety Review Status:</strong> {rx.summary?.approvalStatus} (
                {rx.summary?.highRiskCount} high-risk, {rx.summary?.warningCount} warnings,{" "}
                {rx.summary?.passedCount} passed checks)
              </div>
              {rx.doctorNotes ? (
                <div>
                  <strong>Doctor Notes:</strong> {rx.doctorNotes}
                </div>
              ) : null}
              <div className="text-slate-500 pt-1">{MEDICAL_DISCLAIMER}</div>
            </div>
          </div>

          {/* QR Code Panel */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
            {qrUrl ? (
              <QrCodeSvg
                value={qrUrl}
                label={`Verify ${rx.rxCode}`}
                size={190}
              />
            ) : null}
            <div className="text-center space-y-1">
              <div className="text-xs font-bold text-[#0F2744]">
                Prescription ID: {rx.rxCode}
              </div>
              <p className="text-[11px] text-slate-600 max-w-xs">
                Scanning this QR opens RxGuard&apos;s digital prescription verification screen to confirm doctor approval before dispensing.
              </p>
            </div>
            <div className="w-full space-y-2 no-print">
              <Link
                href={`/pharmacy/inventory?q=${encodeURIComponent(rx.items[0]?.normalizedName || "")}`}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2744] hover:bg-slate-100"
              >
                <PackageSearch className="h-3.5 w-3.5" />
                Check Pharmacy Availability
              </Link>
              {isApproved ? (
                <Link
                  href={`/pharmacy/verify?rx=${rx.rxCode}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2744] px-3 py-2 text-xs font-semibold text-white hover:bg-[#16365d]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Open Pharmacy Verification
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Audit Timeline */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-[#0F2744]">Prescription Audit Timeline</h2>
        <AuditTimeline auditEvents={rx.auditEvents || []} />
      </section>
    </div>
  );
}

export default function DigitalPrescriptionPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading QR prescription...</div>}>
      <DigitalPrescriptionContent />
    </Suspense>
  );
}
