import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { isPlanName } from "@/lib/plans/limits";

export async function GET() {
  const supabase = await createClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Check if user is admin
  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch all users using service role to bypass RLS
  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("users")
    .select("*")
    .eq("is_test_user", false)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ users: data });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const {
    userId,
    subscription_plan,
    plan_limits_override,
    reset_onboarding,
    is_suspended,
  } = body;

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();

  // Toggle suspension if requested
  if (is_suspended !== undefined) {
    const { error } = await serviceClient
      .from("users")
      .update({ is_suspended })
      .eq("id", userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId, is_suspended });
  }

  // Reset onboarding if requested
  if (reset_onboarding) {
    const { error } = await serviceClient
      .from("users")
      .update({ onboarding_completed: false })
      .eq("id", userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId, reset_onboarding: true });
  }

  // Update plan_limits_override if provided
  if (plan_limits_override !== undefined) {
    const { error } = await serviceClient
      .from("users")
      .update({
        plan_limits_override:
          plan_limits_override && Object.keys(plan_limits_override).length > 0
            ? plan_limits_override
            : null,
      })
      .eq("id", userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId, plan_limits_override });
  }

  // Update subscription_plan
  if (!subscription_plan || !isPlanName(subscription_plan)) {
    return NextResponse.json(
      {
        error: "Valid subscription_plan (basic/test/pro/max) required",
      },
      { status: 400 },
    );
  }

  const { error } = await serviceClient
    .from("users")
    .update({ subscription_plan })
    .eq("id", userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, userId, subscription_plan });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId } = await request.json();

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  // Prevent self-deletion
  if (userId === user.id) {
    return NextResponse.json(
      { error: "Cannot delete your own account" },
      { status: 400 },
    );
  }

  const serviceClient = await createServiceClient();

  // Delete user row from public.users table
  const { error: dbError } = await serviceClient
    .from("users")
    .delete()
    .eq("id", userId);

  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  // Delete auth user via admin API
  const { error: authError } =
    await serviceClient.auth.admin.deleteUser(userId);

  if (authError) {
    console.error("[admin/users DELETE] Auth deletion failed:", authError.message);
    return NextResponse.json(
      { error: `User data deleted but auth removal failed: ${authError.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true, userId });
}
