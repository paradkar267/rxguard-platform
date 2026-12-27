// Pure-JS PDF 1.4 generator for RxGuard digital prescriptions and sample Rx sheets.
// Produces valid PDF bytes (%PDF-1.4, Helvetica font, xref table, %%EOF) usable in both browser & Node.js.

import { MEDICAL_DISCLAIMER } from "./seed-data.js";

function escapePdfText(str) {
  return String(str ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(text, maxChars = 84) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += " " + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildPdfFromLines(lines = []) {
  const streamOps = ["BT", "/F1 11 Tf", "50 760 Td", "15 TL"];
  lines.forEach((rawLine, idx) => {
    const safe = escapePdfText(rawLine);
    if (idx === 0) {
      streamOps.push(`(${safe}) Tj`);
    } else {
      streamOps.push(`T* (${safe}) Tj`);
    }
  });
  streamOps.push("ET");
  const contentStream = streamOps.join("\n");
  const streamLen = new TextEncoder().encode(contentStream).length;

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${streamLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  const encoder = new TextEncoder();
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(pdf);
}

export function generatePrescriptionPdf(rx) {
  if (!rx) throw new Error("Prescription is required to generate PDF.");
  const lines = [
    "RxGuard - Safety-Validated Digital Prescription (Demonstration)",
    "================================================================",
    `Prescription ID: ${rx.rxCode}`,
    `Status: ${rx.summary?.approvalStatus || rx.status}`,
    `Risk Classification: ${rx.riskLevel}`,
    `Approval Timestamp: ${rx.approvedAt ? new Date(rx.approvedAt).toISOString() : "Pending Approval"}`,
    `Patient: ${rx.patient?.name || "Unknown"} (${rx.patient?.age || "-"}y, ${rx.patient?.gender || "-"})`,
    `Allergies: ${rx.patient?.allergies?.length ? rx.patient.allergies.map((a) => `${a.allergen} (${a.severity})`).join(", ") : "None recorded"}`,
    `Prescribing Doctor: ${rx.doctor?.name || "Dr. Aarav Mehta"} (${rx.doctor?.licenseNumber || "MCI-2019-44812"})`,
    `Verification QR Link: ${rx.qrPayload || `/prescriptions/${rx.id}/digital?verified=qr`}`,
    `HMAC QR Signature: ${rx.qrSignature || "Pending Approval"}`,
    "----------------------------------------------------------------",
    "Prescribed Medications:",
  ];

  (rx.items || []).forEach((it, idx) => {
    const medLine = `${idx + 1}. ${it.normalizedName || it.rawName} ${it.strength || ""} - ${it.dosage || ""} ${it.frequency || ""} x ${it.duration || ""}`.replace(/\s+/g, " ").trim();
    lines.push(...wrapLine(medLine));
    if (it.instructions) {
      lines.push(...wrapLine(`   Instructions: ${it.instructions}`));
    }
  });

  if (rx.doctorNotes) {
    lines.push("----------------------------------------------------------------");
    lines.push(...wrapLine(`Doctor Notes: ${rx.doctorNotes}`));
  }

  lines.push("----------------------------------------------------------------");
  lines.push(...wrapLine(`Disclaimer: ${MEDICAL_DISCLAIMER}`));
  return buildPdfFromLines(lines);
}

export function generateSamplePrescriptionPdf(sample) {
  const rawLines = String(sample?.rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return buildPdfFromLines([
    "RxGuard Clinic - Sample Prescription Upload Document",
    "----------------------------------------------------------------",
    ...rawLines,
    "----------------------------------------------------------------",
    ...wrapLine(`Disclaimer: ${MEDICAL_DISCLAIMER}`),
  ]);
}
