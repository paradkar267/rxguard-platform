import { NextResponse } from "next/server";
import {
  getPrescriptionById,
  recordPharmacyView,
  updatePrescriptionItems,
  verifyPrescriptionQrSignature,
} from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function GET(request, context) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const viewerRole = searchParams.get("viewerRole");
  const sig = searchParams.get("sig") || "";
  const user = await getSessionUser();

  let prescription = getPrescriptionById(id);
  if (!prescription) {
    return NextResponse.json({ error: "Prescription not found." }, { status: 404 });
  }

  if (viewerRole === "PHARMACY" || user?.role === "PHARMACY") {
    prescription = recordPharmacyView(id, {
      actorName: user?.role === "PHARMACY" ? user.name : "Priya Nair",
    });
  }

  const qrSignatureCheck = verifyPrescriptionQrSignature(prescription, sig);
  return NextResponse.json({ prescription, qrSignatureCheck });
}

export async function PATCH(request, context) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const user = await getSessionUser();
    const prescription = updatePrescriptionItems(id, {
      ...body,
      actorName: user?.role === "DOCTOR" ? user.name : "Dr. Aarav Mehta",
    });
    return NextResponse.json({ prescription });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
