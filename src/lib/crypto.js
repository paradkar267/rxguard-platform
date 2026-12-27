import crypto from "node:crypto";

// ponytail: demo secret fallback keeps zero-config startup working; override via RXGUARD_HMAC_SECRET in production.
const HMAC_SECRET = process.env.RXGUARD_HMAC_SECRET || "rxguard-demo-hmac-secret-2026";

function hmac16(payload) {
  return crypto.createHmac("sha256", HMAC_SECRET).update(payload).digest("hex").slice(0, 16).toUpperCase();
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signRxToken({ rxId, rxCode, approvedAt }) {
  const canonical = `RX|${rxId}|${rxCode}|${approvedAt || ""}`;
  return hmac16(canonical);
}

export function verifyRxToken({ rxId, rxCode, approvedAt }, sig) {
  if (!sig) return { provided: false, valid: false };
  const expected = signRxToken({ rxId, rxCode, approvedAt });
  return { provided: true, valid: safeEqual(String(sig).toUpperCase(), expected) };
}

export function signBatchPayload({
  batchNumber,
  medicineName,
  manufacturer,
  expiryDate,
  serialUnit = "UNIT-001",
}) {
  const canonical = `${batchNumber}|${medicineName}|${manufacturer}|${expiryDate}|${serialUnit}`;
  const sig = hmac16(canonical);
  return `RXG-BATCH|${canonical}|${sig}`;
}

export function verifyBatchSignature({
  batchNumber,
  medicineName,
  manufacturer,
  expiryDate,
  serialUnit,
  sig,
}) {
  if (!sig) return { signed: false, valid: true };
  const canonical = `${batchNumber}|${medicineName}|${manufacturer}|${expiryDate}|${serialUnit || "UNIT-001"}`;
  const expected = hmac16(canonical);
  return { signed: true, valid: safeEqual(String(sig).toUpperCase(), expected) };
}
