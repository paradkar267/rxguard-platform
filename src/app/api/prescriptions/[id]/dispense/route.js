import { NextResponse } from "next/server";
import { dispensePrescription } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function POST(request, context) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const user = await getSessionUser();
    const prescription = dispensePrescription({
      rxId: id,
      pharmacyId: body.pharmacyId || user?.pharmacyId || "pharm-medcare",
      batchInputs: body.batchInputs || [],
      pharmacistName: user?.role === "PHARMACY" ? user.name : "Priya Nair",
    });
    return NextResponse.json({ prescription });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
