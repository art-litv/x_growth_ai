import { SupabaseClient } from "@supabase/supabase-js";
import type {
  TablesInsert,
  TablesUpdate,
  GeneratedPost,
} from "@/types/database";

type Client = SupabaseClient;

// Post Generations
export async function getPostGenerations(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("post_generations")
    .select(
      `
      *,
      category:categories (*)
    `,
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function getPostGeneration(
  supabase: Client,
  generationId: string,
) {
  const { data, error } = await supabase
    .from("post_generations")
    .select(
      `
      *,
      category:categories (*),
      generated_posts (*)
    `,
    )
    .eq("id", generationId)
    .single();

  if (error) throw error;
  return data;
}

export async function createPostGeneration(
  supabase: Client,
  data: Pick<
    TablesInsert<"post_generations">,
    "user_id" | "category_id" | "total_count"
  >,
) {
  const { data: generation, error } = await supabase
    .from("post_generations")
    .insert({
      ...data,
      status: "pending",
      generated_count: 0,
    })
    .select()
    .single();

  if (error) throw error;
  return generation;
}

export async function updatePostGeneration(
  supabase: Client,
  generationId: string,
  updates: Partial<
    Pick<TablesUpdate<"post_generations">, "status" | "generated_count">
  >,
) {
  const { data, error } = await supabase
    .from("post_generations")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", generationId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Generated Posts
export async function getGeneratedPosts(
  supabase: Client,
  generationId: string,
) {
  const { data, error } = await supabase
    .from("generated_posts")
    .select("*")
    .eq("generation_id", generationId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data as GeneratedPost[];
}

export async function getGeneratedPost(supabase: Client, postId: string) {
  const { data, error } = await supabase
    .from("generated_posts")
    .select("*")
    .eq("id", postId)
    .single();

  if (error) throw error;
  return data;
}

export async function createGeneratedPost(
  supabase: Client,
  data: Partial<
    Pick<
      TablesInsert<"generated_posts">,
      | "generation_id"
      | "user_id"
      | "title"
      | "content"
      | "tags"
      | "image_url"
      | "category_id"
      | "scheduled_date"
      | "from_agent"
    >
  > & { user_id: string; content: string },
) {
  const { data: post, error } = await supabase
    .from("generated_posts")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return post;
}

export async function updateGeneratedPost(
  supabase: Client,
  postId: string,
  updates: Partial<
    Pick<
      TablesUpdate<"generated_posts">,
      | "title"
      | "content"
      | "tags"
      | "status"
      | "published_at"
      | "twitter_post_id"
    >
  >,
) {
  const { data, error } = await supabase
    .from("generated_posts")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", postId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteGeneratedPost(supabase: Client, postId: string) {
  const { error } = await supabase
    .from("generated_posts")
    .delete()
    .eq("id", postId);

  if (error) throw error;
}

export async function deletePostGeneration(
  supabase: Client,
  generationId: string,
  userId: string,
) {
  // Delete associated posts first
  const { error: postsError } = await supabase
    .from("generated_posts")
    .delete()
    .eq("generation_id", generationId)
    .eq("user_id", userId);

  if (postsError) throw postsError;

  // Delete the generation
  const { error, count } = await supabase
    .from("post_generations")
    .delete()
    .eq("id", generationId)
    .eq("user_id", userId);

  if (error) throw error;
  return count;
}
