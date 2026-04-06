import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import {
  buildTestUserEmail,
  buildTestUserName,
  E2E_TEST_USER_SHARED_PASSWORD,
  getNextTestUserIndex,
} from "@/lib/admin/test-users";

async function authorizeAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { user, errorResponse: null };
}

export async function GET() {
  const auth = await authorizeAdmin();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("users")
    .select("*")
    .eq("is_test_user", true)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    users: data ?? [],
    sharedPassword: E2E_TEST_USER_SHARED_PASSWORD,
  });
}

export async function POST() {
  const auth = await authorizeAdmin();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const serviceClient = await createServiceClient();
  const { data: existingUsers, error: listError } = await serviceClient
    .from("users")
    .select("email")
    .eq("is_test_user", true);

  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 500 });
  }

  const nextIndex = getNextTestUserIndex(existingUsers ?? []);
  const email = buildTestUserEmail(nextIndex);
  const fullName = buildTestUserName(nextIndex);
  const now = new Date().toISOString();

  const { data: authData, error: authError } =
    await serviceClient.auth.admin.createUser({
      email,
      password: E2E_TEST_USER_SHARED_PASSWORD,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        is_test_user: true,
      },
    });

  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 500 });
  }

  const createdAuthUser = authData.user;
  if (!createdAuthUser) {
    return NextResponse.json(
      { error: "Supabase did not return the created auth user" },
      { status: 500 },
    );
  }

  const { data: createdUser, error: insertError } = await serviceClient
    .from("users")
    .insert({
      id: createdAuthUser.id,
      email,
      full_name: fullName,
      onboarding_completed: false,
      subscription_plan: "max",
      subscription_status: "active",
      timezone: "UTC",
      is_admin: false,
      is_suspended: false,
      is_test_user: true,
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .single();

  if (insertError) {
    const { error: cleanupError } =
      await serviceClient.auth.admin.deleteUser(createdAuthUser.id);

    if (cleanupError) {
      console.error(
        "[admin/test-users POST] Failed to roll back auth user:",
        cleanupError.message,
      );
    }

    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({
    user: createdUser,
    credentials: {
      email,
      password: E2E_TEST_USER_SHARED_PASSWORD,
    },
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeAdmin();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { userId } = await request.json();
  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();
  const { data: targetUser, error: targetError } = await serviceClient
    .from("users")
    .select("id, email, is_test_user")
    .eq("id", userId)
    .single();

  if (targetError) {
    return NextResponse.json({ error: targetError.message }, { status: 500 });
  }

  if (!targetUser?.is_test_user) {
    return NextResponse.json(
      { error: "Only test users can be deleted from this endpoint" },
      { status: 400 },
    );
  }

  const { error: dbError } = await serviceClient
    .from("users")
    .delete()
    .eq("id", userId);

  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  const { error: authError } = await serviceClient.auth.admin.deleteUser(userId);
  if (authError) {
    console.error(
      "[admin/test-users DELETE] Auth deletion failed:",
      authError.message,
    );
    return NextResponse.json(
      {
        error: `User data deleted but auth removal failed: ${authError.message}`,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    userId,
    email: targetUser.email,
  });
}
