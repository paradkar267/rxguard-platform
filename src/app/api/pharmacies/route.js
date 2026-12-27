import { NextResponse } from "next/server";
import { addPharmacy, listPharmacies } from "@/lib/store";

export async function GET() {
  return NextResponse.json({ pharmacies: listPharmacies() });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const pharmacy = addPharmacy(body);
    return NextResponse.json({ pharmacy }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
