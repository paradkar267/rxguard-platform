import { NextResponse } from "next/server";
import {
  getStore,
  listVerificationLogs,
  verifyMedicineBatch,
} from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const store = getStore();
  return NextResponse.json({
    logs: listVerificationLogs(),
    batches: store.batches,
    serializedScans: store.serializedScans || [],
  });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const user = await getSessionUser();
    const result = verifyMedicineBatch({
      ...body,
      verifiedBy: user?.role === "PHARMACY" ? user.name : "Priya Nair",
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
