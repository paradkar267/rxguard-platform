import { NextResponse } from "next/server";
import { createPrescription, listPrescriptions } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId") || undefined;
  const status = searchParams.get("status") || undefined;
  return NextResponse.json({ prescriptions: listPrescriptions({ patientId, status }) });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const user = await getSessionUser();
    const prescription = createPrescription({
      ...body,
      actorName: user?.role === "DOCTOR" ? user.name : "Dr. Aarav Mehta",
    });
    return NextResponse.json({ prescription }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
