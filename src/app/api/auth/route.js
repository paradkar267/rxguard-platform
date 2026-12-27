import { NextResponse } from "next/server";
import { authenticateUser, getStore, getStorageMode } from "@/lib/store";
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  const store = getStore();
  const demoAccounts = store.users.map(({ password: _, ...u }) => u);
  return NextResponse.json({
    user,
    demoAccounts,
    storageMode: getStorageMode(),
  });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const user = authenticateUser(body);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid demo credentials. Check the email and password." },
        { status: 401 }
      );
    }
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE, user.id, {
      httpOnly: false,
      path: "/",
      maxAge: 60 * 60 * 24,
      sameSite: "lax",
    });
    return res;
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
