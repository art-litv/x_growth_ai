import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import {
  ADMIN_IMPERSONATION_META_COOKIE,
  ADMIN_IMPERSONATION_RESTORE_COOKIE,
  encodeAdminImpersonationCookie,
  getAdminImpersonationCookieOptions,
  type AdminImpersonationMeta,
  type AdminImpersonationRestorePayload,
} from "@/lib/admin/impersonation";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.refresh_token) {
    return NextResponse.json(
      { error: "Missing admin session" },
      { status: 400 },
    );
  }

  const { data: adminUserData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!adminUserData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId } = (await request.json()) as { userId?: string };

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  if (userId === user.id) {
    return NextResponse.json(
      { error: "Cannot impersonate your own account" },
      { status: 400 },
    );
  }

  const serviceClient = await createServiceClient();
  const { data: targetUser, error: targetUserError } = await serviceClient
    .from("users")
    .select("id, email, full_name")
    .eq("id", userId)
    .single<{
      id: string;
      email: string | null;
      full_name: string | null;
    }>();

  if (targetUserError || !targetUser) {
    return NextResponse.json(
      { error: "Target user not found" },
      { status: 404 },
    );
  }

  if (!targetUser.email) {
    return NextResponse.json(
      { error: "Target user does not have a valid email" },
      { status: 400 },
    );
  }

  const origin = new URL(request.url).origin;
  const { data: linkData, error: linkError } =
    await serviceClient.auth.admin.generateLink({
      type: "magiclink",
      email: targetUser.email,
      options: {
        redirectTo: `${origin}/auth/callback?next=/`,
      },
    });

  if (linkError || !linkData?.properties?.action_link) {
    return NextResponse.json(
      { error: linkError?.message || "Failed to generate impersonation link" },
      { status: 500 },
    );
  }

  const restorePayload: AdminImpersonationRestorePayload = {
    refreshToken: session.refresh_token,
    adminUserId: user.id,
    adminEmail: user.email ?? null,
  };
  const metaPayload: AdminImpersonationMeta = {
    targetUserId: targetUser.id,
    targetLabel: targetUser.full_name?.trim() || targetUser.email,
    targetEmail: targetUser.email,
  };

  const response = NextResponse.json({
    url: linkData.properties.action_link,
  });

  response.cookies.set(
    ADMIN_IMPERSONATION_RESTORE_COOKIE,
    encodeAdminImpersonationCookie(restorePayload),
    getAdminImpersonationCookieOptions({ httpOnly: true }),
  );
  response.cookies.set(
    ADMIN_IMPERSONATION_META_COOKIE,
    encodeAdminImpersonationCookie(metaPayload),
    getAdminImpersonationCookieOptions({ httpOnly: false }),
  );

  return response;
}
