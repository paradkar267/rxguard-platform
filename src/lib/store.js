import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEMO_USERS,
  DEMO_DOCTORS,
  DEMO_PATIENTS,
  DEMO_MEDICINES,
  DEMO_INTERACTION_RULES,
  DEMO_PHARMACIES,
  DEMO_BATCHES,
  DEMO_INVENTORY,
  INITIAL_PRESCRIPTIONS,
  INITIAL_VERIFICATION_LOGS,
  INITIAL_NOTIFICATIONS,
} from "./seed-data.js";
import { analyzePrescription, normalizeMedicine } from "./safety-engine.js";
import {
  signBatchPayload,
  signRxToken,
  verifyBatchSignature,
  verifyRxToken,
} from "./crypto.js";

// ponytail: single repository module supporting local JSON/memory fallback when DATABASE_URL is absent,
// and optional Prisma sync when DATABASE_URL is configured, so domain rules never drift across two backends.

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "rxguard-data")
  : path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "rxguard-state.json");

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildInitialState() {
  const batches = clone(DEMO_BATCHES).map((b) => {
    const med = DEMO_MEDICINES.find((m) => m.id === b.medicineId);
    const signedQr = signBatchPayload({
      batchNumber: b.batchNumber,
      medicineName: med?.genericName || "Medicine",
      manufacturer: b.manufacturer,
      expiryDate: b.expiryDate,
      serialUnit: "UNIT-001",
    });
    return { ...b, qrSignature: signedQr };
  });

  const prescriptions = clone(INITIAL_PRESCRIPTIONS).map((rx) => {
    if (!rx.approvedAt) return rx;
    const sig = signRxToken({ rxId: rx.id, rxCode: rx.rxCode, approvedAt: rx.approvedAt });
    return {
      ...rx,
      qrSignature: sig,
      qrPayload: `/prescriptions/${rx.id}/digital?verified=qr&sig=${sig}`,
    };
  });

  return {
    users: clone(DEMO_USERS),
    doctors: clone(DEMO_DOCTORS),
    patients: clone(DEMO_PATIENTS),
    medicines: clone(DEMO_MEDICINES),
    interactionRules: clone(DEMO_INTERACTION_RULES),
    pharmacies: clone(DEMO_PHARMACIES),
    batches,
    inventory: clone(DEMO_INVENTORY),
    prescriptions,
    verificationLogs: clone(INITIAL_VERIFICATION_LOGS),
    notifications: clone(INITIAL_NOTIFICATIONS),
    serializedScans: [
      {
        id: "scan-seed-1",
        batchNumber: "WAR-2026-881",
        serialUnit: "UNIT-CLONE-99",
        pharmacyId: "pharm-apollo",
        pharmacyName: "Apollo Wellness Hub",
        location: "80 Feet Rd, Koramangala",
        scannedAt: "2026-12-27T09:15:00.000Z",
      },
    ],
    nextRxSeq: 1002,
  };
}

function persistLocalState(state) {
  if (process.env.RXGUARD_MEMORY_ONLY === "1") return;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore disk write failure in read-only environments; globalThis still holds live state
  }
}

export function getStore() {
  if (!globalThis.__rxguardStore) {
    if (process.env.RXGUARD_MEMORY_ONLY !== "1" && fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        globalThis.__rxguardStore = JSON.parse(raw);
      } catch {
        globalThis.__rxguardStore = buildInitialState();
        persistLocalState(globalThis.__rxguardStore);
      }
    } else {
      globalThis.__rxguardStore = buildInitialState();
      persistLocalState(globalThis.__rxguardStore);
    }
  }
  if (!Array.isArray(globalThis.__rxguardStore.serializedScans)) {
    globalThis.__rxguardStore.serializedScans = buildInitialState().serializedScans;
  }
  return globalThis.__rxguardStore;
}

export function resetStore({ memoryOnly = false } = {}) {
  const fresh = buildInitialState();
  globalThis.__rxguardStore = fresh;
  if (!memoryOnly) {
    persistLocalState(fresh);
  }
  return fresh;
}

export function saveStore(state = getStore()) {
  globalThis.__rxguardStore = state;
  persistLocalState(state);
  return state;
}

// Optional Prisma helper when DATABASE_URL is explicitly configured
let prismaClientInstance = null;
export async function getOptionalPrisma() {
  if (!process.env.DATABASE_URL) return null;
  if (!prismaClientInstance) {
    const { PrismaClient } = await import("@prisma/client");
    prismaClientInstance = new PrismaClient();
  }
  return prismaClientInstance;
}

export function getStorageMode() {
  return process.env.DATABASE_URL ? "postgresql+prisma" : "local-seed-fallback";
}

function todayIsoDate(overrideToday) {
  if (overrideToday) return overrideToday;
  return new Date().toISOString().slice(0, 10);
}

function computeInventoryStatus(row, batch, overrideToday) {
  const today = todayIsoDate(overrideToday);
  if (batch && batch.expiryDate < today) return "Expired";
  if (batch && batch.authenticityStatus !== "VERIFIED") return "Verification required";
  if (row.quantityAvailable <= 0 && row.reservedQuantity > 0) return "Reserved";
  if (row.quantityAvailable <= 0) return "Out of stock";
  if (row.reservedQuantity > 0 && row.reservedForRxCode) return "Reserved";
  if (row.quantityAvailable <= (row.reorderThreshold || 15)) return "Low stock";
  return "Available";
}

// ------- Auth / Users -------
export function authenticateUser({ email, password, role }) {
  const store = getStore();
  if (role && !email) {
    const match = store.users.find((u) => u.role === role.toUpperCase());
    if (!match) return null;
    const { password: _, ...safe } = match;
    return safe;
  }
  const user = store.users.find(
    (u) => u.email.toLowerCase() === String(email || "").trim().toLowerCase()
  );
  if (!user || user.password !== password) return null;
  const { password: _, ...safe } = user;
  return safe;
}

export function getUserById(userId) {
  const store = getStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  const { password: _, ...safe } = user;
  return safe;
}

// ------- Patients -------
export function listPatients() {
  return getStore().patients;
}

export function createPatient({ name, age, gender, phone, conditions, currentMedications, allergies = [] }) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Patient name is required.");
  const numericAge = Number(age);
  if (!Number.isFinite(numericAge) || numericAge <= 0 || numericAge > 130) {
    throw new Error("Valid patient age (1-130) is required.");
  }

  const store = getStore();
  const patient = {
    id: uid("pat"),
    userId: null,
    name: cleanName,
    age: Math.round(numericAge),
    gender: String(gender || "Other").trim(),
    phone: String(phone || "").trim(),
    conditions: String(conditions || "").trim(),
    currentMedications: String(currentMedications || "").trim(),
    allergies: (allergies || [])
      .filter((a) => String(a?.allergen || "").trim())
      .map((a) => ({
        id: uid("alg"),
        allergen: String(a.allergen).trim(),
        severity: String(a.severity || "Moderate").trim(),
        reactionNote: String(a.reactionNote || "").trim(),
      })),
  };
  store.patients.unshift(patient);
  saveStore(store);
  return patient;
}

// ------- Medicines, Rules, Pharmacies -------
export function searchMedicines(query = "") {
  const store = getStore();
  const q = String(query || "").trim().toLowerCase();
  if (!q) return store.medicines;
  return store.medicines.filter((m) => {
    const hay = [m.genericName, ...(m.brandNames || []), ...(m.activeIngredients || []), m.drugClass]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export function addMedicine({ genericName, brandNames = [], activeIngredients = [], drugClass, standardStrength, maxDailyDoseMg = 2000 }) {
  const clean = String(genericName || "").trim();
  if (!clean) throw new Error("Generic name is required.");
  const store = getStore();
  const med = {
    id: uid("med"),
    genericName: clean,
    brandNames: Array.isArray(brandNames) ? brandNames : String(brandNames).split(",").map((s) => s.trim()).filter(Boolean),
    activeIngredients:
      Array.isArray(activeIngredients) && activeIngredients.length > 0
        ? activeIngredients
        : [clean],
    drugClass: String(drugClass || "General").trim(),
    standardStrength: String(standardStrength || "500 mg").trim(),
    maxDailyDoseMg: Number(maxDailyDoseMg) > 0 ? Number(maxDailyDoseMg) : 2000,
    unit: "mg",
    isRegistered: true,
    description: "Added via RxGuard Admin Formulary.",
  };
  store.medicines.push(med);
  saveStore(store);
  return med;
}

export function listInteractionRules() {
  return getStore().interactionRules;
}

export function upsertInteractionRule({ id, drugA, drugB, severity, reason, recommendedAction, sourceNote, isActive = true }) {
  if (!String(drugA || "").trim() || !String(drugB || "").trim() || !String(reason || "").trim()) {
    throw new Error("Drug A, Drug B, and interaction reason are required.");
  }
  const store = getStore();
  if (id) {
    const idx = store.interactionRules.findIndex((r) => r.id === id);
    if (idx !== -1) {
      store.interactionRules[idx] = {
        ...store.interactionRules[idx],
        drugA: String(drugA).trim(),
        drugB: String(drugB).trim(),
        severity: severity === "RED" ? "RED" : "AMBER",
        reason: String(reason).trim(),
        recommendedAction:
          String(recommendedAction || "").trim() || "Doctor review required before dispensing.",
        sourceNote: String(sourceNote || "").trim() || "Demo-only admin rule",
        isActive: Boolean(isActive),
      };
      saveStore(store);
      return store.interactionRules[idx];
    }
  }
  const created = {
    id: uid("rule"),
    drugA: String(drugA).trim(),
    drugB: String(drugB).trim(),
    severity: severity === "RED" ? "RED" : "AMBER",
    reason: String(reason).trim(),
    recommendedAction:
      String(recommendedAction || "").trim() || "Doctor review required before dispensing.",
    sourceNote: String(sourceNote || "").trim() || "Demo-only admin rule",
    isActive: Boolean(isActive),
  };
  store.interactionRules.unshift(created);
  saveStore(store);
  return created;
}

export function toggleInteractionRule(id) {
  const store = getStore();
  const rule = store.interactionRules.find((r) => r.id === id);
  if (!rule) throw new Error("Interaction rule not found.");
  rule.isActive = !rule.isActive;
  saveStore(store);
  return rule;
}

export function listPharmacies() {
  return getStore().pharmacies;
}

export function addPharmacy({ name, location, city, phone, licenseNumber }) {
  if (!String(name || "").trim() || !String(location || "").trim()) {
    throw new Error("Pharmacy name and location are required.");
  }
  const store = getStore();
  const ph = {
    id: uid("pharm"),
    name: String(name).trim(),
    location: String(location).trim(),
    city: String(city || "Bengaluru").trim(),
    phone: String(phone || "+91-80-4000-0000").trim(),
    licenseNumber: String(licenseNumber || `KA-BLR-${Math.floor(1000 + Math.random() * 9000)}`).trim(),
    isActive: true,
  };
  store.pharmacies.push(ph);
  saveStore(store);
  return ph;
}

// ------- Prescriptions (P13 Core) -------
function hydratePrescription(rx, store) {
  if (!rx) return null;
  const patient = store.patients.find((p) => p.id === rx.patientId) || null;
  const doctor = store.doctors.find((d) => d.id === rx.doctorId) || store.doctors[0] || null;
  const pharmacy = rx.dispensedByPharmacyId
    ? store.pharmacies.find((ph) => ph.id === rx.dispensedByPharmacyId) || null
    : null;
  return { ...rx, patient, doctor, dispensedByPharmacy: pharmacy };
}

export function listPrescriptions({ patientId, status } = {}) {
  const store = getStore();
  return store.prescriptions
    .filter((rx) => (!patientId || rx.patientId === patientId) && (!status || rx.status === status))
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((rx) => hydratePrescription(rx, store));
}

export function getPrescriptionById(idOrCode) {
  const store = getStore();
  const key = String(idOrCode || "").trim();
  const rx = store.prescriptions.find(
    (p) => p.id === key || p.rxCode.toLowerCase() === key.toLowerCase()
  );
  return hydratePrescription(rx, store);
}

export function createPrescription({
  patientId,
  doctorId = "doc-1",
  items = [],
  ocrSourceText = null,
  sourceType = "MANUAL",
  doctorNotes = "",
  actorName = "Dr. Aarav Mehta",
}) {
  const store = getStore();
  const patient = store.patients.find((p) => p.id === patientId);
  if (!patient) throw new Error("Selected patient profile was not found.");
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one medicine to create a prescription.");
  }

  const analysis = analyzePrescription({
    items,
    patient,
    medicines: store.medicines,
    interactionRules: store.interactionRules,
  });

  const seq = store.nextRxSeq++;
  const id = `rx-${seq}`;
  const rxCode = `RX-2026-${seq}`;
  const now = new Date().toISOString();

  const rx = {
    id,
    rxCode,
    patientId: patient.id,
    doctorId,
    status: "ANALYSED",
    riskLevel: analysis.summary.riskLevel,
    sourceType,
    ocrSourceText,
    doctorNotes: String(doctorNotes || "").trim(),
    approvedAt: null,
    qrPayload: null,
    dispensedAt: null,
    dispensedByPharmacyId: null,
    createdAt: now,
    updatedAt: now,
    items: analysis.items,
    alerts: analysis.alerts,
    summary: analysis.summary,
    auditEvents: [
      {
        id: uid("aud"),
        stage: "Created",
        actorName,
        actorRole: "DOCTOR",
        summary: `Created prescription ${rxCode} for ${patient.name} (${sourceType.toLowerCase()})`,
        details: `${analysis.summary.totalMedicines} medicine line(s) submitted`,
        createdAt: now,
      },
      {
        id: uid("aud"),
        stage: "Analysed",
        actorName: "RxGuard Safety Engine",
        actorRole: "SYSTEM",
        summary: `Safety analysis complete: ${analysis.summary.highRiskCount} high-risk, ${analysis.summary.warningCount} warning(s), ${analysis.summary.passedCount} passed`,
        details: `Overall risk classification: ${analysis.summary.riskLevel}`,
        createdAt: now,
      },
    ],
  };

  store.prescriptions.unshift(rx);
  saveStore(store);
  return hydratePrescription(rx, store);
}

export function updatePrescriptionItems(
  rxId,
  { items, doctorNotes, actorName = "Dr. Aarav Mehta" }
) {
  const store = getStore();
  const rx = store.prescriptions.find((p) => p.id === rxId || p.rxCode === rxId);
  if (!rx) throw new Error("Prescription not found.");
  if (rx.status === "DISPENSED") {
    throw new Error("Dispensed prescriptions cannot be edited.");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Prescription must contain at least one medicine.");
  }

  const patient = store.patients.find((p) => p.id === rx.patientId);
  const analysis = analyzePrescription({
    items,
    patient,
    medicines: store.medicines,
    interactionRules: store.interactionRules,
    existingAlerts: rx.alerts,
  });

  const now = new Date().toISOString();
  rx.items = analysis.items;
  rx.alerts = analysis.alerts;
  rx.summary = analysis.summary;
  rx.riskLevel = analysis.summary.riskLevel;
  if (doctorNotes !== undefined) rx.doctorNotes = String(doctorNotes).trim();
  if (rx.status === "APPROVED" || rx.status === "RESERVED") {
    rx.status = "REVIEWED";
    rx.approvedAt = null;
    rx.qrPayload = null;
  } else {
    rx.status = "REVIEWED";
  }
  rx.updatedAt = now;
  rx.auditEvents.push({
    id: uid("aud"),
    stage: "Reviewed",
    actorName,
    actorRole: "DOCTOR",
    summary: `Doctor edited prescription items and re-ran safety analysis`,
    details: `${analysis.summary.highRiskCount} high-risk, ${analysis.summary.warningCount} warning(s), ${analysis.summary.passedCount} passed`,
    createdAt: now,
  });

  saveStore(store);
  return hydratePrescription(rx, store);
}

export function acknowledgePrescriptionAlert(
  rxId,
  alertId,
  { doctorComment = "", actorName = "Dr. Aarav Mehta" }
) {
  const store = getStore();
  const rx = store.prescriptions.find((p) => p.id === rxId || p.rxCode === rxId);
  if (!rx) throw new Error("Prescription not found.");
  if (rx.status === "DISPENSED") {
    throw new Error("Dispensed prescriptions cannot be modified.");
  }
  const alert = rx.alerts.find((a) => a.id === alertId);
  if (!alert) throw new Error("Alert not found.");

  const now = new Date().toISOString();
  alert.reviewStatus = "Acknowledged by Doctor";
  alert.doctorComment =
    String(doctorComment || "").trim() || "Reviewed clinically by prescribing physician.";
  alert.reviewedAt = now;

  const unresolvedRedCount = rx.alerts.filter(
    (a) => a.severity === "RED" && a.reviewStatus === "Pending Review"
  ).length;
  const unresolvedAmberCount = rx.alerts.filter(
    (a) => a.severity === "AMBER" && a.reviewStatus === "Pending Review"
  ).length;

  rx.summary = {
    ...rx.summary,
    unresolvedRedCount,
    unresolvedAmberCount,
    canApprove: rx.items.length > 0 && unresolvedRedCount === 0,
    approvalStatus:
      unresolvedRedCount > 0
        ? "Blocked Pending High-Risk Doctor Review"
        : unresolvedAmberCount > 0
          ? "Ready for Doctor Sign-off (Amber Warnings Present)"
          : "Ready for Safety-Validated Approval",
  };
  if (rx.status === "ANALYSED") rx.status = "REVIEWED";
  rx.updatedAt = now;
  rx.auditEvents.push({
    id: uid("aud"),
    stage: "Reviewed",
    actorName,
    actorRole: "DOCTOR",
    summary: `Acknowledged ${alert.severity} alert: ${alert.title}`,
    details: alert.doctorComment,
    createdAt: now,
  });

  saveStore(store);
  return hydratePrescription(rx, store);
}

export function approvePrescription(rxId, { doctorNotes, actorName = "Dr. Aarav Mehta" } = {}) {
  const store = getStore();
  const rx = store.prescriptions.find((p) => p.id === rxId || p.rxCode === rxId);
  if (!rx) throw new Error("Prescription not found.");
  if (rx.status === "DISPENSED") {
    throw new Error("Prescription has already been dispensed.");
  }

  const unresolvedRed = rx.alerts.filter(
    (a) => a.severity === "RED" && a.reviewStatus === "Pending Review"
  );
  if (unresolvedRed.length > 0) {
    throw new Error(
      `Cannot approve prescription: ${unresolvedRed.length} high-risk alert(s) must be edited or acknowledged by the doctor first.`
    );
  }

  const now = new Date().toISOString();
  // Ensure "Reviewed" stage exists in timeline if doctor directly approved a clean Green prescription
  if (!rx.auditEvents.some((e) => e.stage === "Reviewed")) {
    rx.auditEvents.push({
      id: uid("aud"),
      stage: "Reviewed",
      actorName,
      actorRole: "DOCTOR",
      summary: "Doctor reviewed prescription safety summary",
      details: `${rx.summary.passedCount} check(s) passed; ${rx.summary.warningCount} warning(s)`,
      createdAt: now,
    });
  }

  // Mark any remaining pending Amber alerts as reviewed on doctor sign-off
  for (const al of rx.alerts) {
    if (al.severity === "AMBER" && al.reviewStatus === "Pending Review") {
      al.reviewStatus = "Acknowledged by Doctor";
      al.doctorComment = al.doctorComment || "Reviewed at prescription approval sign-off.";
      al.reviewedAt = now;
    }
  }

  if (doctorNotes !== undefined && String(doctorNotes).trim()) {
    rx.doctorNotes = String(doctorNotes).trim();
  }
  const qrSignature = signRxToken({ rxId: rx.id, rxCode: rx.rxCode, approvedAt: now });
  rx.status = "APPROVED";
  rx.approvedAt = now;
  rx.qrSignature = qrSignature;
  rx.qrPayload = `/prescriptions/${rx.id}/digital?verified=qr&sig=${qrSignature}`;
  rx.updatedAt = now;
  rx.summary = {
    ...rx.summary,
    unresolvedRedCount: 0,
    unresolvedAmberCount: 0,
    canApprove: true,
    approvalStatus: "Safety-Validated & Approved",
  };
  rx.auditEvents.push({
    id: uid("aud"),
    stage: "Approved",
    actorName,
    actorRole: "DOCTOR",
    summary: `Approved safety-validated digital prescription ${rx.rxCode}`,
    details: `QR digital verification link issued (${rx.qrPayload})`,
    createdAt: now,
  });

  const patient = store.patients.find((p) => p.id === rx.patientId);
  store.notifications.unshift(
    {
      id: uid("notif"),
      role: "PHARMACY",
      title: `Approved Prescription ${rx.rxCode}`,
      message: `Safety-validated prescription for ${patient?.name || "Patient"} is ready for stock check & verification.`,
      type: "SUCCESS",
      read: false,
      prescriptionId: rx.id,
      createdAt: now,
    },
    {
      id: uid("notif"),
      role: "PATIENT",
      title: `Digital Prescription ${rx.rxCode} Issued`,
      message: `Dr. Aarav Mehta approved your safety-validated prescription with QR code.`,
      type: "INFO",
      read: false,
      prescriptionId: rx.id,
      createdAt: now,
    }
  );

  saveStore(store);
  return hydratePrescription(rx, store);
}

export function recordPharmacyView(rxId, { actorName = "Priya Nair", pharmacyName = "MedCare Central Pharmacy" } = {}) {
  const store = getStore();
  const rx = store.prescriptions.find((p) => p.id === rxId || p.rxCode === rxId);
  if (!rx) return null;
  if (rx.status !== "APPROVED" && rx.status !== "RESERVED") return hydratePrescription(rx, store);

  const alreadyLogged = rx.auditEvents.some(
    (e) => e.stage === "Viewed by pharmacy" && e.actorName === actorName
  );
  if (!alreadyLogged) {
    const now = new Date().toISOString();
    rx.auditEvents.push({
      id: uid("aud"),
      stage: "Viewed by pharmacy",
      actorName,
      actorRole: "PHARMACY",
      summary: `${pharmacyName} accessed approved digital prescription ${rx.rxCode}`,
      details: "Ready for inventory reservation and batch verification",
      createdAt: now,
    });
    rx.updatedAt = now;
    saveStore(store);
  }
  return hydratePrescription(rx, store);
}

// ------- P5 Inventory & Smart Nearby Routing -------
export function findNearbyAlternatives({
  medicineId,
  excludePharmacyId = "",
  minQty = 1,
  overrideToday,
}) {
  const store = getStore();
  if (!medicineId) return [];
  return store.inventory
    .map((row) => {
      const pharmacy = store.pharmacies.find((p) => p.id === row.pharmacyId) || null;
      const batch = store.batches.find((b) => b.id === row.batchId) || null;
      const computedStatus = computeInventoryStatus(row, batch, overrideToday);
      return { row, pharmacy, batch, computedStatus };
    })
    .filter(
      ({ row, computedStatus }) =>
        row.medicineId === medicineId &&
        row.pharmacyId !== excludePharmacyId &&
        row.quantityAvailable >= minQty &&
        (computedStatus === "Available" || computedStatus === "Low stock")
    )
    .sort((a, b) => b.row.quantityAvailable - a.row.quantityAvailable)
    .map(({ row, pharmacy, batch, computedStatus }) => ({
      inventoryId: row.id,
      pharmacyId: row.pharmacyId,
      pharmacyName: pharmacy?.name || "Nearby Pharmacy",
      location: pharmacy?.location || "",
      city: pharmacy?.city || "",
      batchNumber: batch?.batchNumber || "",
      expiryDate: batch?.expiryDate || "",
      quantityAvailable: row.quantityAvailable,
      status: computedStatus,
    }));
}

export function searchInventory({ query = "", pharmacyId = "", status = "", overrideToday } = {}) {
  const store = getStore();
  const q = String(query || "").trim().toLowerCase();

  return store.inventory
    .map((row) => {
      const pharmacy = store.pharmacies.find((p) => p.id === row.pharmacyId) || null;
      const medicine = store.medicines.find((m) => m.id === row.medicineId) || null;
      const batch = store.batches.find((b) => b.id === row.batchId) || null;
      const computedStatus = computeInventoryStatus(row, batch, overrideToday);
      const nearbyAlternatives =
        computedStatus === "Out of stock"
          ? findNearbyAlternatives({
              medicineId: row.medicineId,
              excludePharmacyId: row.pharmacyId,
              overrideToday,
            })
          : [];
      return {
        ...row,
        status: computedStatus,
        pharmacy,
        medicine,
        batch,
        nearbyAlternatives,
      };
    })
    .filter((entry) => {
      if (pharmacyId && entry.pharmacyId !== pharmacyId) return false;
      if (status && entry.status.toLowerCase() !== status.toLowerCase()) return false;
      if (!q) return true;
      const hay = [
        entry.medicine?.genericName,
        ...(entry.medicine?.brandNames || []),
        entry.pharmacy?.name,
        entry.pharmacy?.location,
        entry.batch?.batchNumber,
        entry.batch?.manufacturer,
        entry.reservedForRxCode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
}

export function routeOrTransferStock({
  fromInventoryId,
  toPharmacyId = "pharm-medcare",
  rxCode = "",
  quantity = 10,
  mode = "RESERVE_NEARBY", // RESERVE_NEARBY | TRANSFER
  actorName = "Priya Nair",
  overrideToday,
}) {
  const store = getStore();
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("Transfer/routing quantity must be greater than zero.");
  }

  const srcRow = store.inventory.find((i) => i.id === fromInventoryId);
  if (!srcRow) throw new Error("Source nearby inventory item not found.");
  const srcPharmacy = store.pharmacies.find((p) => p.id === srcRow.pharmacyId);
  const dstPharmacy = store.pharmacies.find((p) => p.id === toPharmacyId);
  const medicine = store.medicines.find((m) => m.id === srcRow.medicineId);
  const batch = store.batches.find((b) => b.id === srcRow.batchId);

  if (mode === "RESERVE_NEARBY") {
    if (!rxCode) throw new Error("Approved Prescription ID is required to route an Rx.");
    const res = reserveInventory({
      inventoryId: fromInventoryId,
      rxCode,
      quantity: qty,
      actorName,
      overrideToday,
    });
    const rx = store.prescriptions.find(
      (p) => p.rxCode.toLowerCase() === rxCode.trim().toLowerCase() || p.id === rxCode
    );
    if (rx) {
      rx.auditEvents.push({
        id: uid("aud"),
        stage: "Routed to Nearby Pharmacy",
        actorName,
        actorRole: "PHARMACY",
        summary: `Smart-routed ${medicine?.genericName} (${qty} units) to ${srcPharmacy?.name} (${srcPharmacy?.location})`,
        details: `Fulfillment routed because local pharmacy was out of stock`,
        createdAt: new Date().toISOString(),
      });
      saveStore(store);
    }
    return {
      mode: "RESERVE_NEARBY",
      message: `Routed & reserved ${qty} unit(s) of ${medicine?.genericName} at ${srcPharmacy?.name} (${srcPharmacy?.location}).`,
      inventory: res.inventory,
    };
  }

  // TRANSFER mode: move stock from nearby pharmacy to destination pharmacy
  const srcStatus = computeInventoryStatus(srcRow, batch, overrideToday);
  if (srcStatus === "Expired" || srcStatus === "Verification required") {
    throw new Error(`Cannot transfer batch ${batch?.batchNumber}: status is ${srcStatus}.`);
  }
  if (srcRow.quantityAvailable < qty) {
    throw new Error(
      `Insufficient stock at ${srcPharmacy?.name}: only ${srcRow.quantityAvailable} available.`
    );
  }
  if (!dstPharmacy) throw new Error("Destination pharmacy not found.");

  srcRow.quantityAvailable -= qty;
  srcRow.status = computeInventoryStatus(srcRow, batch, overrideToday);

  let dstRow = store.inventory.find(
    (i) => i.pharmacyId === toPharmacyId && i.medicineId === srcRow.medicineId && i.batchId === srcRow.batchId
  );
  if (dstRow) {
    dstRow.quantityAvailable += qty;
    dstRow.status = computeInventoryStatus(dstRow, batch, overrideToday);
  } else {
    dstRow = {
      id: uid("inv"),
      pharmacyId: toPharmacyId,
      medicineId: srcRow.medicineId,
      batchId: srcRow.batchId,
      quantityAvailable: qty,
      reservedQuantity: 0,
      reorderThreshold: srcRow.reorderThreshold || 15,
      status: "Available",
      reservedForRxCode: null,
    };
    dstRow.status = computeInventoryStatus(dstRow, batch, overrideToday);
    store.inventory.push(dstRow);
  }

  if (rxCode) {
    const rx = store.prescriptions.find(
      (p) => p.rxCode.toLowerCase() === rxCode.trim().toLowerCase() || p.id === rxCode
    );
    if (rx) {
      rx.auditEvents.push({
        id: uid("aud"),
        stage: "Stock Transferred",
        actorName,
        actorRole: "PHARMACY",
        summary: `Transferred ${qty} unit(s) of ${medicine?.genericName} (Batch ${batch?.batchNumber}) from ${srcPharmacy?.name} to ${dstPharmacy.name}`,
        details: `Inter-pharmacy transfer initiated for ${rx.rxCode}`,
        createdAt: new Date().toISOString(),
      });
    }
  }

  saveStore(store);
  return {
    mode: "TRANSFER",
    message: `Transferred ${qty} unit(s) of ${medicine?.genericName} from ${srcPharmacy?.name} to ${dstPharmacy.name}.`,
    sourceInventory: srcRow,
    destinationInventory: dstRow,
  };
}

export function reserveInventory({ inventoryId, rxCode, quantity = 10, actorName = "Priya Nair", overrideToday }) {
  const store = getStore();
  const row = store.inventory.find((i) => i.id === inventoryId);
  if (!row) throw new Error("Inventory record not found.");

  const rx = store.prescriptions.find(
    (p) => p.rxCode.toLowerCase() === String(rxCode || "").trim().toLowerCase() || p.id === rxCode
  );
  if (!rx) throw new Error("Approved Prescription ID is required to reserve stock.");
  if (rx.status !== "APPROVED" && rx.status !== "RESERVED") {
    throw new Error(
      `Prescription ${rx.rxCode} is in "${rx.status}" status. Only doctor-approved prescriptions can reserve inventory.`
    );
  }

  const batch = store.batches.find((b) => b.id === row.batchId);
  const medicine = store.medicines.find((m) => m.id === row.medicineId);
  const pharmacy = store.pharmacies.find((ph) => ph.id === row.pharmacyId);
  const currentStatus = computeInventoryStatus(row, batch, overrideToday);

  if (currentStatus === "Expired") {
    throw new Error(`Cannot reserve batch ${batch?.batchNumber}: batch is expired.`);
  }
  if (currentStatus === "Verification required") {
    throw new Error(`Cannot reserve batch ${batch?.batchNumber}: verification required.`);
  }

  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("Reservation quantity must be greater than zero.");
  }
  if (row.quantityAvailable < qty) {
    throw new Error(
      `Insufficient inventory: requested ${qty} units of ${medicine?.genericName || "medicine"}, only ${row.quantityAvailable} available.`
    );
  }

  row.quantityAvailable -= qty;
  row.reservedQuantity += qty;
  row.reservedForRxCode = rx.rxCode;
  row.status = computeInventoryStatus(row, batch, overrideToday);

  const now = new Date().toISOString();
  rx.status = "RESERVED";
  rx.updatedAt = now;
  rx.auditEvents.push({
    id: uid("aud"),
    stage: "Viewed by pharmacy",
    actorName,
    actorRole: "PHARMACY",
    summary: `Reserved ${qty} unit(s) of ${medicine?.genericName || "medicine"} (Batch ${batch?.batchNumber}) at ${pharmacy?.name || "Pharmacy"}`,
    details: `Reserved against ${rx.rxCode}`,
    createdAt: now,
  });

  saveStore(store);
  return {
    inventory: { ...row, status: row.status, pharmacy, medicine, batch },
    prescription: hydratePrescription(rx, store),
  };
}

// ------- P15 Medicine Batch Verification & Dispensing -------
export function verifyPrescriptionQrSignature(rx, sig) {
  if (!rx || !rx.approvedAt) {
    return { provided: Boolean(sig), valid: false, status: "NOT_APPROVED" };
  }
  const check = verifyRxToken(
    { rxId: rx.id, rxCode: rx.rxCode, approvedAt: rx.approvedAt },
    sig
  );
  if (!check.provided) return { provided: false, valid: true, status: "LEGACY_OR_DIRECT" };
  return {
    provided: true,
    valid: check.valid,
    status: check.valid ? "HMAC_VERIFIED" : "TAMPERED_SIGNATURE",
  };
}

export function parseBatchInput(rawInput) {
  const clean = String(rawInput || "").trim();
  if (!clean) {
    return { batchNumber: "", medicineHint: "", manufacturerHint: "", expiryHint: "", serialUnit: "", sig: "" };
  }
  if (clean.startsWith("RXG-BATCH|")) {
    const parts = clean.split("|");
    return {
      batchNumber: (parts[1] || "").trim(),
      medicineHint: (parts[2] || "").trim(),
      manufacturerHint: (parts[3] || "").trim(),
      expiryHint: (parts[4] || "").trim(),
      serialUnit: (parts[5] || "").trim(),
      sig: (parts[6] || "").trim(),
    };
  }
  try {
    if (clean.startsWith("{")) {
      const parsed = JSON.parse(clean);
      return {
        batchNumber: String(parsed.batchNumber || parsed.batch || "").trim(),
        medicineHint: String(parsed.medicineName || parsed.medicine || "").trim(),
        manufacturerHint: String(parsed.manufacturer || "").trim(),
        expiryHint: String(parsed.expiryDate || "").trim(),
        serialUnit: String(parsed.serialUnit || parsed.serial || "").trim(),
        sig: String(parsed.sig || "").trim(),
      };
    }
  } catch {
    // Fallback to raw batch number string
  }
  return { batchNumber: clean, medicineHint: "", manufacturerHint: "", expiryHint: "", serialUnit: "", sig: "" };
}

export function verifyMedicineBatch({
  qrOrBatchInput,
  serialUnit: explicitSerialUnit = "",
  expectedMedicineName = "",
  rxId = "",
  pharmacyId = "pharm-medcare",
  verifiedBy = "Priya Nair",
  overrideToday,
}) {
  const store = getStore();
  const parsed = parseBatchInput(qrOrBatchInput);
  const { batchNumber, medicineHint } = parsed;
  const serialUnit = String(explicitSerialUnit || parsed.serialUnit || "").trim();
  const pharmacy = store.pharmacies.find((p) => p.id === pharmacyId) || store.pharmacies[0];
  const rx = rxId
    ? store.prescriptions.find(
        (p) => p.id === rxId || p.rxCode.toLowerCase() === String(rxId).trim().toLowerCase()
      )
    : null;

  const logAndReturn = ({
    resultStatus,
    blocked,
    blockedReason,
    batch = null,
    medicine = null,
    hmacVerified = false,
  }) => {
    const logEntry = {
      id: uid("vlog"),
      prescriptionId: rx?.id || null,
      rxCode: rx?.rxCode || null,
      pharmacyId: pharmacy?.id || "pharm-medcare",
      pharmacyName: pharmacy?.name || "MedCare Central Pharmacy",
      batchNumber: batch?.batchNumber || batchNumber || "UNKNOWN",
      serialUnit: serialUnit || null,
      hmacVerified,
      medicineName: medicine?.genericName || expectedMedicineName || medicineHint || "Unknown",
      manufacturer: batch?.manufacturer || "Unverified",
      manufacturedDate: batch?.manufacturedDate || "—",
      expiryDate: batch?.expiryDate || "—",
      resultStatus,
      blockedReason,
      verifiedBy,
      createdAt: new Date().toISOString(),
    };
    store.verificationLogs.unshift(logEntry);

    if (rx && blocked) {
      rx.auditEvents.push({
        id: uid("aud"),
        stage: "Verification Blocked",
        actorName: verifiedBy,
        actorRole: "PHARMACY",
        summary: `Blocked dispensing on batch ${logEntry.batchNumber}: ${resultStatus}`,
        details: blockedReason,
        createdAt: logEntry.createdAt,
      });
    }
    saveStore(store);

    return {
      verified: !blocked,
      blocked,
      resultStatus,
      blockedReason,
      hmacVerified,
      serialUnit: serialUnit || null,
      batch,
      medicine,
      log: logEntry,
    };
  };

  if (rxId && !rx) {
    return logAndReturn({
      resultStatus: "Verification required",
      blocked: true,
      blockedReason: `Prescription "${rxId}" not found.`,
    });
  }

  if (rx && rx.status !== "APPROVED" && rx.status !== "RESERVED") {
    return logAndReturn({
      resultStatus: "Verification required",
      blocked: true,
      blockedReason:
        rx.status === "DISPENSED"
          ? `Prescription ${rx.rxCode} has already been dispensed.`
          : `Prescription ${rx.rxCode} is "${rx.status}" and has not been approved by a doctor.`,
    });
  }

  if (!batchNumber) {
    return logAndReturn({
      resultStatus: "Unknown batch",
      blocked: true,
      blockedReason: "Enter or scan a valid batch number or QR signature.",
    });
  }

  const batch = store.batches.find(
    (b) => b.batchNumber.toLowerCase() === batchNumber.toLowerCase()
  );
  if (!batch) {
    return logAndReturn({
      resultStatus: "Unknown batch",
      blocked: true,
      blockedReason: `Batch "${batchNumber}" was not found in the registered manufacturer batch ledger.`,
    });
  }

  const medicine = store.medicines.find((m) => m.id === batch.medicineId) || null;
  if (!medicine || medicine.isRegistered === false) {
    return logAndReturn({
      resultStatus: "Verification required",
      blocked: true,
      blockedReason: "Medicine associated with this batch is not registered in the formulary.",
      batch,
      medicine,
    });
  }

  // HMAC QR signature verification runs first to catch forged/altered labels immediately
  let hmacVerified = false;
  if (parsed.sig) {
    const sigCheck = verifyBatchSignature({
      batchNumber: batch.batchNumber,
      medicineName: parsed.medicineHint || medicine.genericName,
      manufacturer: parsed.manufacturerHint || batch.manufacturer,
      expiryDate: parsed.expiryHint || batch.expiryDate,
      serialUnit: serialUnit || "UNIT-001",
      sig: parsed.sig,
    });
    if (
      !sigCheck.valid ||
      (parsed.expiryHint && parsed.expiryHint !== batch.expiryDate) ||
      (parsed.manufacturerHint && parsed.manufacturerHint !== batch.manufacturer)
    ) {
      return logAndReturn({
        resultStatus: "Tampered QR",
        blocked: true,
        blockedReason:
          "HMAC-SHA256 QR signature verification failed — label may be forged or altered.",
        batch,
        medicine,
        hmacVerified: false,
      });
    }
    hmacVerified = true;
  }

  // Serialized unit duplicate-scan tamper / counterfeit detection across pharmacies
  if (serialUnit) {
    const priorOtherLocation = (store.serializedScans || []).find(
      (s) =>
        s.batchNumber.toLowerCase() === batch.batchNumber.toLowerCase() &&
        s.serialUnit.toLowerCase() === serialUnit.toLowerCase() &&
        s.pharmacyId !== pharmacy?.id
    );
    if (priorOtherLocation) {
      return logAndReturn({
        resultStatus: "Duplicate Scan / Counterfeit Alert",
        blocked: true,
        blockedReason: `Potential counterfeit: Serialized unit ${serialUnit} (Batch ${batch.batchNumber}) was already scanned at ${priorOtherLocation.pharmacyName} (${priorOtherLocation.location}).`,
        batch,
        medicine,
        hmacVerified,
      });
    }
  }

  // Medicine match check against expectedMedicineName AND/OR prescription items
  if (expectedMedicineName) {
    const expNorm = normalizeMedicine(expectedMedicineName, store.medicines);
    const expName = (expNorm.normalizedName || expectedMedicineName).toLowerCase();
    const matchesExpected =
      medicine.genericName.toLowerCase() === expName ||
      (medicine.brandNames || []).some((b) => b.toLowerCase() === expName) ||
      (medicine.activeIngredients || []).some((ing) => ing.toLowerCase() === expName);
    if (!matchesExpected) {
      return logAndReturn({
        resultStatus: "Batch mismatch",
        blocked: true,
        blockedReason: `Batch ${batch.batchNumber} belongs to ${medicine.genericName} (${batch.manufacturer}), which does not match prescribed medicine "${expectedMedicineName}".`,
        batch,
        medicine,
        hmacVerified,
      });
    }
  }

  if (rx) {
    const matchesAnyRxItem = rx.items.some(
      (it) =>
        it.medicineId === medicine.id ||
        it.normalizedName.toLowerCase() === medicine.genericName.toLowerCase()
    );
    if (!matchesAnyRxItem) {
      return logAndReturn({
        resultStatus: "Batch mismatch",
        blocked: true,
        blockedReason: `Batch ${batch.batchNumber} (${medicine.genericName}) is not listed on prescription ${rx.rxCode}.`,
        batch,
        medicine,
        hmacVerified,
      });
    }
  }

  if (batch.authenticityStatus !== "VERIFIED") {
    return logAndReturn({
      resultStatus: "Verification required",
      blocked: true,
      blockedReason: `Batch ${batch.batchNumber} has status "${batch.authenticityStatus}" and requires distributor authenticity clearance.`,
      batch,
      medicine,
      hmacVerified,
    });
  }

  const today = todayIsoDate(overrideToday);
  if (batch.expiryDate < today) {
    return logAndReturn({
      resultStatus: "Expired",
      blocked: true,
      blockedReason: `Batch ${batch.batchNumber} (${medicine.genericName}) expired on ${batch.expiryDate}. Dispensing is blocked.`,
      batch,
      medicine,
      hmacVerified,
    });
  }

  if (serialUnit) {
    const alreadyHere = (store.serializedScans || []).some(
      (s) =>
        s.batchNumber.toLowerCase() === batch.batchNumber.toLowerCase() &&
        s.serialUnit.toLowerCase() === serialUnit.toLowerCase() &&
        s.pharmacyId === pharmacy?.id
    );
    if (!alreadyHere) {
      store.serializedScans.push({
        id: uid("scan"),
        batchNumber: batch.batchNumber,
        serialUnit,
        pharmacyId: pharmacy?.id || "pharm-medcare",
        pharmacyName: pharmacy?.name || "MedCare Central Pharmacy",
        location: pharmacy?.location || "",
        scannedAt: new Date().toISOString(),
      });
    }
  }

  return logAndReturn({
    resultStatus: "Verified",
    blocked: false,
    blockedReason: null,
    batch,
    medicine,
    hmacVerified,
  });
}

export function dispensePrescription({
  rxId,
  pharmacyId = "pharm-medcare",
  batchInputs = [], // array of { medicineName, batchNumber }
  pharmacistName = "Priya Nair",
  overrideToday,
}) {
  const store = getStore();
  const rx = store.prescriptions.find(
    (p) => p.id === rxId || p.rxCode.toLowerCase() === String(rxId || "").trim().toLowerCase()
  );
  if (!rx) throw new Error("Prescription not found.");

  if (rx.status === "DISPENSED") {
    throw new Error(`Prescription ${rx.rxCode} has already been dispensed.`);
  }
  if (rx.status !== "APPROVED" && rx.status !== "RESERVED") {
    throw new Error(
      `Dispensing blocked: Prescription ${rx.rxCode} is "${rx.status}" and must be approved by a doctor first.`
    );
  }

  const pharmacy = store.pharmacies.find((p) => p.id === pharmacyId);
  if (!pharmacy) throw new Error("Selected pharmacy not found.");

  if (!Array.isArray(batchInputs) || batchInputs.length === 0) {
    throw new Error("At least one verified medicine batch is required before dispensing.");
  }

  // Ensure every prescribed item has a batch verification entry and reject duplicate item entries
  const seenMedicines = new Set();
  for (const input of batchInputs) {
    const key = normalizeMedicine(input.medicineName, store.medicines).normalizedName || String(input.medicineName || "").trim();
    if (!key) throw new Error("Each batch input must specify a medicine name.");
    if (seenMedicines.has(key.toLowerCase())) {
      throw new Error(`Duplicate batch submission for ${key}.`);
    }
    seenMedicines.add(key.toLowerCase());
  }
  for (const rxItem of rx.items || []) {
    const itemName = (rxItem.normalizedName || rxItem.rawName || "").toLowerCase();
    if (itemName && !seenMedicines.has(itemName)) {
      throw new Error(
        `Dispensing blocked: Missing verified batch for prescribed medicine "${rxItem.normalizedName || rxItem.rawName}".`
      );
    }
  }

  // Validate every item has a verified batch and sufficient valid stock
  const verifiedItems = [];
  for (const input of batchInputs) {
    const check = verifyMedicineBatch({
      qrOrBatchInput: input.batchNumber,
      expectedMedicineName: input.medicineName,
      rxId: rx.id,
      pharmacyId,
      verifiedBy: pharmacistName,
      overrideToday,
    });
    if (check.blocked) {
      throw new Error(`Dispensing blocked (${check.resultStatus}): ${check.blockedReason}`);
    }

    const invRow = store.inventory.find(
      (i) =>
        i.pharmacyId === pharmacyId &&
        i.batchId === check.batch.id &&
        i.medicineId === check.medicine.id
    );
    const rxItem = rx.items.find(
      (it) =>
        it.medicineId === check.medicine.id ||
        it.normalizedName.toLowerCase() === check.medicine.genericName.toLowerCase()
    );
    const qtyNeeded = Number(input.quantity) || rxItem?.dispenseQuantity || 10;

    const totalUsable = invRow
      ? invRow.quantityAvailable + (invRow.reservedForRxCode === rx.rxCode ? invRow.reservedQuantity : 0)
      : 0;
    if (!invRow || totalUsable < qtyNeeded) {
      throw new Error(
        `Dispensing blocked: Insufficient valid inventory for ${check.medicine.genericName} (Batch ${check.batch.batchNumber}) at ${pharmacy.name}.`
      );
    }

    verifiedItems.push({ invRow, batch: check.batch, medicine: check.medicine, qtyNeeded });
  }

  // Deduct inventory atomically after all checks pass
  for (const v of verifiedItems) {
    let remaining = v.qtyNeeded;
    if (v.invRow.reservedForRxCode === rx.rxCode && v.invRow.reservedQuantity > 0) {
      const fromReserved = Math.min(v.invRow.reservedQuantity, remaining);
      v.invRow.reservedQuantity -= fromReserved;
      remaining -= fromReserved;
      if (v.invRow.reservedQuantity === 0) v.invRow.reservedForRxCode = null;
    }
    if (remaining > 0) {
      v.invRow.quantityAvailable = Math.max(0, v.invRow.quantityAvailable - remaining);
    }
    v.invRow.status = computeInventoryStatus(v.invRow, v.batch, overrideToday);
  }

  const now = new Date().toISOString();
  rx.status = "DISPENSED";
  rx.dispensedAt = now;
  rx.dispensedByPharmacyId = pharmacy.id;
  rx.updatedAt = now;
  rx.summary = {
    ...rx.summary,
    approvalStatus: "Dispensed after Verification",
  };

  if (!rx.auditEvents.some((e) => e.stage === "Viewed by pharmacy")) {
    rx.auditEvents.push({
      id: uid("aud"),
      stage: "Viewed by pharmacy",
      actorName: pharmacistName,
      actorRole: "PHARMACY",
      summary: `${pharmacy.name} reviewed prescription ${rx.rxCode}`,
      details: "Checked inventory & verified batch details",
      createdAt: now,
    });
  }

  rx.auditEvents.push({
    id: uid("aud"),
    stage: "Dispensed",
    actorName: pharmacistName,
    actorRole: "PHARMACY",
    summary: `Verified ${verifiedItems.length} batch(es) and dispensed prescription ${rx.rxCode} at ${pharmacy.name}`,
    details: verifiedItems
      .map((v) => `${v.medicine.genericName} (Batch ${v.batch.batchNumber}, Qty ${v.qtyNeeded})`)
      .join("; "),
    createdAt: now,
  });

  const patient = store.patients.find((p) => p.id === rx.patientId);
  store.notifications.unshift({
    id: uid("notif"),
    role: "PATIENT",
    title: `Medicines Dispensed (${rx.rxCode})`,
    message: `${pharmacy.name} verified batch authenticity & expiry and dispensed your prescription for ${patient?.name || "Patient"}.`,
    type: "SUCCESS",
    read: false,
    prescriptionId: rx.id,
    createdAt: now,
  });

  saveStore(store);
  return hydratePrescription(rx, store);
}

// ------- Audit & Logs -------
export function listAllAuditEvents({ rxCode = "", stage = "", role = "" } = {}) {
  const store = getStore();
  const events = [];
  for (const rx of store.prescriptions) {
    if (rxCode && !rx.rxCode.toLowerCase().includes(rxCode.toLowerCase())) continue;
    const patient = store.patients.find((p) => p.id === rx.patientId);
    for (const ev of rx.auditEvents || []) {
      if (stage && ev.stage.toLowerCase() !== stage.toLowerCase()) continue;
      if (role && ev.actorRole.toLowerCase() !== role.toLowerCase()) continue;
      events.push({
        ...ev,
        prescriptionId: rx.id,
        rxCode: rx.rxCode,
        patientName: patient?.name || "Patient",
        rxStatus: rx.status,
      });
    }
  }
  return events.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function listVerificationLogs() {
  return getStore().verificationLogs;
}

export function listNotifications(role) {
  const store = getStore();
  if (!role) return store.notifications;
  return store.notifications.filter((n) => n.role === role.toUpperCase());
}
