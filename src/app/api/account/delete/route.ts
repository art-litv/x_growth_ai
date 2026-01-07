import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { confirmUsername } = await request.json();

    // Verify username matches
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_username")
      .eq("id", user.id)
      .single();

    if (
      !userData?.twitter_username ||
      userData.twitter_username !== confirmUsername
    ) {
      return NextResponse.json(
        { error: "Username does not match" },
        { status: 400 }
      );
    }

    // Use admin client to delete user data and auth account
    const adminSupabase = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Delete user's data (cascading deletes should handle related tables)
    await adminSupabase.from("user_activities").delete().eq("user_id", user.id);
    await adminSupabase.from("post_queue").delete().eq("user_id", user.id);
    await adminSupabase.from("generated_posts").delete().eq("user_id", user.id);
    await adminSupabase.from("user_settings").delete().eq("user_id", user.id);

    // Delete categories (this will cascade to category_keywords and category_followers)
    await adminSupabase.from("categories").delete().eq("user_id", user.id);

    // Delete user record
    await adminSupabase.from("users").delete().eq("id", user.id);

    // Delete auth user
    const { error: authError } = await adminSupabase.auth.admin.deleteUser(
      user.id
    );

    if (authError) {
      console.error("Error deleting auth user:", authError);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete account:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
