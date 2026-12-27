import { NextResponse } from "next/server";
import { generatePrescriptionPdf } from "@/lib/pdf";
import { getPrescriptionById } from "@/lib/store";

export async function GET(_request, context) {
  const { id } = await context.params;
  const rx = getPrescriptionById(id);
  if (!rx) {
    return NextResponse.json({ error: "Prescription not found." }, { status: 404 });
  }
  if (!rx.approvedAt) {
    return NextResponse.json(
      { error: "Prescription must be safety-validated and approved by a doctor before PDF export." },
      { status: 400 }
    );
  }

  const pdfBytes = generatePrescriptionPdf(rx);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${rx.rxCode}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
