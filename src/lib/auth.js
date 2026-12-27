import { cookies } from "next/headers";
import { getUserById } from "./store.js";

export const SESSION_COOKIE = "rxguard_user_id";

export async function getSessionUser() {
  try {
    const cookieStore = await cookies();
    const userId = cookieStore.get(SESSION_COOKIE)?.value;
    if (!userId) return null;
    return getUserById(userId);
  } catch {
    return null;
  }
}

export function roleDefaultPath(role) {
  switch (String(role || "").toUpperCase()) {
    case "DOCTOR":
      return "/doctor";
    case "PATIENT":
      return "/patient";
    case "PHARMACY":
      return "/pharmacy";
    case "ADMIN":
      return "/admin/rules";
    default:
      return "/doctor";
  }
}
