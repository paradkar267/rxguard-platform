import { NextResponse } from "next/server";
import { createPatient, listPatients } from "@/lib/store";

export async function GET() {
  return NextResponse.json({ patients: listPatients() });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const patient = createPatient(body);
    return NextResponse.json({ patient }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
