import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import {
  getPostGeneration,
  getGeneratedPosts,
} from "@/lib/supabase/queries/posts";
import { GeneratedPostsList } from "@/components/content/generated-posts-list";

interface PageProps {
  params: Promise<{ generationId: string }>;
}

export default async function GenerationDetailPage({ params }: PageProps) {
  const { generationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const generation = await getPostGeneration(supabase, generationId).catch(
    () => null
  );

  if (!generation || generation.user_id !== user.id) {
    notFound();
  }

  const posts = await getGeneratedPosts(supabase, generationId);

  return <GeneratedPostsList generation={generation} initialPosts={posts} />;
}
