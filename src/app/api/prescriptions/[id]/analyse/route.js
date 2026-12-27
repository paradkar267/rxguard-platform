import { NextResponse } from "next/server";
import { getPrescriptionById, updatePrescriptionItems } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function POST(request, context) {
  try {
    const { id } = await context.params;
    const existing = getPrescriptionById(id);
    if (!existing) {
      return NextResponse.json({ error: "Prescription not found." }, { status: 404 });
    }
    const body = await request.json().catch(() => ({}));
    const user = await getSessionUser();
    const prescription = updatePrescriptionItems(id, {
      items: body.items || existing.items,
      doctorNotes: body.doctorNotes ?? existing.doctorNotes,
      actorName: user?.role === "DOCTOR" ? user.name : "Dr. Aarav Mehta",
    });
    return NextResponse.json({ prescription });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
