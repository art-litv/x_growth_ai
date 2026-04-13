import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  ADMIN_IMPERSONATION_META_COOKIE,
  ADMIN_IMPERSONATION_RESTORE_COOKIE,
  clearAdminImpersonationCookieOptions,
  decodeAdminImpersonationCookie,
  type AdminImpersonationRestorePayload,
} from "@/lib/admin/impersonation";

export async function POST() {
  const cookieStore = await cookies();
  const restorePayload =
    decodeAdminImpersonationCookie<AdminImpersonationRestorePayload>(
      cookieStore.get(ADMIN_IMPERSONATION_RESTORE_COOKIE)?.value,
    );

  if (!restorePayload?.refreshToken || !restorePayload.adminUserId) {
    return NextResponse.json(
      { error: "No admin impersonation session found" },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: restoredSession, error: restoreError } =
    await supabase.auth.refreshSession({
      refresh_token: restorePayload.refreshToken,
    });

  if (restoreError || !restoredSession.user) {
    const errorResponse = NextResponse.json(
      { error: restoreError?.message || "Failed to restore admin session" },
      { status: 401 },
    );
    errorResponse.cookies.set(
      ADMIN_IMPERSONATION_RESTORE_COOKIE,
      "",
      clearAdminImpersonationCookieOptions({ httpOnly: true }),
    );
    errorResponse.cookies.set(
      ADMIN_IMPERSONATION_META_COOKIE,
      "",
      clearAdminImpersonationCookieOptions({ httpOnly: false }),
    );
    return errorResponse;
  }

  if (restoredSession.user.id !== restorePayload.adminUserId) {
    return NextResponse.json(
      { error: "Restored session does not match the original admin account" },
      { status: 403 },
    );
  }

  const { data: restoredUserData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", restoredSession.user.id)
    .single();

  if (!restoredUserData?.is_admin) {
    return NextResponse.json(
      { error: "Restored session is not an admin account" },
      { status: 403 },
    );
  }

  const response = NextResponse.json({ next: "/admin/users" });
  response.cookies.set(
    ADMIN_IMPERSONATION_RESTORE_COOKIE,
    "",
    clearAdminImpersonationCookieOptions({ httpOnly: true }),
  );
  response.cookies.set(
    ADMIN_IMPERSONATION_META_COOKIE,
    "",
    clearAdminImpersonationCookieOptions({ httpOnly: false }),
  );

  return response;
}
