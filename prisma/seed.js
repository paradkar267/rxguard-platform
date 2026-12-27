import { PrismaClient } from "@prisma/client";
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
} from "../src/lib/seed-data.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding RxGuard PostgreSQL database...");

  for (const u of DEMO_USERS) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, password: u.password, pharmacyId: u.pharmacyId || null },
      create: {
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        password: u.password,
        pharmacyId: u.pharmacyId || null,
      },
    });
  }

  for (const d of DEMO_DOCTORS) {
    await prisma.doctor.upsert({
      where: { id: d.id },
      update: { name: d.name, specialty: d.specialty, licenseNumber: d.licenseNumber, hospital: d.hospital },
      create: d,
    });
  }

  for (const p of DEMO_PATIENTS) {
    await prisma.patient.upsert({
      where: { id: p.id },
      update: {
        name: p.name,
        age: p.age,
        gender: p.gender,
        phone: p.phone,
        conditions: p.conditions,
        currentMedications: p.currentMedications,
      },
      create: {
        id: p.id,
        userId: p.userId || null,
        name: p.name,
        age: p.age,
        gender: p.gender,
        phone: p.phone,
        conditions: p.conditions,
        currentMedications: p.currentMedications,
      },
    });
    for (const alg of p.allergies || []) {
      await prisma.patientAllergy.upsert({
        where: { id: alg.id },
        update: { allergen: alg.allergen, severity: alg.severity, reactionNote: alg.reactionNote },
        create: {
          id: alg.id,
          patientId: p.id,
          allergen: alg.allergen,
          severity: alg.severity,
          reactionNote: alg.reactionNote,
        },
      });
    }
  }

  for (const m of DEMO_MEDICINES) {
    await prisma.medicine.upsert({
      where: { id: m.id },
      update: {
        genericName: m.genericName,
        brandNamesJson: JSON.stringify(m.brandNames),
        activeIngredients: JSON.stringify(m.activeIngredients),
        drugClass: m.drugClass,
        standardStrength: m.standardStrength,
        maxDailyDoseMg: m.maxDailyDoseMg,
        unit: m.unit,
        isRegistered: m.isRegistered,
        description: m.description,
      },
      create: {
        id: m.id,
        genericName: m.genericName,
        brandNamesJson: JSON.stringify(m.brandNames),
        activeIngredients: JSON.stringify(m.activeIngredients),
        drugClass: m.drugClass,
        standardStrength: m.standardStrength,
        maxDailyDoseMg: m.maxDailyDoseMg,
        unit: m.unit,
        isRegistered: m.isRegistered,
        description: m.description,
      },
    });
  }

  for (const r of DEMO_INTERACTION_RULES) {
    await prisma.drugInteractionRule.upsert({
      where: { id: r.id },
      update: r,
      create: r,
    });
  }

  for (const ph of DEMO_PHARMACIES) {
    await prisma.pharmacy.upsert({
      where: { id: ph.id },
      update: ph,
      create: ph,
    });
  }

  for (const b of DEMO_BATCHES) {
    await prisma.medicineBatch.upsert({
      where: { id: b.id },
      update: b,
      create: b,
    });
  }

  for (const inv of DEMO_INVENTORY) {
    await prisma.pharmacyInventory.upsert({
      where: { id: inv.id },
      update: inv,
      create: inv,
    });
  }

  for (const rx of INITIAL_PRESCRIPTIONS) {
    const exists = await prisma.prescription.findUnique({ where: { id: rx.id } });
    if (!exists) {
      await prisma.prescription.create({
        data: {
          id: rx.id,
          rxCode: rx.rxCode,
          patientId: rx.patientId,
          doctorId: rx.doctorId,
          status: rx.status,
          riskLevel: rx.riskLevel,
          summaryJson: JSON.stringify(rx.summary),
          sourceType: rx.sourceType,
          doctorNotes: rx.doctorNotes,
          approvedAt: rx.approvedAt ? new Date(rx.approvedAt) : null,
          qrPayload: rx.qrPayload,
          dispensedAt: rx.dispensedAt ? new Date(rx.dispensedAt) : null,
          dispensedByPharmacyId: rx.dispensedByPharmacyId || null,
          items: {
            create: rx.items.map((it) => ({
              id: it.id,
              medicineId: it.medicineId,
              rawName: it.rawName,
              normalizedName: it.normalizedName,
              activeIngredients: JSON.stringify(it.activeIngredients),
              strength: it.strength,
              dosage: it.dosage,
              frequency: it.frequency,
              duration: it.duration,
              instructions: it.instructions,
              safetyStatus: it.safetyStatus,
              dispenseQuantity: it.dispenseQuantity,
            })),
          },
          alerts: {
            create: rx.alerts.map((al) => ({
              id: al.id,
              category: al.category,
              severity: al.severity,
              title: al.title,
              medicineNamesJson: JSON.stringify(al.medicineNames),
              reason: al.reason,
              recommendedAction: al.recommendedAction,
              sourceNote: al.sourceNote,
              reviewStatus: al.reviewStatus,
              doctorComment: al.doctorComment || null,
              reviewedAt: al.reviewedAt ? new Date(al.reviewedAt) : null,
            })),
          },
          auditEvents: {
            create: rx.auditEvents.map((ev) => ({
              id: ev.id,
              stage: ev.stage,
              actorName: ev.actorName,
              actorRole: ev.actorRole,
              summary: ev.summary,
              details: ev.details || null,
              createdAt: new Date(ev.createdAt),
            })),
          },
        },
      });
    }
  }

  for (const vlog of INITIAL_VERIFICATION_LOGS) {
    await prisma.verificationLog.upsert({
      where: { id: vlog.id },
      update: {},
      create: {
        id: vlog.id,
        prescriptionId: vlog.prescriptionId,
        pharmacyId: vlog.pharmacyId,
        batchNumber: vlog.batchNumber,
        medicineName: vlog.medicineName,
        resultStatus: vlog.resultStatus,
        blockedReason: vlog.blockedReason,
        verifiedBy: vlog.verifiedBy,
        createdAt: new Date(vlog.createdAt),
      },
    });
  }

  for (const n of INITIAL_NOTIFICATIONS) {
    await prisma.notification.upsert({
      where: { id: n.id },
      update: {},
      create: {
        id: n.id,
        role: n.role,
        title: n.title,
        message: n.message,
        type: n.type,
        read: n.read,
        prescriptionId: n.prescriptionId,
        createdAt: new Date(n.createdAt),
      },
    });
  }

  console.log("RxGuard database seeded successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
