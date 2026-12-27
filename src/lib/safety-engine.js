// Clinical safety analysis engine for RxGuard (Demo Dataset Only).
// Pure functions for deterministic validation, interaction checking, and unit testing.

function cleanText(val) {
  return String(val ?? "").trim();
}

function normalizeToken(val) {
  return cleanText(val)
    .toLowerCase()
    .replace(/[^a-z0-9+\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  const pattern = new RegExp(`(?:^|\\s|\\+)${escapeRegex(needle)}(?:$|\\s|\\+)`);
  return pattern.test(haystack);
}

export function normalizeMedicine(rawName, medicines = []) {
  const cleaned = cleanText(rawName);
  if (!cleaned) {
    return {
      medicine: null,
      normalizedName: "",
      activeIngredients: [],
      drugClass: "",
      isRegistered: false,
    };
  }

  const target = normalizeToken(cleaned);
  // Strip trailing dosage suffixes like "Dolo 650 mg" or "Coumadin 5mg" if needed
  const stripped = target.replace(/\b\d+(\.\d+)?\s*(mg|mcg|g|ml)\b/g, "").replace(/\s+/g, " ").trim();

  const findMatch = (candidate) => {
    if (!candidate) return null;
    for (const med of medicines) {
      const generic = normalizeToken(med.genericName);
      if (generic === candidate) return med;
      // Order-insensitive combination match (e.g., "Paracetamol + Ibuprofen")
      if (generic.includes("+") && candidate.includes("+")) {
        const gParts = generic.split("+").map((s) => s.trim()).sort().join("+");
        const cParts = candidate.split("+").map((s) => s.trim()).sort().join("+");
        if (gParts === cParts) return med;
      }
      const brands = Array.isArray(med.brandNames) ? med.brandNames : [];
      for (const brand of brands) {
        const bNorm = normalizeToken(brand);
        if (bNorm === candidate || candidate.startsWith(bNorm + " ") || bNorm.startsWith(candidate + " ")) {
          return med;
        }
      }
      for (const ing of med.activeIngredients || []) {
        if (normalizeToken(ing) === candidate && (med.activeIngredients || []).length === 1) {
          return med;
        }
      }
    }
    return null;
  };

  const matched =
    findMatch(target) ||
    findMatch(stripped) ||
    medicines.find((med) => {
      const names = [med.genericName, ...(med.brandNames || [])].map(normalizeToken);
      return names.some(
        (n) => n.length >= 3 && (containsWholePhrase(target, n) || containsWholePhrase(stripped, n))
      );
    }) ||
    null;

  if (!matched) {
    return {
      medicine: null,
      normalizedName: cleaned,
      activeIngredients: [],
      drugClass: "Unregistered",
      isRegistered: false,
    };
  }

  return {
    medicine: matched,
    normalizedName: matched.genericName,
    activeIngredients: matched.activeIngredients || [matched.genericName],
    drugClass: matched.drugClass,
    isRegistered: matched.isRegistered !== false,
  };
}

export function parseNumericDoseMg(dosageStr, strengthStr) {
  const tryParse = (str) => {
    const s = cleanText(str).toLowerCase();
    if (!s) return null;
    const match = s.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|tab|tablet|tablets|cap|capsule|capsules)?/i);
    if (!match) return null;
    const num = Number.parseFloat(match[1]);
    if (!Number.isFinite(num)) return null;
    const unit = (match[2] || "mg").toLowerCase();
    if (unit === "g") return { value: num * 1000, unit: "mg", rawValue: num, rawUnit: unit };
    if (unit === "mcg") return { value: num / 1000, unit: "mg", rawValue: num, rawUnit: unit };
    if (unit.startsWith("tab") || unit.startsWith("cap")) {
      // If dosage says "1 tablet", fall back to strength mg if available
      const strengthParsed = strengthStr ? tryParse(strengthStr) : null;
      if (strengthParsed && strengthParsed.unit === "mg") {
        return { value: num * strengthParsed.value, unit: "mg", rawValue: num, rawUnit: unit };
      }
      return { value: null, unit: unit, rawValue: num, rawUnit: unit };
    }
    return { value: num, unit, rawValue: num, rawUnit: unit };
  };

  return tryParse(dosageStr);
}

export function parseFrequencyPerDay(freqStr) {
  const f = normalizeToken(freqStr);
  if (!f) return null;
  const numMatch = f.match(/(\d+)\s*(?:times|x)\s*(?:a\s*)?(?:day|daily)?/);
  if (numMatch) return Number.parseInt(numMatch[1], 10);
  if (/\b(qid|four times|4x|q6h|every 6)\b/.test(f)) return 4;
  if (/\b(tds|tid|thrice|three times|3x|q8h|every 8)\b/.test(f)) return 3;
  if (/\b(bd|bid|twice|2x|q12h|every 12)\b/.test(f)) return 2;
  if (/\b(q4h|every 4)\b/.test(f)) return 6;
  if (/\b(od|once|daily|qd|hs|bedtime|nocte|morning)\b/.test(f)) return 1;
  return null;
}

export function parseDurationDays(durationStr) {
  const d = cleanText(durationStr).toLowerCase();
  if (!d) return null;
  const match = d.match(/(-?\d+(?:\.\d+)?)\s*(day|days|d|week|weeks|wk|wks|month|months|mo)?/);
  if (!match) return { valid: false, days: null };
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num) || num <= 0) return { valid: false, days: num };
  const unit = match[2] || "days";
  if (unit.startsWith("w")) return { valid: true, days: num * 7 };
  if (unit.startsWith("m")) return { valid: true, days: num * 30 };
  return { valid: true, days: num };
}

function allergyMatchesMedicine(allergenStr, item) {
  const a = normalizeToken(allergenStr);
  if (!a) return false;
  const ingTokens = (item.activeIngredients || []).map(normalizeToken);
  const classToken = normalizeToken(item.drugClass);
  const nameToken = normalizeToken(item.normalizedName);

  if (ingTokens.some((i) => i.includes(a) || a.includes(i))) return true;
  if (nameToken.includes(a) || a.includes(nameToken)) return true;
  if (classToken.includes(a)) return true;

  // Common demo cross-reactivity families & synonyms
  if (
    (a.includes("penicillin") || a.includes("beta lactam")) &&
    (classToken.includes("penicillin") ||
      ingTokens.some((i) => i.includes("amoxicillin") || i.includes("ampicillin")))
  ) {
    return true;
  }
  if ((a.includes("sulfa") || a.includes("sulfonamide")) && (classToken.includes("sulfonamide") || ingTokens.some((i) => i.includes("sulfamethoxazole")))) {
    return true;
  }
  if (a.includes("nsaid") && classToken.includes("nsaid")) {
    return true;
  }
  if (a.includes("salicylate") && ingTokens.some((i) => i.includes("aspirin"))) {
    return true;
  }
  if (a.includes("acetaminophen") && ingTokens.some((i) => i.includes("paracetamol"))) {
    return true;
  }
  return false;
}

export function analyzePrescription({
  items = [],
  patient = null,
  medicines = [],
  interactionRules = [],
  existingAlerts = [],
}) {
  const existingBySignature = new Map();
  for (const prev of existingAlerts) {
    const key = `${prev.category}|${(prev.medicineNames || []).slice().sort().join("+")}|${prev.title}`;
    existingBySignature.set(key, prev);
  }

  const preserveDoctorReview = (alert) => {
    const key = `${alert.category}|${(alert.medicineNames || []).slice().sort().join("+")}|${alert.title}`;
    const prev = existingBySignature.get(key);
    if (prev && prev.reviewStatus === "Acknowledged by Doctor") {
      return {
        ...alert,
        reviewStatus: prev.reviewStatus,
        doctorComment: prev.doctorComment || null,
        reviewedAt: prev.reviewedAt || null,
      };
    }
    return alert;
  };

  const normalizedItems = items.map((item, idx) => {
    const rawName = cleanText(item.rawName || item.name);
    const norm = normalizeMedicine(rawName, medicines);
    const displayName =
      norm.medicine && cleanText(rawName).toLowerCase() !== norm.normalizedName.toLowerCase()
        ? `${norm.normalizedName} (${rawName})`
        : norm.normalizedName || rawName || `Item #${idx + 1}`;

    return {
      ...item,
      id: item.id || `item-${idx + 1}`,
      rawName,
      medicineId: norm.medicine?.id || null,
      normalizedName: norm.normalizedName,
      displayName,
      activeIngredients: norm.activeIngredients,
      drugClass: norm.drugClass,
      isRegistered: norm.isRegistered,
      maxDailyDoseMg: norm.medicine?.maxDailyDoseMg || null,
      strength: cleanText(item.strength),
      dosage: cleanText(item.dosage),
      frequency: cleanText(item.frequency),
      duration: cleanText(item.duration),
      instructions: cleanText(item.instructions),
      dispenseQuantity: Number(item.dispenseQuantity) > 0 ? Number(item.dispenseQuantity) : 10,
      safetyStatus: "GREEN",
    };
  });

  const alerts = [];
  const itemWorstSeverity = new Map();
  const markSeverity = (itemId, sev) => {
    const current = itemWorstSeverity.get(itemId) || "GREEN";
    if (sev === "RED" || (sev === "AMBER" && current === "GREEN")) {
      itemWorstSeverity.set(itemId, sev);
    }
  };

  let alertSeq = 1;
  const pushAlert = (payload, affectedItemIds = []) => {
    const alert = preserveDoctorReview({
      id: `alt-gen-${alertSeq++}`,
      ...payload,
    });
    alerts.push(alert);
    for (const id of affectedItemIds) {
      markSeverity(id, alert.severity);
    }
  };

  // 1. Per-item validation: empty name, unregistered, missing details, dosage, frequency, duration
  for (const item of normalizedItems) {
    if (!item.rawName) {
      pushAlert(
        {
          category: "MISSING_DETAIL",
          severity: "RED",
          title: "Empty Medicine Name",
          medicineNames: [item.displayName],
          reason: "A prescription row has an empty medicine name.",
          recommendedAction: "Doctor review required: enter a valid medicine name or remove the empty row.",
          sourceNote: "Demo input validation rule",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
      continue;
    }

    if (!item.isRegistered) {
      pushAlert(
        {
          category: "UNREGISTERED",
          severity: "RED",
          title: `Unregistered Medicine: ${item.rawName}`,
          medicineNames: [item.rawName],
          reason: `"${item.rawName}" does not match any registered medicine in the RxGuard demo formulary. Interactions and dosage limits cannot be verified automatically.`,
          recommendedAction:
            "Doctor review required: verify spelling, select a registered formulary item, or confirm manual clinical review.",
          sourceNote: "Demo formulary registry check",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    }

    if (!item.strength) {
      pushAlert(
        {
          category: "MISSING_DETAIL",
          severity: "AMBER",
          title: `Missing Strength for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: "Tablet/capsule strength is missing, which increases dispensing ambiguity at the pharmacy.",
          recommendedAction: "Doctor review required: specify exact strength (for example, 500 mg).",
          sourceNote: "Demo prescription completeness check",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    }

    const parsedDose = parseNumericDoseMg(item.dosage, item.strength);
    if (!item.dosage || !parsedDose || (parsedDose.rawValue !== null && parsedDose.rawValue <= 0)) {
      pushAlert(
        {
          category: "DOSAGE",
          severity: "RED",
          title: `Invalid or Missing Dosage for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: item.dosage
            ? `Dosage "${item.dosage}" is invalid or non-positive.`
            : "Dosage per administration is missing.",
          recommendedAction: "Doctor review required: provide a valid positive numeric dosage (e.g. 500 mg).",
          sourceNote: "Demo dosage validation rule",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    }

    const freqPerDay = parseFrequencyPerDay(item.frequency);
    if (!item.frequency) {
      pushAlert(
        {
          category: "MISSING_DETAIL",
          severity: "AMBER",
          title: `Missing Dosing Frequency for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: "Frequency (e.g. OD, BD, TDS) is omitted from the prescription item.",
          recommendedAction: "Doctor review required: specify clear dosing frequency before issuing prescription.",
          sourceNote: "Demo prescription completeness check",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    } else if (!freqPerDay) {
      pushAlert(
        {
          category: "DOSAGE",
          severity: "AMBER",
          title: `Unclear Frequency Format for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: `Frequency "${item.frequency}" could not be mapped cleanly to daily administrations for max-dose calculation.`,
          recommendedAction: "Doctor review advised: clarify schedule (e.g. Once daily (OD), Twice daily (BD)).",
          sourceNote: "Demo frequency parser rule",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    }

    const parsedDuration = parseDurationDays(item.duration);
    if (!item.duration) {
      pushAlert(
        {
          category: "DURATION",
          severity: "AMBER",
          title: `Missing Duration for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: "Treatment duration (number of days) is missing.",
          recommendedAction: "Doctor review required: specify treatment duration (e.g. 7 days or 30 days).",
          sourceNote: "Demo duration validation rule",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    } else if (!parsedDuration || !parsedDuration.valid) {
      pushAlert(
        {
          category: "DURATION",
          severity: "RED",
          title: `Invalid Duration for ${item.displayName}`,
          medicineNames: [item.displayName],
          reason: `Duration "${item.duration}" is invalid or non-positive.`,
          recommendedAction: "Doctor review required: enter a positive number of treatment days.",
          sourceNote: "Demo duration validation rule",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    } else if (
      item.drugClass.toLowerCase().includes("antibiotic") &&
      parsedDuration.days > 14
    ) {
      pushAlert(
        {
          category: "DURATION",
          severity: "AMBER",
          title: `Extended Antibiotic Duration (${parsedDuration.days} days)`,
          medicineNames: [item.displayName],
          reason: `Antibiotic duration of ${parsedDuration.days} days exceeds standard 14-day acute course threshold in demo dataset.`,
          recommendedAction: "Doctor review advised: confirm extended antimicrobial duration is clinically intended.",
          sourceNote: "Demo antibiotic stewardship duration check",
          reviewStatus: "Pending Review",
        },
        [item.id]
      );
    }

    // Daily dose ceiling check
    if (
      item.maxDailyDoseMg &&
      parsedDose &&
      parsedDose.unit === "mg" &&
      parsedDose.value &&
      freqPerDay
    ) {
      const dailyTotal = parsedDose.value * freqPerDay;
      if (dailyTotal > item.maxDailyDoseMg) {
        pushAlert(
          {
            category: "DOSAGE",
            severity: "RED",
            title: `Excessive Daily Dose Alert: ${item.normalizedName}`,
            medicineNames: [item.displayName],
            reason: `Calculated daily dose (${dailyTotal} mg/day) exceeds the demo formulary ceiling of ${item.maxDailyDoseMg} mg/day for ${item.normalizedName}.`,
            recommendedAction:
              "Doctor review required: reduce single dose or dosing frequency to stay within safe limits.",
            sourceNote: `Demo formulary max daily dose reference (${item.maxDailyDoseMg} mg/day)`,
            reviewStatus: "Pending Review",
          },
          [item.id]
        );
      }
    }
  }

  // 2. Patient Allergy Conflict Detection
  if (patient && Array.isArray(patient.allergies) && patient.allergies.length > 0) {
    for (const item of normalizedItems) {
      if (!item.rawName) continue;
      for (const allergy of patient.allergies) {
        if (allergyMatchesMedicine(allergy.allergen, item)) {
          pushAlert(
            {
              category: "ALLERGY",
              severity: "RED",
              title: `Patient Allergy Conflict: ${allergy.allergen}`,
              medicineNames: [item.displayName],
              reason: `Patient ${patient.name} has a documented ${allergy.severity} allergy to ${allergy.allergen} (${allergy.reactionNote || "reaction noted"}). ${item.displayName} belongs to class ${item.drugClass}.`,
              recommendedAction:
                "Doctor review required: do not dispense; doctor must remove or change the offending medicine before approval.",
              sourceNote: "Demo patient allergy cross-reactivity check",
              reviewStatus: "Pending Review",
            },
            [item.id]
          );
        }
      }
    }
  }

  // 3. Duplicate Active Ingredient Detection
  const ingredientMap = new Map();
  for (const item of normalizedItems) {
    for (const ing of item.activeIngredients || []) {
      const key = normalizeToken(ing);
      if (!key) continue;
      if (!ingredientMap.has(key)) ingredientMap.set(key, { label: ing, items: [] });
      ingredientMap.get(key).items.push(item);
    }
  }

  for (const [, entry] of ingredientMap.entries()) {
    if (entry.items.length > 1) {
      const names = entry.items.map((i) => i.displayName);
      pushAlert(
        {
          category: "DUPLICATE",
          severity: "RED",
          title: `Duplicate Active Ingredient: ${entry.label}`,
          medicineNames: names,
          reason: `Multiple prescribed items (${names.join(" and ")}) contain the same active ingredient "${entry.label}", risking cumulative overdose and duplicate therapy.`,
          recommendedAction:
            "Doctor review required: remove duplicate product or edit regimen so only one source of this active ingredient remains unless explicitly intended.",
          sourceNote: "Demo active-ingredient deduplication rule",
          reviewStatus: "Pending Review",
        },
        entry.items.map((i) => i.id)
      );
    }
  }

  // 4. Drug-Drug Interaction Checking (among prescribed items + active patient meds)
  const activeRules = (interactionRules || []).filter((r) => r.isActive !== false);
  const firedPairs = new Set();

  for (let i = 0; i < normalizedItems.length; i++) {
    for (let j = i + 1; j < normalizedItems.length; j++) {
      const a = normalizedItems[i];
      const b = normalizedItems[j];
      const ingA = a.activeIngredients.map(normalizeToken);
      const ingB = b.activeIngredients.map(normalizeToken);

      for (const rule of activeRules) {
        const rA = normalizeToken(rule.drugA);
        const rB = normalizeToken(rule.drugB);
        const matchForward = ingA.includes(rA) && ingB.includes(rB);
        const matchReverse = ingA.includes(rB) && ingB.includes(rA);
        if (!matchForward && !matchReverse) continue;

        const pairKey = `${rule.id}|${[a.id, b.id].sort().join("|")}`;
        if (firedPairs.has(pairKey)) continue;
        firedPairs.add(pairKey);

        pushAlert(
          {
            category: "INTERACTION",
            severity: rule.severity === "RED" ? "RED" : "AMBER",
            title: `Drug-Drug Interaction: ${rule.drugA} + ${rule.drugB}`,
            medicineNames: [a.displayName, b.displayName],
            reason: rule.reason,
            recommendedAction: rule.recommendedAction,
            sourceNote: rule.sourceNote || "Demo-only clinical interaction rule",
            reviewStatus: "Pending Review",
          },
          [a.id, b.id]
        );
      }
    }
  }

  // Check against patient's pre-existing currentMedications text (if not already in prescription)
  if (patient && cleanText(patient.currentMedications)) {
    const existingMedNorm = normalizeMedicine(patient.currentMedications, medicines);
    if (existingMedNorm.medicine) {
      const alreadyInRx = normalizedItems.some(
        (it) => it.normalizedName === existingMedNorm.normalizedName
      );
      if (!alreadyInRx) {
        for (const item of normalizedItems) {
          const ingItem = item.activeIngredients.map(normalizeToken);
          const ingExisting = existingMedNorm.activeIngredients.map(normalizeToken);
          for (const rule of activeRules) {
            const rA = normalizeToken(rule.drugA);
            const rB = normalizeToken(rule.drugB);
            if (
              (ingItem.includes(rA) && ingExisting.includes(rB)) ||
              (ingItem.includes(rB) && ingExisting.includes(rA))
            ) {
              pushAlert(
                {
                  category: "INTERACTION",
                  severity: rule.severity === "RED" ? "RED" : "AMBER",
                  title: `Interaction with Active Medication: ${existingMedNorm.normalizedName}`,
                  medicineNames: [item.displayName, `${existingMedNorm.normalizedName} (Active Med)`],
                  reason: `${rule.reason} Patient profile lists active ${existingMedNorm.normalizedName}.`,
                  recommendedAction: rule.recommendedAction,
                  sourceNote: rule.sourceNote || "Demo-only active medication interaction rule",
                  reviewStatus: "Pending Review",
                },
                [item.id]
              );
            }
          }
        }
      }
    }
  }

  // 5. Assign final per-item safety status & generate Green passed checks
  for (const item of normalizedItems) {
    const sev = itemWorstSeverity.get(item.id) || "GREEN";
    item.safetyStatus = sev;
    if (sev === "GREEN" && item.rawName) {
      alerts.push({
        id: `alt-gen-${alertSeq++}`,
        category: "PASSED",
        severity: "GREEN",
        title: `No Major Issue Found in Demo Dataset: ${item.displayName}`,
        medicineNames: [item.displayName],
        reason:
          "Strength, dosage, frequency, duration, allergy, duplicate ingredient, and demo interaction checks passed.",
        recommendedAction: "No corrective action required in demo dataset.",
        sourceNote: "Demo dataset safety verification",
        reviewStatus: "Passed",
        doctorComment: null,
        reviewedAt: null,
      });
    }
  }

  const highRiskCount = alerts.filter((a) => a.severity === "RED").length;
  const warningCount = alerts.filter((a) => a.severity === "AMBER").length;
  const passedCount = alerts.filter((a) => a.severity === "GREEN").length;
  const riskLevel = highRiskCount > 0 ? "RED" : warningCount > 0 ? "AMBER" : "GREEN";

  const unresolvedRedCount = alerts.filter(
    (a) => a.severity === "RED" && a.reviewStatus === "Pending Review"
  ).length;
  const unresolvedAmberCount = alerts.filter(
    (a) => a.severity === "AMBER" && a.reviewStatus === "Pending Review"
  ).length;

  return {
    items: normalizedItems,
    alerts,
    summary: {
      totalMedicines: normalizedItems.filter((i) => i.rawName).length,
      highRiskCount,
      warningCount,
      passedCount,
      unresolvedRedCount,
      unresolvedAmberCount,
      riskLevel,
      canApprove: normalizedItems.filter((i) => i.rawName).length > 0 && unresolvedRedCount === 0,
      approvalStatus:
        unresolvedRedCount > 0
          ? "Blocked Pending High-Risk Doctor Review"
          : unresolvedAmberCount > 0
            ? "Ready for Doctor Sign-off (Amber Warnings Present)"
            : "Ready for Safety-Validated Approval",
    },
  };
}
