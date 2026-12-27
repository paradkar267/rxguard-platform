"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { SAMPLE_PRESCRIPTIONS } from "@/lib/seed-data";
import { generateSamplePrescriptionPdf } from "@/lib/pdf";

const EMPTY_ROW = {
  rawName: "",
  strength: "",
  dosage: "",
  frequency: "",
  duration: "",
  instructions: "",
  dispenseQuantity: 10,
};

function NewPrescriptionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialSampleId = searchParams.get("sample");
  const initialSample = SAMPLE_PRESCRIPTIONS.find((s) => s.id === initialSampleId) || null;
  const initialPatient =
    searchParams.get("patientId") || initialSample?.patientId || "pat-rohan";

  const [patients, setPatients] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [patientId, setPatientId] = useState(initialPatient);
  const [items, setItems] = useState(
    initialSample ? initialSample.items.map((i) => ({ ...i })) : [{ ...EMPTY_ROW }]
  );
  const [ocrText, setOcrText] = useState(initialSample ? initialSample.rawText : "");
  const [sourceType, setSourceType] = useState(initialSample ? "SAMPLE" : "MANUAL");
  const [doctorNotes, setDoctorNotes] = useState("");
  const [ocrStatus, setOcrStatus] = useState(
    initialSample ? `Loaded sample prescription: ${initialSample.label}` : ""
  );
  const [ocrBusy, setOcrBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fetch("/api/patients"), fetch("/api/medicines")])
      .then(async ([pRes, mRes]) => {
        const pData = await pRes.json();
        const mData = await mRes.json();
        setPatients(pData.patients || []);
        setMedicines(mData.medicines || []);
      })
      .catch(() => {});
  }, []);

  const selectedPatient = patients.find((p) => p.id === patientId) || null;

  const loadSample = (sample) => {
    setPatientId(sample.patientId);
    setItems(sample.items.map((i) => ({ ...i })));
    setOcrText(sample.rawText);
    setSourceType("SAMPLE");
    setOcrStatus(`Loaded sample: ${sample.label}. Review and edit extracted medicines below.`);
    setError("");
  };

  const downloadSampleImage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1100;
    canvas.height = 620;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0F2744";
    ctx.fillRect(0, 0, canvas.width, 84);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px Arial";
    ctx.fillText("RxGuard Clinic - Sample Prescription Sheet", 40, 52);

    ctx.fillStyle = "#111827";
    ctx.font = "22px Arial";
    const lines = [
      "Patient: Rohan Verma (54M)   |   Known Allergy: Penicillin",
      "",
      "1. Coumadin 5 mg - 5 mg Once daily (OD) x 30 days",
      "2. Brufen 400 mg - 400 mg Three times daily (TDS) x 10 days",
      "3. Dolo 650 - 650 mg Three times daily (TDS) x 5 days",
      "4. Combiflam 400 mg - 400 mg Twice daily (BD) x 5 days",
      "5. Pantocid 40 mg - 40 mg Once daily (OD) x 14 days",
    ];
    lines.forEach((line, idx) => {
      ctx.fillText(line, 45, 150 + idx * 54);
    });

    const link = document.createElement("a");
    link.download = "rxguard-sample-prescription.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const parseRawTextViaApi = async (raw, fileName = "") => {
    const res = await fetch("/api/prescriptions/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawText: raw, fileName }),
    });
    const data = await res.json();
    if (res.ok && data.items?.length > 0) {
      setItems(data.items);
      setOcrStatus(
        `Extracted ${data.items.length} medicine line(s)${fileName ? ` from ${fileName}` : ""}. Please verify and correct any field manually.`
      );
    } else {
      setOcrStatus(
        "Extraction completed, but structured lines could not be auto-parsed. Please enter or adjust rows manually below."
      );
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setOcrBusy(true);
    setSourceType("UPLOAD");
    setOcrStatus(`Processing "${file.name}"...`);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".txt") || lower.endsWith(".csv") || lower.endsWith(".pdf")) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/prescriptions/upload", { method: "POST", body: fd });
        const data = await res.json();
        setOcrText(data.rawText || "");
        if (data.items?.length > 0) {
          setItems(data.items);
          setOcrStatus(
            `Extracted ${data.items.length} medicine(s) from ${file.name}. Review and correct fields below.`
          );
        } else {
          setOcrStatus(
            `No readable text stream found in ${file.name} (scanned PDFs require image OCR or manual entry below).`
          );
        }
      } else if (file.type.startsWith("image/")) {
        setOcrStatus(`Running browser Tesseract OCR on "${file.name}"...`);
        const { recognize } = await import("tesseract.js");
        const ocrPromise = recognize(file, "eng", {
          logger: (m) => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              setOcrStatus(`OCR scanning (${Math.round(m.progress * 100)}%)...`);
            }
          },
        });
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("OCR timed out")), 25000)
        );
        const result = await Promise.race([ocrPromise, timeoutPromise]);
        const text = result?.data?.text || "";
        setOcrText(text);
        await parseRawTextViaApi(text, file.name);
      } else {
        setOcrStatus("Unsupported file type. Upload PNG, JPG, PDF, or TXT.");
      }
    } catch {
      setOcrStatus(
        "Browser OCR could not fetch traineddata or timed out offline. You can paste text below, load a sample, or edit medicines manually."
      );
    } finally {
      setOcrBusy(false);
    }
  };

  const updateRow = (index, field, val) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  const addRow = () => setItems((prev) => [...prev, { ...EMPTY_ROW }]);
  const removeRow = (index) =>
    setItems((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));

  const getNormHint = (rawName) => {
    const q = String(rawName || "").trim().toLowerCase();
    if (!q) return null;
    return medicines.find(
      (m) =>
        m.genericName.toLowerCase() === q ||
        (m.brandNames || []).some((b) => b.toLowerCase() === q)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          items,
          ocrSourceText: ocrText || null,
          sourceType,
          doctorNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not analyse prescription.");
        return;
      }
      router.push(`/prescriptions/${data.prescription.id}/analysis`);
    } catch {
      setError("Network error creating prescription.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Progress Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">
            Create &amp; Analyse Prescription
          </h1>
          <p className="text-sm text-slate-600">
            Enter medicines manually, upload a prescription image/PDF for OCR extraction, or select a seeded demo case.
          </p>
        </div>
        <div className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
          Step 1 of 4: Entry &amp; Extraction → Safety Check → Doctor Approval → QR Rx
        </div>
      </div>

      {/* Patient Selection & Allergy Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid md:grid-cols-2 gap-4 items-start">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Select Patient Profile
            </label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-[#0F2744] focus:outline-none"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.age}y, {p.gender}) — {p.conditions || "No conditions"}
                </option>
              ))}
            </select>
          </div>

          {selectedPatient ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F2744]">{selectedPatient.name}</span>
                {selectedPatient.allergies?.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 font-bold text-red-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Allergy: {selectedPatient.allergies.map((a) => a.allergen).join(", ")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    No Recorded Allergies
                  </span>
                )}
              </div>
              <p className="text-slate-700">
                <strong>Conditions:</strong> {selectedPatient.conditions || "None"}
              </p>
              <p className="text-slate-700">
                <strong>Active Medications:</strong> {selectedPatient.currentMedications || "None"}
              </p>
            </div>
          ) : null}
        </div>
      </section>

      {/* Sample Selector + Upload / OCR Panel */}
      <section className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-600" />
            Quick-Load Sample Prescriptions
          </h2>
          <p className="text-xs text-slate-600">
            Select a sample prescription to test interaction checking, duplicate ingredient alerts, or allergy conflicts immediately.
          </p>
          <div className="space-y-2">
            {SAMPLE_PRESCRIPTIONS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => loadSample(sample)}
                className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 hover:border-[#0F2744] hover:bg-slate-100/70 p-3 transition-colors"
              >
                <div className="text-xs font-bold text-[#0F2744]">{sample.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-600">{sample.description}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F2744] flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#0F2744]" />
              Upload Prescription Image / PDF (OCR + Manual Correction)
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={downloadSampleImage}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <Download className="h-3.5 w-3.5" />
                Sample Rx PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  const pdfBytes = generateSamplePrescriptionPdf(SAMPLE_PRESCRIPTIONS[0]);
                  const blob = new Blob([pdfBytes], { type: "application/pdf" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "rxguard-sample-prescription.pdf";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2744] hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                Sample Rx PDF
              </button>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 cursor-pointer hover:border-[#0F2744]">
            {ocrBusy ? (
              <Loader2 className="h-6 w-6 animate-spin text-[#0F2744]" />
            ) : (
              <FileText className="h-6 w-6 text-slate-500" />
            )}
            <span className="mt-1.5 text-xs font-semibold text-[#0F2744]">
              {ocrBusy ? "Running OCR..." : "Click to upload PNG, JPG, PDF, or TXT"}
            </span>
            <span className="text-[11px] text-slate-500">
              Extracts medicines into the editable table below for doctor verification
            </span>
            <input
              type="file"
              accept="image/*,.pdf,.txt,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {ocrStatus ? (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
              {ocrStatus}
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600">
                Extracted / Raw Prescription Text (Editable)
              </label>
              <button
                type="button"
                onClick={() => parseRawTextViaApi(ocrText)}
                disabled={!ocrText.trim()}
                className="text-xs font-semibold text-[#0F2744] hover:underline disabled:opacity-40"
              >
                Re-parse Text into Rows
              </button>
            </div>
            <textarea
              rows={3}
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              placeholder="OCR text appears here, or paste prescription lines like: Coumadin 5 mg - 5 mg Once daily (OD) x 30 days"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-800"
            />
          </div>
        </div>
      </section>

      {/* Editable Medicines Table (Manual Entry + OCR Correction) */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0F2744]">
              Prescribed Medicines (Review &amp; Correct Before Analysis)
            </h2>
            <p className="text-xs text-slate-600">
              Recognized brand names (e.g. Coumadin, Brufen, Dolo 650, Combiflam, Augmentin) normalize automatically against the demo formulary.
            </p>
          </div>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2744] hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Medicine Row
          </button>
        </div>

        <datalist id="demo-medicines-list">
          {medicines.flatMap((m) => [m.genericName, ...(m.brandNames || [])]).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        {error ? (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-2.5 py-2.5">Medicine Name *</th>
                <th className="px-2.5 py-2.5">Strength</th>
                <th className="px-2.5 py-2.5">Dosage</th>
                <th className="px-2.5 py-2.5">Frequency</th>
                <th className="px-2.5 py-2.5">Duration</th>
                <th className="px-2.5 py-2.5">Qty</th>
                <th className="px-2.5 py-2.5">Instructions</th>
                <th className="px-2.5 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((row, idx) => {
                const norm = getNormHint(row.rawName);
                return (
                  <tr key={idx} className="align-top">
                    <td className="p-2 min-w-[180px]">
                      <input
                        list="demo-medicines-list"
                        placeholder="e.g. Coumadin or Warfarin"
                        value={row.rawName}
                        onChange={(e) => updateRow(idx, "rawName", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                      />
                      {norm ? (
                        <div className="mt-1 text-[11px] text-teal-700 font-medium">
                          Normalized: {norm.genericName}
                        </div>
                      ) : row.rawName.trim() ? (
                        <div className="mt-1 text-[11px] text-amber-700">
                          Not in demo formulary (will flag check)
                        </div>
                      ) : null}
                    </td>
                    <td className="p-2 min-w-[100px]">
                      <input
                        placeholder="e.g. 5 mg"
                        value={row.strength}
                        onChange={(e) => updateRow(idx, "strength", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[100px]">
                      <input
                        placeholder="e.g. 5 mg"
                        value={row.dosage}
                        onChange={(e) => updateRow(idx, "dosage", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[155px]">
                      <input
                        placeholder="e.g. Once daily (OD)"
                        value={row.frequency}
                        onChange={(e) => updateRow(idx, "frequency", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[100px]">
                      <input
                        placeholder="e.g. 30 days"
                        value={row.duration}
                        onChange={(e) => updateRow(idx, "duration", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 w-16">
                      <input
                        type="number"
                        min="1"
                        value={row.dispenseQuantity ?? 10}
                        onChange={(e) => updateRow(idx, "dispenseQuantity", Number(e.target.value))}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[160px]">
                      <input
                        placeholder="Take after food"
                        value={row.instructions}
                        onChange={(e) => updateRow(idx, "instructions", e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        title="Remove row"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 items-end pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Doctor Clinical Notes (Optional)
            </label>
            <input
              placeholder="e.g. Evaluate knee pain alternatives given atrial fibrillation anticoagulation"
              value={doctorNotes}
              onChange={(e) => setDoctorNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2744] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#16365d] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-teal-300" />
              )}
              {submitting ? "Analysing Safety..." : "Run Clinical Safety Analysis"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function NewPrescriptionPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading prescription editor...</div>}>
      <NewPrescriptionContent />
    </Suspense>
  );
}
