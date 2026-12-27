import { NextResponse } from "next/server";
import { routeOrTransferStock } from "@/lib/store";
import { getSessionUser } from "@/lib/auth";

export async function POST(request) {
  try {
    const body = await request.json();
    const user = await getSessionUser();
    const result = routeOrTransferStock({
      ...body,
      actorName: user?.role === "PHARMACY" ? user.name : "Priya Nair",
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
