import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const postId = formData.get("postId") as string;

    if (!file) {
      return NextResponse.json(
        { error: "File is required" },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File size exceeds 5MB limit" },
        { status: 400 },
      );
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, GIF, and WebP images are supported" },
        { status: 400 },
      );
    }

    const timestamp = Date.now();
    const ext = file.name.split(".").pop() || "png";
    const storagePath = `${user.id}/${postId || "temp"}/${timestamp}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("post-images")
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("[upload-image] Storage error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload image" },
        { status: 500 },
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("post-images").getPublicUrl(storagePath);

    // Update the post's image_url and image_source if postId provided
    if (postId) {
      const { error: dbError } = await supabase
        .from("generated_posts")
        .update({
          image_url: publicUrl,
          image_source: "user",
          updated_at: new Date().toISOString(),
        })
        .eq("id", postId)
        .eq("user_id", user.id);

      if (dbError) {
        console.error("[upload-image] DB error:", dbError);
      }
    }

    return NextResponse.json({ imageUrl: publicUrl });
  } catch (error) {
    console.error("[upload-image] Error:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 },
    );
  }
}
