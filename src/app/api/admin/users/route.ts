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

  const { userId, subscription_plan } = await request.json();

  if (!userId || !subscription_plan || !isPlanName(subscription_plan)) {
    return NextResponse.json(
      {
        error: "Valid userId and subscription_plan (basic/pro/max) required",
      },
      { status: 400 },
    );
  }

  const serviceClient = await createServiceClient();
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
