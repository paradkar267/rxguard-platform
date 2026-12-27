import { NextResponse } from "next/server";
import { addMedicine, searchMedicines } from "@/lib/store";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  return NextResponse.json({ medicines: searchMedicines(q) });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const medicine = addMedicine(body);
    return NextResponse.json({ medicine }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
