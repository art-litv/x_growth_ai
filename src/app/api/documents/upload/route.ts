import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkFeatureAllowed } from "@/lib/plans/limits";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_DOCS_PER_CATEGORY = 5;
const ALLOWED_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/html",
];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canUseBusinessDocs = await checkFeatureAllowed(
      supabase,
      user.id,
      "allowBusinessDocs",
    );

    if (!canUseBusinessDocs) {
      return NextResponse.json(
        {
          error:
            "Business Documents are not available on your current plan. Upgrade to Business to unlock this feature.",
        },
        { status: 403 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const categoryId = formData.get("categoryId") as string;

    if (!file || !categoryId) {
      return NextResponse.json(
        { error: "File and categoryId are required" },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File size exceeds 10MB limit" },
        { status: 400 }
      );
    }

    // Validate file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "File type not supported. Use PDF, TXT, MD, CSV, or HTML" },
        { status: 400 }
      );
    }

    // Check document count for category
    const { count } = await supabase
      .from("category_documents")
      .select("*", { count: "exact", head: true })
      .eq("category_id", categoryId);

    if (count && count >= MAX_DOCS_PER_CATEGORY) {
      return NextResponse.json(
        { error: `Maximum ${MAX_DOCS_PER_CATEGORY} documents per topic` },
        { status: 400 }
      );
    }

    // Generate unique storage path
    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `${user.id}/${categoryId}/${timestamp}_${safeName}`;

    // Upload to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from("topic-documents")
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Storage upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload file" },
        { status: 500 }
      );
    }

    // Save document metadata
    const { data: document, error: dbError } = await supabase
      .from("category_documents")
      .insert({
        category_id: categoryId,
        user_id: user.id,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        storage_path: storagePath,
      })
      .select()
      .single();

    if (dbError) {
      // Clean up uploaded file on DB error
      await supabase.storage.from("topic-documents").remove([storagePath]);
      console.error("Database error:", dbError);
      return NextResponse.json(
        { error: "Failed to save document" },
        { status: 500 }
      );
    }

    return NextResponse.json({ document });
  } catch (error) {
    console.error("Document upload error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
