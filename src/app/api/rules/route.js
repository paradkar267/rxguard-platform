import { NextResponse } from "next/server";
import {
  listInteractionRules,
  toggleInteractionRule,
  upsertInteractionRule,
} from "@/lib/store";

export async function GET() {
  return NextResponse.json({ rules: listInteractionRules() });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const rule = upsertInteractionRule(body);
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json();
    const rule = toggleInteractionRule(body.id);
    return NextResponse.json({ rule });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
