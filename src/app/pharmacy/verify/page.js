"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import QrScannerInput from "@/components/QrScannerInput";
import { VerificationBadge } from "@/components/StatusBadges";

const DEMO_BATCH_CHIPS = [
  { label: "Expired Warfarin (WAR-2024-102)", batch: "WAR-2024-102", med: "Warfarin", tone: "red" },
  { label: "Valid Warfarin (WAR-2026-881)", batch: "WAR-2026-881", med: "Warfarin", tone: "teal" },
  { label: "Valid Metformin (MET-2026-712)", batch: "MET-2026-712", med: "Metformin", tone: "teal" },
  { label: "Valid Paracetamol (PCM-2026-410)", batch: "PCM-2026-410", med: "Paracetamol", tone: "teal" },
  { label: "Valid Pantoprazole (PAN-2026-205)", batch: "PAN-2026-205", med: "Pantoprazole", tone: "teal" },
  { label: "Batch Mismatch (AMX-2026-999 vs Warfarin)", batch: "AMX-2026-999", med: "Warfarin", tone: "amber" },
  { label: "Verification Required (MET-2026-REV)", batch: "MET-2026-REV", med: "Metformin", tone: "amber" },
  { label: "Unknown Batch (FAKE-999)", batch: "FAKE-999", med: "Warfarin", tone: "red" },
];

function MedicineVerificationContent() {
  const searchParams = useSearchParams();
  const initialRx = searchParams.get("rx") || "";
  const initialPharmacyId = searchParams.get("pharmacyId") || "pharm-medcare";

  const [prescriptions, setPrescriptions] = useState([]);
  const [selectedRxCode, setSelectedRxCode] = useState(initialRx);
  const [pharmacyId, setPharmacyId] = useState(initialPharmacyId);
  const [expectedMedicineName, setExpectedMedicineName] = useState("");
  const [qrOrBatchInput, setQrOrBatchInput] = useState("");
  const [serialUnit, setSerialUnit] = useState("");
  const [batches, setBatches] = useState([]);
  const [result, setResult] = useState(null);
  const [verifiedMap, setVerifiedMap] = useState({});
  const [logs, setLogs] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadContext = useCallback(async () => {
    const [rxRes, vRes] = await Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }),
      fetch("/api/verify", { cache: "no-store" }),
    ]);
    const rxData = await rxRes.json();
    const vData = await vRes.json();
    const allRx = rxData.prescriptions || [];
    setPrescriptions(allRx);
    setBatches(vData.batches || []);
    setLogs(vData.logs || []);
    setSelectedRxCode((prev) => {
      if (prev) return prev;
      const approved = allRx.find((r) => r.status === "APPROVED" || r.status === "RESERVED");
      return approved?.rxCode || allRx[0]?.rxCode || "";
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/prescriptions", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/verify", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([rxData, vData]) => {
        if (!active) return;
        const allRx = rxData.prescriptions || [];
        setPrescriptions(allRx);
        setBatches(vData.batches || []);
        setLogs(vData.logs || []);
        setSelectedRxCode((prev) => {
          if (prev) return prev;
          const approved = allRx.find((r) => r.status === "APPROVED" || r.status === "RESERVED");
          return approved?.rxCode || allRx[0]?.rxCode || "";
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeRx =
    prescriptions.find((r) => r.rxCode === selectedRxCode || r.id === selectedRxCode) || null;

  const runVerification = async (overrideInput, overrideMed, overrideSerial) => {
    const input = overrideInput ?? qrOrBatchInput;
    const med = overrideMed ?? expectedMedicineName;
    const serial = overrideSerial !== undefined ? overrideSerial : serialUnit;
    setBusy(true);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrOrBatchInput: input,
          serialUnit: serial,
          expectedMedicineName: med,
          rxId: activeRx?.rxCode || "",
          pharmacyId,
        }),
      });
      const data = await res.json();
      setResult(data);
      if (data.verified && data.medicine && data.batch) {
        setVerifiedMap((prev) => ({
          ...prev,
          [data.medicine.genericName]: data.batch.batchNumber,
        }));
      }
      await loadContext();
    } finally {
      setBusy(false);
    }
  };

  const verifiedQueryParam = encodeURIComponent(JSON.stringify(verifiedMap));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">
            Medicine Authenticity &amp; Expiry Verification (P15)
          </h1>
          <p className="text-sm text-slate-600">
            Scan QR / barcode or enter batch number manually. Dispensing is blocked automatically for expired, mismatched, unknown, or unapproved items.
          </p>
        </div>

        {activeRx && (activeRx.status === "APPROVED" || activeRx.status === "RESERVED") ? (
          <Link
            href={`/pharmacy/dispense?rx=${activeRx.rxCode}&pharmacyId=${pharmacyId}&verified=${verifiedQueryParam}`}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <ClipboardCheck className="h-4 w-4" />
            Proceed to Dispensing ({Object.keys(verifiedMap).length} Verified)
          </Link>
        ) : null}
      </div>

      {/* Verification Form Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="grid md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Target Prescription ID
            </label>
            <select
              value={selectedRxCode}
              onChange={(e) => {
                setSelectedRxCode(e.target.value);
                setExpectedMedicineName("");
                setResult(null);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono font-semibold text-[#0F2744]"
            >
              <option value="">Standalone Batch Check (No Rx)</option>
              {prescriptions.map((r) => (
                <option key={r.id} value={r.rxCode}>
                  {r.rxCode} — {r.patient?.name} ({r.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Expected Medicine
            </label>
            <select
              value={expectedMedicineName}
              onChange={(e) => setExpectedMedicineName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Match Any Medicine on Prescription</option>
              {(activeRx?.items || []).map((it) => (
                <option key={it.id} value={it.normalizedName}>
                  {it.normalizedName} ({it.strength})
                </option>
              ))}
              <option value="Warfarin">Warfarin</option>
              <option value="Paracetamol">Paracetamol</option>
              <option value="Pantoprazole">Pantoprazole</option>
              <option value="Metformin">Metformin</option>
              <option value="Atorvastatin">Atorvastatin</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Scanner Pharmacy Location
            </label>
            <select
              value={pharmacyId}
              onChange={(e) => setPharmacyId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="pharm-medcare">MedCare Central (Indiranagar)</option>
              <option value="pharm-apollo">Apollo Wellness Hub (Koramangala)</option>
              <option value="pharm-healthfirst">HealthFirst (Whitefield)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Pack Serial Unit (Anti-Clone)
            </label>
            <input
              value={serialUnit}
              onChange={(e) => setSerialUnit(e.target.value)}
              placeholder="e.g. UNIT-001 or UNIT-CLONE-99"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase text-slate-600">
            Signed QR Payload or Manual Batch Number Fallback
          </label>
          <QrScannerInput
            value={qrOrBatchInput}
            onChange={setQrOrBatchInput}
            onDetected={(val) => runVerification(val, expectedMedicineName)}
          />
          <div className="flex flex-wrap justify-between items-center gap-3 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {DEMO_BATCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setQrOrBatchInput(chip.batch);
                    setExpectedMedicineName(chip.med);
                    setSerialUnit("");
                    runVerification(chip.batch, chip.med, "");
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    chip.tone === "red"
                      ? "border-red-300 bg-red-50 text-red-800 hover:bg-red-100"
                      : chip.tone === "amber"
                        ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        : "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              {(() => {
                const warBatch = batches.find((b) => b.batchNumber === "WAR-2026-881");
                if (!warBatch?.qrSignature) return null;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setQrOrBatchInput(warBatch.qrSignature);
                        setExpectedMedicineName("Warfarin");
                        setSerialUnit("UNIT-001");
                        runVerification(warBatch.qrSignature, "Warfarin", "UNIT-001");
                      }}
                      className="rounded-full border border-teal-400 bg-teal-100 px-2.5 py-1 text-[11px] font-bold text-teal-900 hover:bg-teal-200"
                    >
                      Signed HMAC QR (WAR-2026-881)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tampered = warBatch.qrSignature.replace(/[A-F0-9]{4}$/, "DEAD");
                        setQrOrBatchInput(tampered);
                        setExpectedMedicineName("Warfarin");
                        setSerialUnit("UNIT-001");
                        runVerification(tampered, "Warfarin", "UNIT-001");
                      }}
                      className="rounded-full border border-red-400 bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-900 hover:bg-red-200"
                    >
                      Tampered HMAC QR
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQrOrBatchInput("WAR-2026-881");
                        setExpectedMedicineName("Warfarin");
                        setSerialUnit("UNIT-CLONE-99");
                        runVerification("WAR-2026-881", "Warfarin", "UNIT-CLONE-99");
                      }}
                      className="rounded-full border border-red-400 bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-900 hover:bg-red-200"
                    >
                      Duplicate Scan (UNIT-CLONE-99)
                    </button>
                  </>
                );
              })()}
            </div>

            <button
              type="button"
              disabled={busy || !qrOrBatchInput.trim()}
              onClick={() => runVerification()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2744] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16365d] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-teal-300" />
              {busy ? "Verifying..." : "Verify Batch"}
            </button>
          </div>
        </div>
      </section>

      {/* Verification Result Card */}
      {result ? (
        <section
          className={`rounded-xl border-2 p-5 space-y-4 ${
            result.verified
              ? "border-teal-400 bg-teal-50/70"
              : "border-red-400 bg-red-50/80"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {result.verified ? (
                <CheckCircle2 className="h-7 w-7 text-teal-700" />
              ) : (
                <XCircle className="h-7 w-7 text-red-700" />
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {result.verified
                    ? "Verified Authentic & Unexpired — Safe to Dispense"
                    : "DISPENSING BLOCKED — Verification Failed"}
                </h2>
                <p className="text-xs text-slate-700">
                  {result.blockedReason || "Medicine name, manufacturer, batch number, and expiry date all passed verification."}
                </p>
              </div>
            </div>
            <VerificationBadge status={result.resultStatus} />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-lg border border-slate-200 bg-white p-4 text-xs">
            <div>
              <div className="text-slate-500 font-semibold">Batch Number</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {result.log?.batchNumber}
              </div>
            </div>
            <div>
              <div className="text-slate-500 font-semibold">Medicine Match</div>
              <div className="font-bold text-slate-900 mt-0.5">{result.log?.medicineName}</div>
            </div>
            <div>
              <div className="text-slate-500 font-semibold">Manufacturer</div>
              <div className="font-bold text-slate-900 mt-0.5">{result.log?.manufacturer}</div>
            </div>
            <div>
              <div className="text-slate-500 font-semibold">Expiry Date</div>
              <div
                className={`font-mono font-bold mt-0.5 ${
                  result.resultStatus === "Expired" ? "text-red-700" : "text-teal-800"
                }`}
              >
                {result.log?.expiryDate}
              </div>
            </div>
            <div>
              <div className="text-slate-500 font-semibold">HMAC QR Signature</div>
              <div className="font-bold mt-0.5 text-slate-800">
                {result.hmacVerified ? (
                  <span className="text-teal-700">HMAC Verified</span>
                ) : result.resultStatus === "Tampered QR" ? (
                  <span className="text-red-700">Signature Failed</span>
                ) : (
                  "Manual Batch Entry"
                )}
              </div>
            </div>
            <div>
              <div className="text-slate-500 font-semibold">Serial Unit Check</div>
              <div className="font-mono font-semibold mt-0.5 text-slate-800">
                {result.serialUnit || "Not specified"}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Verification Logs Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#0F2744]" />
            Recent Medicine Verification Logs ({logs.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Rx Code</th>
                <th className="p-3">Batch Number</th>
                <th className="p-3">Medicine</th>
                <th className="p-3">Expiry</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reason / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="p-3 text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3 font-mono font-semibold">{log.rxCode || "—"}</td>
                  <td className="p-3 font-mono font-bold text-[#0F2744]">{log.batchNumber}</td>
                  <td className="p-3">{log.medicineName}</td>
                  <td className="p-3 font-mono">{log.expiryDate}</td>
                  <td className="p-3">
                    <VerificationBadge status={log.resultStatus} />
                  </td>
                  <td className="p-3 text-slate-600">
                    {log.blockedReason || "Passed authenticity & expiry check"}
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

export default function MedicineVerificationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading batch verifier...</div>}>
      <MedicineVerificationContent />
    </Suspense>
  );
}
