import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: groups, error } = await supabase
      .from("agent_data_groups")
      .select("*, agent_data_sources(id)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching data groups:", error);
      return NextResponse.json(
        { error: "Failed to fetch data groups" },
        { status: 500 },
      );
    }

    const groupsWithCount = (groups || []).map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      created_at: g.created_at,
      updated_at: g.updated_at,
      source_count: g.agent_data_sources?.length || 0,
    }));

    return NextResponse.json({ groups: groupsWithCount });
  } catch (error) {
    console.error("Data groups GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { name, description } = await request.json();

    if (!name?.trim()) {
      return NextResponse.json(
        { error: "Group name is required" },
        { status: 400 },
      );
    }

    const { data: group, error } = await supabase
      .from("agent_data_groups")
      .insert({
        user_id: user.id,
        name: name.trim(),
        description: description?.trim() || null,
      })
      .select()
      .single();

    if (error) {
      console.error("Error creating data group:", error);
      return NextResponse.json(
        { error: "Failed to create data group" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      group: { ...group, source_count: 0 },
    });
  } catch (error) {
    console.error("Data groups POST error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const groupId = searchParams.get("groupId");

    if (!groupId) {
      return NextResponse.json(
        { error: "groupId is required" },
        { status: 400 },
      );
    }

    // Get all file sources to clean up storage
    const { data: fileSources } = await supabase
      .from("agent_data_sources")
      .select("storage_path")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .eq("type", "file")
      .not("storage_path", "is", null);

    // Delete storage files
    if (fileSources && fileSources.length > 0) {
      const paths = fileSources
        .map((s) => s.storage_path)
        .filter(Boolean) as string[];
      if (paths.length > 0) {
        await supabase.storage.from("agent-files").remove(paths);
      }
    }

    // Delete the group (cascades to sources)
    const { error } = await supabase
      .from("agent_data_groups")
      .delete()
      .eq("id", groupId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error deleting data group:", error);
      return NextResponse.json(
        { error: "Failed to delete data group" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Data groups DELETE error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
