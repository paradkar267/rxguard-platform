import { NextResponse } from "next/server";
import { acknowledgePrescriptionAlert } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function POST(request, context) {
  try {
    const { id, alertId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const user = await getSessionUser();
    const prescription = acknowledgePrescriptionAlert(id, alertId, {
      doctorComment: body.doctorComment,
      actorName: user?.role === "DOCTOR" ? user.name : "Dr. Aarav Mehta",
    });
    return NextResponse.json({ prescription });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
