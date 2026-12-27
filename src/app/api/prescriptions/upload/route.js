import { NextResponse } from "next/server";
import { extractTextFromPdfBuffer, parsePrescriptionText } from "@/lib/ocr";
import { normalizeMedicine } from "@/lib/safety-engine";
import { getStore } from "@/lib/store";

export async function POST(request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let rawText = "";
    let fileName = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const providedText = formData.get("ocrText");
      if (providedText && String(providedText).trim()) {
        rawText = String(providedText);
      }
      if (file && typeof file.arrayBuffer === "function") {
        fileName = file.name || "uploaded-prescription";
        const buf = Buffer.from(await file.arrayBuffer());
        if (!rawText) {
          if (fileName.toLowerCase().endsWith(".pdf")) {
            rawText = extractTextFromPdfBuffer(buf);
          } else if (
            fileName.toLowerCase().endsWith(".txt") ||
            fileName.toLowerCase().endsWith(".csv")
          ) {
            rawText = buf.toString("utf8");
          }
        }
      }
    } else {
      const body = await request.json();
      rawText = String(body.rawText || body.ocrText || "");
      fileName = String(body.fileName || "");
    }

    const parsedItems = parsePrescriptionText(rawText);
    const medicines = getStore().medicines;
    const enriched = parsedItems.map((item) => {
      const norm = normalizeMedicine(item.rawName, medicines);
      return {
        ...item,
        normalizedPreview: norm.normalizedName,
        isRegistered: norm.isRegistered,
      };
    });

    return NextResponse.json({
      fileName,
      rawText,
      items: enriched,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
