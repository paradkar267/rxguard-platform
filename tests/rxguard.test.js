import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.RXGUARD_MEMORY_ONLY = "1";

import {
  DEMO_INTERACTION_RULES,
  DEMO_MEDICINES,
  DEMO_PATIENTS,
  SAMPLE_PRESCRIPTIONS,
} from "../src/lib/seed-data.js";
import {
  analyzePrescription,
  normalizeMedicine,
  parseFrequencyPerDay,
} from "../src/lib/safety-engine.js";
import { extractTextFromPdfBuffer, parsePrescriptionText } from "../src/lib/ocr.js";
import {
  generatePrescriptionPdf,
  generateSamplePrescriptionPdf,
} from "../src/lib/pdf.js";
import { signBatchPayload } from "../src/lib/crypto.js";
import {
  acknowledgePrescriptionAlert,
  approvePrescription,
  authenticateUser,
  createPatient,
  createPrescription,
  dispensePrescription,
  getOptionalPrisma,
  getPrescriptionById,
  getStore,
  getUserById,
  resetStore,
  reserveInventory,
  routeOrTransferStock,
  saveStore,
  searchInventory,
  toggleInteractionRule,
  updatePrescriptionItems,
  upsertInteractionRule,
  verifyMedicineBatch,
  verifyPrescriptionQrSignature,
} from "../src/lib/store.js";

const TEST_TODAY = "2026-12-27";

test("1. High-risk drug-drug interaction detection & active medication check", () => {
  const patient = DEMO_PATIENTS.find((p) => p.id === "pat-kabir");
  const result = analyzePrescription({
    patient,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Coumadin", strength: "5 mg", dosage: "5 mg", frequency: "Once daily (OD)", duration: "30 days" },
      { rawName: "Brufen", strength: "400 mg", dosage: "400 mg", frequency: "Three times daily (TDS)", duration: "5 days" },
    ],
  });

  assert.equal(result.summary.riskLevel, "RED");
  const interaction = result.alerts.find(
    (a) => a.category === "INTERACTION" && a.severity === "RED"
  );
  assert.ok(interaction, "Expected RED interaction alert for Warfarin + Ibuprofen");
  assert.ok(interaction.medicineNames.some((n) => n.includes("Warfarin")));
  assert.ok(interaction.medicineNames.some((n) => n.includes("Ibuprofen")));
  assert.ok(interaction.sourceNote.length > 0);
  assert.equal(interaction.reviewStatus, "Pending Review");

  // Active medication interaction check (Rohan has active Warfarin 5 mg)
  const rohan = DEMO_PATIENTS.find((p) => p.id === "pat-rohan");
  const activeMedResult = analyzePrescription({
    patient: rohan,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Brufen", strength: "400 mg", dosage: "400 mg", frequency: "Twice daily (BD)", duration: "5 days" },
    ],
  });
  assert.ok(
    activeMedResult.alerts.some(
      (a) => a.category === "INTERACTION" && a.severity === "RED" && a.title.includes("Active Medication")
    ),
    "Expected interaction against patient's active Warfarin medication"
  );
});

test("2. Duplicate active ingredient detection (Dolo 650 + Combiflam)", () => {
  const patient = DEMO_PATIENTS.find((p) => p.id === "pat-kabir");
  const result = analyzePrescription({
    patient,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Dolo 650", strength: "650 mg", dosage: "650 mg", frequency: "Three times daily (TDS)", duration: "5 days" },
      { rawName: "Combiflam", strength: "400 mg / 325 mg", dosage: "400 mg", frequency: "Twice daily (BD)", duration: "5 days" },
    ],
  });

  const duplicate = result.alerts.find((a) => a.category === "DUPLICATE");
  assert.ok(duplicate, "Expected duplicate active ingredient alert");
  assert.equal(duplicate.severity, "RED");
  assert.match(duplicate.title, /Paracetamol/i);
});

test("3. Patient allergy conflict detection (Penicillin, Sulfonamides, Salicylate, Acetaminophen)", () => {
  const rohan = DEMO_PATIENTS.find((p) => p.id === "pat-rohan");
  const result = analyzePrescription({
    patient: rohan,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Augmentin", strength: "625 mg", dosage: "625 mg", frequency: "Twice daily (BD)", duration: "7 days" },
    ],
  });
  const allergyAlert = result.alerts.find((a) => a.category === "ALLERGY");
  assert.ok(allergyAlert);
  assert.equal(allergyAlert.severity, "RED");
  assert.match(allergyAlert.reason, /Penicillin/i);

  const syntheticPatient = {
    name: "QA Patient",
    allergies: [
      { allergen: "Salicylate", severity: "Severe", reactionNote: "Asthma" },
      { allergen: "Acetaminophen", severity: "Moderate", reactionNote: "Rash" },
    ],
  };
  const synResult = analyzePrescription({
    patient: syntheticPatient,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Ecosprin", strength: "75 mg", dosage: "75 mg", frequency: "OD", duration: "30 days" },
      { rawName: "Dolo 650", strength: "650 mg", dosage: "650 mg", frequency: "OD", duration: "5 days" },
    ],
  });
  assert.equal(synResult.alerts.filter((a) => a.category === "ALLERGY").length, 2);
});

test("3b. Medicine matching precision, frequency precedence, and daily dose limits", () => {
  // Brand & reversed combo normalization
  assert.equal(normalizeMedicine("Coumadin 5mg", DEMO_MEDICINES).normalizedName, "Warfarin");
  assert.equal(normalizeMedicine("Augmentin 625", DEMO_MEDICINES).normalizedName, "Amoxicillin + Clavulanate");
  assert.equal(normalizeMedicine("Paracetamol + Ibuprofen", DEMO_MEDICINES).normalizedName, "Ibuprofen + Paracetamol");

  // Regression guard: short brand aliases ("Pan", "Mox") must NOT match unrelated drugs
  const panadol = normalizeMedicine("Panadol", DEMO_MEDICINES);
  assert.equal(panadol.isRegistered, false, "Panadol must not falsely normalize to Pantoprazole");
  const moxi = normalizeMedicine("Moxifloxacin", DEMO_MEDICINES);
  assert.equal(moxi.isRegistered, false, "Moxifloxacin must not falsely normalize to Amoxicillin");

  // Frequency parser precedence regression checks
  assert.equal(parseFrequencyPerDay("5 times daily"), 5);
  assert.equal(parseFrequencyPerDay("2 times daily"), 2);
  assert.equal(parseFrequencyPerDay("Twice daily (BD)"), 2);
  assert.equal(parseFrequencyPerDay("Every 4 hours"), 6);
  assert.equal(parseFrequencyPerDay("Once daily (OD)"), 1);

  // Daily ceiling check: Paracetamol 1000 mg 5 times daily = 5000 mg > 4000 mg
  const patient = DEMO_PATIENTS.find((p) => p.id === "pat-kabir");
  const overdose = analyzePrescription({
    patient,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "Dolo 650", strength: "500 mg", dosage: "1000 mg", frequency: "5 times daily", duration: "5 days" },
    ],
  });
  assert.ok(overdose.alerts.some((a) => a.title.includes("Excessive Daily Dose")));
});

test("3c. Missing fields, invalid dosage, and extended antibiotic duration validation", () => {
  const patient = DEMO_PATIENTS.find((p) => p.id === "pat-kabir");
  const badResult = analyzePrescription({
    patient,
    medicines: DEMO_MEDICINES,
    interactionRules: DEMO_INTERACTION_RULES,
    items: [
      { rawName: "", strength: "", dosage: "", frequency: "", duration: "" },
      { rawName: "Dolo 650", strength: "650 mg", dosage: "0 mg", frequency: "", duration: "-2 days" },
      { rawName: "Amoxicillin", strength: "500 mg", dosage: "500 mg", frequency: "TDS", duration: "21 days" },
    ],
  });
  assert.ok(badResult.alerts.some((a) => a.title.includes("Empty Medicine Name")));
  assert.ok(badResult.alerts.some((a) => a.category === "DOSAGE" && a.severity === "RED"));
  assert.ok(badResult.alerts.some((a) => a.title.includes("Missing Dosing Frequency")));
  assert.ok(badResult.alerts.some((a) => a.category === "DURATION" && a.severity === "RED"));
  assert.ok(badResult.alerts.some((a) => a.title.includes("Extended Antibiotic Duration")));
});

test("4. Expired batch rejection & cross-Rx batch mismatch guard", () => {
  resetStore({ memoryOnly: true });
  const standaloneExpired = verifyMedicineBatch({
    qrOrBatchInput: "WAR-2024-102",
    expectedMedicineName: "Warfarin",
    overrideToday: TEST_TODAY,
  });
  assert.equal(standaloneExpired.blocked, true);
  assert.equal(standaloneExpired.resultStatus, "Expired");
  assert.match(standaloneExpired.blockedReason, /expired/i);

  // Regression guard: valid Warfarin batch must be rejected against Metformin-only Rx (RX-2026-1001)
  const crossRx = verifyMedicineBatch({
    qrOrBatchInput: "WAR-2026-881",
    expectedMedicineName: "Warfarin",
    rxId: "RX-2026-1001",
    overrideToday: TEST_TODAY,
  });
  assert.equal(crossRx.blocked, true);
  assert.equal(crossRx.resultStatus, "Batch mismatch");
});

test("5. Unknown batch and verification-required batch rejection", () => {
  resetStore({ memoryOnly: true });
  const res = verifyMedicineBatch({
    qrOrBatchInput: "FAKE-BATCH-999",
    expectedMedicineName: "Warfarin",
    overrideToday: TEST_TODAY,
  });
  assert.equal(res.blocked, true);
  assert.equal(res.resultStatus, "Unknown batch");
  assert.match(res.blockedReason, /not found/i);

  const pendingRev = verifyMedicineBatch({
    qrOrBatchInput: "MET-2026-REV",
    expectedMedicineName: "Metformin",
    rxId: "RX-2026-1001",
    overrideToday: TEST_TODAY,
  });
  assert.equal(pendingRev.blocked, true);
  assert.equal(pendingRev.resultStatus, "Verification required");
});

test("6. Approved prescription flow, Admin rule toggling, and auth safety", () => {
  resetStore({ memoryOnly: true });
  assert.equal(getUserById("non-existent-id"), null);
  assert.ok(authenticateUser({ role: "DOCTOR" }));
  assert.equal(authenticateUser({ email: "doctor@rxguard.demo", password: "wrong" }), null);

  const rx = createPrescription({
    patientId: "pat-kabir",
    items: [
      { rawName: "Coumadin", strength: "5 mg", dosage: "5 mg", frequency: "Once daily (OD)", duration: "30 days", dispenseQuantity: 30 },
      { rawName: "Brufen", strength: "400 mg", dosage: "400 mg", frequency: "Three times daily (TDS)", duration: "10 days", dispenseQuantity: 30 },
    ],
  });

  assert.equal(rx.summary.highRiskCount, 1);
  assert.throws(() => approvePrescription(rx.id), /Cannot approve prescription/i);

  const redAlert = rx.alerts.find((a) => a.severity === "RED");
  const acked = acknowledgePrescriptionAlert(rx.id, redAlert.id, {
    doctorComment: "Removing Brufen and continuing Warfarin safely.",
  });
  assert.equal(acked.summary.canApprove, true);

  const edited = updatePrescriptionItems(rx.id, {
    items: [
      { rawName: "Coumadin", strength: "5 mg", dosage: "5 mg", frequency: "Once daily (OD)", duration: "30 days", dispenseQuantity: 30 },
      { rawName: "Pantocid", strength: "40 mg", dosage: "40 mg", frequency: "Once daily (OD)", duration: "14 days", dispenseQuantity: 14 },
    ],
  });
  assert.equal(edited.summary.highRiskCount, 0);

  const approved = approvePrescription(rx.id);
  assert.equal(approved.status, "APPROVED");
  assert.ok(approved.approvedAt);
  assert.ok(approved.qrSignature);
  assert.equal(
    approved.qrPayload,
    `/prescriptions/${rx.id}/digital?verified=qr&sig=${approved.qrSignature}`
  );

  // Admin custom rule creation + toggling
  const customRule = upsertInteractionRule({
    drugA: "Pantoprazole",
    drugB: "Atorvastatin",
    severity: "AMBER",
    reason: "QA custom test interaction rule",
    sourceNote: "QA unit test rule",
  });
  assert.ok(customRule.id);
  const toggled = toggleInteractionRule(customRule.id);
  assert.equal(toggled.isActive, false);
});

test("7. Inventory reservation against approved prescription and validation guards", () => {
  resetStore({ memoryOnly: true });

  const unapproved = createPrescription({
    patientId: "pat-kabir",
    items: [
      { rawName: "Pantocid", strength: "40 mg", dosage: "40 mg", frequency: "Once daily (OD)", duration: "14 days" },
    ],
  });
  assert.throws(
    () => reserveInventory({ inventoryId: "inv-4", rxCode: unapproved.rxCode, quantity: 5, overrideToday: TEST_TODAY }),
    /Only doctor-approved prescriptions/i
  );

  const approved = approvePrescription(unapproved.id);
  const reserved = reserveInventory({
    inventoryId: "inv-4",
    rxCode: approved.rxCode,
    quantity: 5,
    overrideToday: TEST_TODAY,
  });
  assert.equal(reserved.inventory.quantityAvailable, 13);
  assert.equal(reserved.inventory.reservedQuantity, 5);
  assert.equal(reserved.inventory.status, "Reserved");
  assert.equal(reserved.prescription.status, "RESERVED");

  assert.throws(
    () => reserveInventory({ inventoryId: "inv-4", rxCode: approved.rxCode, quantity: 99, overrideToday: TEST_TODAY }),
    /Insufficient inventory/i
  );
});

test("8. Successful dispensing with valid verified batch and full audit timeline", () => {
  resetStore({ memoryOnly: true });
  const rx = createPrescription({
    patientId: "pat-kabir",
    items: [
      { rawName: "Coumadin", strength: "5 mg", dosage: "5 mg", frequency: "Once daily (OD)", duration: "30 days", dispenseQuantity: 10 },
      { rawName: "Dolo 650", strength: "650 mg", dosage: "650 mg", frequency: "Twice daily (BD)", duration: "5 days", dispenseQuantity: 10 },
    ],
  });

  const approved = approvePrescription(rx.id);
  const dispensed = dispensePrescription({
    rxId: approved.id,
    pharmacyId: "pharm-medcare",
    batchInputs: [
      { medicineName: "Warfarin", batchNumber: "WAR-2026-881", quantity: 10 },
      { medicineName: "Paracetamol", batchNumber: "PCM-2026-410", quantity: 10 },
    ],
    overrideToday: TEST_TODAY,
  });

  assert.equal(dispensed.status, "DISPENSED");
  assert.ok(dispensed.dispensedAt);
  const stages = dispensed.auditEvents.map((e) => e.stage);
  for (const requiredStage of ["Created", "Analysed", "Reviewed", "Approved", "Viewed by pharmacy", "Dispensed"]) {
    assert.ok(stages.includes(requiredStage), `Missing audit stage: ${requiredStage}`);
  }

  // Dispensed prescriptions must reject post-dispense edits or alert acknowledgements
  const anyAlert = dispensed.alerts[0];
  assert.throws(
    () => acknowledgePrescriptionAlert(dispensed.id, anyAlert.id, { doctorComment: "Late edit" }),
    /cannot be modified/i
  );
});

test("9. Blocked dispensing for partial missing batches, expired batch, batch mismatch, and unapproved Rx", () => {
  resetStore({ memoryOnly: true });

  const draftRx = createPrescription({
    patientId: "pat-kabir",
    items: [
      { rawName: "Coumadin", strength: "5 mg", dosage: "5 mg", frequency: "Once daily (OD)", duration: "10 days", dispenseQuantity: 10 },
      { rawName: "Dolo 650", strength: "650 mg", dosage: "650 mg", frequency: "Twice daily (BD)", duration: "5 days", dispenseQuantity: 10 },
    ],
  });
  assert.throws(
    () =>
      dispensePrescription({
        rxId: draftRx.id,
        pharmacyId: "pharm-medcare",
        batchInputs: [
          { medicineName: "Warfarin", batchNumber: "WAR-2026-881", quantity: 10 },
          { medicineName: "Paracetamol", batchNumber: "PCM-2026-410", quantity: 10 },
        ],
        overrideToday: TEST_TODAY,
      }),
    /must be approved by a doctor first/i
  );

  const approved = approvePrescription(draftRx.id);

  // Missing second prescribed medicine batch blocked
  assert.throws(
    () =>
      dispensePrescription({
        rxId: approved.id,
        pharmacyId: "pharm-medcare",
        batchInputs: [{ medicineName: "Warfarin", batchNumber: "WAR-2026-881", quantity: 10 }],
        overrideToday: TEST_TODAY,
      }),
    /Missing verified batch for prescribed medicine "Paracetamol"/i
  );

  // Expired batch blocked
  assert.throws(
    () =>
      dispensePrescription({
        rxId: approved.id,
        pharmacyId: "pharm-medcare",
        batchInputs: [
          { medicineName: "Warfarin", batchNumber: "WAR-2024-102", quantity: 10 },
          { medicineName: "Paracetamol", batchNumber: "PCM-2026-410", quantity: 10 },
        ],
        overrideToday: TEST_TODAY,
      }),
    /Dispensing blocked \(Expired\)/i
  );

  // Batch mismatch blocked
  assert.throws(
    () =>
      dispensePrescription({
        rxId: approved.id,
        pharmacyId: "pharm-medcare",
        batchInputs: [
          { medicineName: "Warfarin", batchNumber: "AMX-2026-999", quantity: 10 },
          { medicineName: "Paracetamol", batchNumber: "PCM-2026-410", quantity: 10 },
        ],
        overrideToday: TEST_TODAY,
      }),
    /Dispensing blocked \(Batch mismatch\)/i
  );
});

test("10. PDF generation & PDF/OCR text extraction round-trip", () => {
  resetStore({ memoryOnly: true });
  const rx = getPrescriptionById("rx-1001");
  const pdfBytes = generatePrescriptionPdf(rx);
  const pdfText = Buffer.from(pdfBytes).toString("latin1");

  assert.ok(pdfText.startsWith("%PDF-1.4"), "Valid PDF 1.4 header required");
  assert.ok(pdfText.includes("xref"), "Valid xref table required");
  assert.ok(pdfText.includes("%%EOF"), "Valid PDF EOF marker required");
  assert.ok(pdfText.includes("RX-2026-1001"), "PDF must include prescription code");

  // Round-trip sample PDF generation -> extractTextFromPdfBuffer -> parsePrescriptionText
  const samplePdfBytes = generateSamplePrescriptionPdf(SAMPLE_PRESCRIPTIONS[0]);
  const extracted = extractTextFromPdfBuffer(samplePdfBytes);
  assert.ok(extracted.includes("Once daily (OD)"), "Escaped parentheses in PDF must survive extraction");
  const parsedItems = parsePrescriptionText(extracted);
  assert.equal(parsedItems.length, 5, "All 5 sample medications should parse from generated PDF");
  assert.equal(parsedItems[0].rawName, "Coumadin");
  assert.equal(parsedItems[0].frequency, "Once daily (OD)");
  assert.equal(parsedItems[0].duration, "30 days");

  // Separatorless OCR line parsing
  const freeform = parsePrescriptionText("1. Lipitor 20mg HS 30 days");
  assert.equal(freeform.length, 1);
  assert.equal(freeform[0].rawName, "Lipitor");
  assert.equal(freeform[0].strength, "20mg");
  assert.equal(freeform[0].frequency, "HS");
  assert.equal(freeform[0].duration, "30 days");
});

test("11. Local repository disk persistence & corruption recovery + optional Prisma fallback", async () => {
  assert.equal(await getOptionalPrisma(), null);

  const prevMode = process.env.RXGUARD_MEMORY_ONLY;
  const dataDir = path.join(process.cwd(), ".data");
  const dataFile = path.join(dataDir, "rxguard-state.json");
  const hadExisting = fs.existsSync(dataFile);
  const backup = hadExisting ? fs.readFileSync(dataFile, "utf8") : null;

  try {
    process.env.RXGUARD_MEMORY_ONLY = "0";
    resetStore();
    const createdPatient = createPatient({
      name: "Persistence QA Patient",
      age: 42,
      gender: "Female",
      conditions: "Asthma",
    });
    saveStore();

    // Clear in-memory cache to simulate server restart
    delete globalThis.__rxguardStore;
    const reloadedStore = getStore();
    assert.ok(
      reloadedStore.patients.some((p) => p.id === createdPatient.id),
      "Patient created before simulated restart must reload from .data/rxguard-state.json"
    );

    // Simulate corrupted JSON file recovery
    fs.writeFileSync(dataFile, "{corrupted-json", "utf8");
    delete globalThis.__rxguardStore;
    const recovered = getStore();
    assert.ok(recovered.patients.length >= 3, "Corrupted store file should fall back cleanly to seeded state");
  } finally {
    process.env.RXGUARD_MEMORY_ONLY = prevMode;
    if (hadExisting && backup !== null) {
      fs.writeFileSync(dataFile, backup, "utf8");
    } else if (fs.existsSync(dataFile)) {
      fs.unlinkSync(dataFile);
    }
    resetStore({ memoryOnly: true });
  }
});

test("12. Signed QR Token (HMAC-SHA256) & Duplicate-Scan Tamper/Counterfeit Alert", () => {
  resetStore({ memoryOnly: true });

  // Digital Rx HMAC verification
  const rx = getPrescriptionById("rx-1001");
  assert.ok(rx.qrSignature, "Seeded approved prescription must carry HMAC signature");
  assert.equal(verifyPrescriptionQrSignature(rx, rx.qrSignature).valid, true);
  assert.equal(verifyPrescriptionQrSignature(rx, "BADSIG1234567890").valid, false);

  // Batch QR HMAC signing & tamper rejection
  const validSignedQr = signBatchPayload({
    batchNumber: "WAR-2026-881",
    medicineName: "Warfarin",
    manufacturer: "Cipla Healthcare Ltd.",
    expiryDate: "2028-01-14",
    serialUnit: "UNIT-NEW-55",
  });
  const okScan = verifyMedicineBatch({
    qrOrBatchInput: validSignedQr,
    expectedMedicineName: "Warfarin",
    pharmacyId: "pharm-medcare",
    overrideToday: TEST_TODAY,
  });
  assert.equal(okScan.verified, true);
  assert.equal(okScan.hmacVerified, true);
  assert.equal(okScan.serialUnit, "UNIT-NEW-55");

  // Tampered signature must block
  const tamperedQr = validSignedQr.slice(0, -4) + "DEAD";
  const badSig = verifyMedicineBatch({
    qrOrBatchInput: tamperedQr,
    expectedMedicineName: "Warfarin",
    pharmacyId: "pharm-medcare",
    overrideToday: TEST_TODAY,
  });
  assert.equal(badSig.blocked, true);
  assert.equal(badSig.resultStatus, "Tampered QR");

  // Duplicate scan of UNIT-NEW-55 at a second pharmacy must trigger counterfeit alert
  const dupScan = verifyMedicineBatch({
    qrOrBatchInput: validSignedQr,
    expectedMedicineName: "Warfarin",
    pharmacyId: "pharm-apollo",
    overrideToday: TEST_TODAY,
  });
  assert.equal(dupScan.blocked, true);
  assert.equal(dupScan.resultStatus, "Duplicate Scan / Counterfeit Alert");
  assert.match(dupScan.blockedReason, /Potential counterfeit/i);

  // Seeded duplicate unit UNIT-CLONE-99 (scanned at Apollo) blocks at MedCare
  const seededDup = verifyMedicineBatch({
    qrOrBatchInput: "WAR-2026-881",
    serialUnit: "UNIT-CLONE-99",
    expectedMedicineName: "Warfarin",
    pharmacyId: "pharm-medcare",
    overrideToday: TEST_TODAY,
  });
  assert.equal(seededDup.blocked, true);
  assert.equal(seededDup.resultStatus, "Duplicate Scan / Counterfeit Alert");
});

test("13. Smart Nearest-Pharmacy Routing & Inter-Pharmacy Stock Transfer", () => {
  resetStore({ memoryOnly: true });

  const ibuRows = searchInventory({ query: "Ibuprofen", overrideToday: TEST_TODAY });
  const medcareOos = ibuRows.find((r) => r.pharmacyId === "pharm-medcare");
  assert.equal(medcareOos.status, "Out of stock");
  assert.ok(medcareOos.nearbyAlternatives.length >= 1);
  assert.equal(medcareOos.nearbyAlternatives[0].pharmacyName, "Apollo Wellness Hub");
  assert.equal(medcareOos.nearbyAlternatives[0].quantityAvailable, 64);

  // Transfer 10 units from Apollo (inv-6) to MedCare Central
  const transferred = routeOrTransferStock({
    fromInventoryId: "inv-6",
    toPharmacyId: "pharm-medcare",
    rxCode: "RX-2026-1001",
    quantity: 10,
    mode: "TRANSFER",
    overrideToday: TEST_TODAY,
  });
  assert.equal(transferred.mode, "TRANSFER");
  assert.equal(transferred.sourceInventory.quantityAvailable, 54);
  assert.equal(transferred.destinationInventory.quantityAvailable, 10);

  // Route & Reserve at nearby pharmacy directly for approved Rx
  const routed = routeOrTransferStock({
    fromInventoryId: "inv-6",
    toPharmacyId: "pharm-medcare",
    rxCode: "RX-2026-1001",
    quantity: 5,
    mode: "RESERVE_NEARBY",
    overrideToday: TEST_TODAY,
  });
  assert.equal(routed.mode, "RESERVE_NEARBY");
  assert.equal(routed.inventory.quantityAvailable, 49);
  const rx = getPrescriptionById("rx-1001");
  assert.ok(rx.auditEvents.some((e) => e.stage === "Routed to Nearby Pharmacy"));
});
