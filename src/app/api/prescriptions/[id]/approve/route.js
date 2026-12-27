import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { approvePrescription } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function POST(request, context) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const user = await getSessionUser();
    const prescription = approvePrescription(id, {
      doctorNotes: body.doctorNotes,
      actorName: user?.role === "DOCTOR" ? user.name : "Dr. Aarav Mehta",
    });

    const origin = request.headers.get("origin") || "";
    const verifyUrl = origin ? `${origin}${prescription.qrPayload}` : prescription.qrPayload;
    const qrSvg = await QRCode.toString(verifyUrl, { type: "svg", margin: 1, width: 200 });

    return NextResponse.json({ prescription, qrSvg, verifyUrl });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
