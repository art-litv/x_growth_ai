import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { detectPlatform } from "@/lib/x-agent/platform-detect";

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export async function GET(request: Request) {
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

    const { data: sources, error } = await supabase
      .from("agent_data_sources")
      .select("*")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching sources:", error);
      return NextResponse.json(
        { error: "Failed to fetch sources" },
        { status: 500 },
      );
    }

    return NextResponse.json({ sources: sources || [] });
  } catch (error) {
    console.error("Data sources GET error:", error);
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

    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // File upload
      const formData = await request.formData();
      const file = formData.get("file") as File;
      const groupId = formData.get("groupId") as string;

      if (!file || !groupId) {
        return NextResponse.json(
          { error: "File and groupId are required" },
          { status: 400 },
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "File size exceeds 50MB limit" },
          { status: 400 },
        );
      }

      // Verify group belongs to user
      const { data: group } = await supabase
        .from("agent_data_groups")
        .select("id")
        .eq("id", groupId)
        .eq("user_id", user.id)
        .single();

      if (!group) {
        return NextResponse.json(
          { error: "Data group not found" },
          { status: 404 },
        );
      }

      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const storagePath = `${user.id}/${groupId}/${timestamp}_${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("agent-files")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("Storage upload error:", uploadError);
        return NextResponse.json(
          { error: "Failed to upload file" },
          { status: 500 },
        );
      }

      const { data: source, error: dbError } = await supabase
        .from("agent_data_sources")
        .insert({
          group_id: groupId,
          user_id: user.id,
          type: "file",
          name: file.name,
          storage_path: storagePath,
          file_type: file.type,
          file_size: file.size,
        })
        .select()
        .single();

      if (dbError) {
        await supabase.storage.from("agent-files").remove([storagePath]);
        console.error("Database error:", dbError);
        return NextResponse.json(
          { error: "Failed to save source" },
          { status: 500 },
        );
      }

      return NextResponse.json({ source });
    } else {
      // Link source
      const { groupId, url, name } = await request.json();

      if (!groupId || !url) {
        return NextResponse.json(
          { error: "groupId and url are required" },
          { status: 400 },
        );
      }

      // Verify group belongs to user
      const { data: group } = await supabase
        .from("agent_data_groups")
        .select("id")
        .eq("id", groupId)
        .eq("user_id", user.id)
        .single();

      if (!group) {
        return NextResponse.json(
          { error: "Data group not found" },
          { status: 404 },
        );
      }

      const platform = detectPlatform(url);

      const { data: source, error } = await supabase
        .from("agent_data_sources")
        .insert({
          group_id: groupId,
          user_id: user.id,
          type: "link",
          name: name || url,
          url,
          platform,
        })
        .select()
        .single();

      if (error) {
        console.error("Error creating link source:", error);
        return NextResponse.json(
          { error: "Failed to create link source" },
          { status: 500 },
        );
      }

      return NextResponse.json({ source });
    }
  } catch (error) {
    console.error("Data sources POST error:", error);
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
    const sourceId = searchParams.get("sourceId");

    if (!sourceId) {
      return NextResponse.json(
        { error: "sourceId is required" },
        { status: 400 },
      );
    }

    // Get source to check for file cleanup
    const { data: source } = await supabase
      .from("agent_data_sources")
      .select("storage_path, type")
      .eq("id", sourceId)
      .eq("user_id", user.id)
      .single();

    if (!source) {
      return NextResponse.json(
        { error: "Source not found" },
        { status: 404 },
      );
    }

    // Delete storage file if applicable
    if (source.type === "file" && source.storage_path) {
      await supabase.storage
        .from("agent-files")
        .remove([source.storage_path]);
    }

    const { error } = await supabase
      .from("agent_data_sources")
      .delete()
      .eq("id", sourceId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error deleting source:", error);
      return NextResponse.json(
        { error: "Failed to delete source" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Data sources DELETE error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
