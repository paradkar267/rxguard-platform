// Practical OCR & Prescription Text Extraction Helper for RxGuard.
// Parses structured lines from OCR output, uploaded text, or PDF text streams,
// and always provides editable rows for manual doctor correction.

export function parsePrescriptionText(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  const freqRegex =
    /\b(\d+\s*(?:times|x)\s*(?:a\s*)?(?:day|daily)|once daily|twice daily|three times daily|four times daily|at bedtime|od|bd|bid|tds|tid|qid|hs|q4h|q6h|q8h|q12h)\b(?:\s*\([^)]+\))?/i;
  const durationRegex = /(?:x|for)?\s*(\d+\s*(?:days?|weeks?|wks?|months?|mos?))\b/i;
  const strengthRegex = /(\d+(?:\.\d+)?\s*(?:\/\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|g|ml))/i;

  for (const line of lines) {
    // Skip header, disclaimer, or non-medication prose lines
    if (
      /^(rx\s*-|rxguard|patient:|doctor:|prescribing|date:|clinic:|diagnosis:|note:|status:|risk|approval|verification|prescribed medications|disclaimer:|this prototype|professional medical|={3,}|-{3,}|instructions:)/i.test(
        line
      ) ||
      /(demonstration purposes|does not replace professional medical advice)/i.test(line)
    ) {
      continue;
    }

    const hasListPrefix = /^(?:\d+[.)]\s*|[-•*]\s*)/.test(line);
    // Remove leading numbering like "1." or "-" or "•"
    const cleaned = line.replace(/^(?:\d+[.)]\s*|[-•*]\s*)/, "").trim();
    if (cleaned.length < 3) continue;

    // Try structured dash/pipe format first: "Coumadin 5 mg - 5 mg Once daily (OD) x 30 days - instructions"
    const parts = cleaned.split(/\s+[-–—|]\s+/);
    let medChunk = parts[0] || cleaned;

    const strengthMatch = cleaned.match(strengthRegex);
    const freqMatch = cleaned.match(freqRegex);
    const durationMatch = cleaned.match(durationRegex);

    // Ignore wrapped prose sentences that lack list prefix and any clinical medication markers
    if (!hasListPrefix && !strengthMatch && !freqMatch && !durationMatch && /\.$/.test(cleaned)) {
      continue;
    }

    // If no dash separator was used, strip frequency & duration clauses from medChunk too
    if (parts.length === 1) {
      medChunk = medChunk.replace(freqRegex, "").replace(durationRegex, "");
    }

    const rawName = medChunk
      .replace(strengthRegex, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!rawName || /^\d+$/.test(rawName)) continue;

    const strength = strengthMatch ? strengthMatch[1].replace(/\s+/g, " ").trim() : "";
    const dosageMatch = (parts[1] || cleaned).match(
      /(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|tablet|tablets|tab|tabs|capsule|cap))/i
    );
    const dosage = dosageMatch ? dosageMatch[1].trim() : strength;
    const frequency = freqMatch ? freqMatch[0].trim() : "";
    const duration = durationMatch ? durationMatch[1].trim() : "";
    const instructions = parts.length >= 3 ? parts.slice(2).join(" · ").trim() : "";

    items.push({
      rawName,
      strength,
      dosage,
      frequency,
      duration,
      instructions,
      dispenseQuantity: 10,
    });
  }

  return items;
}

function unescapePdfString(s) {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

// Lightweight pure-JS PDF text extractor for uncompressed/simple text PDFs
// ponytail: full scanned-PDF rendering requires pdfjs-dist worker setup; this parses standard PDF literal/TJ text operators cleanly.
export function extractTextFromPdfBuffer(buffer) {
  const text = Buffer.from(buffer).toString("latin1");
  const chunks = [];
  const tjMatches = text.match(/\(((?:\\.|[^()\\])*)\)\s*Tj/g) || [];
  for (const m of tjMatches) {
    const inner = m.replace(/^\(/, "").replace(/\)\s*Tj$/, "");
    chunks.push(unescapePdfString(inner));
  }
  const tjArrayMatches = text.match(/\[(.*?)\]\s*TJ/gs) || [];
  for (const arr of tjArrayMatches) {
    const innerStrings = arr.match(/\(((?:\\.|[^()\\])*)\)/g) || [];
    chunks.push(innerStrings.map((s) => unescapePdfString(s.slice(1, -1))).join(""));
  }
  return chunks
    .join("\n")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}
