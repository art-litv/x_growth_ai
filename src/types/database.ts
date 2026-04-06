/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: Record<
      string,
      {
        Row: any;
        Insert: any;
        Update: any;
        Relationships: any[];
      }
    >;
    Views: Record<string, never>;
    Functions: Record<string, unknown>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

// Helper types - use any to allow flexible usage
export type Tables<T extends string> = any;
export type TablesInsert<T extends string> = any;
export type TablesUpdate<T extends string> = any;

export type GeneratedPost = {
  id: string;
  user_id: string;
  generation_id: string | null;
  title: string | null;
  content: string;
  tags: string[] | null;
  status: string;
  content_regeneration_count: number | null;
  ai_image_generation_count: number | null;
  ai_edit_count: number | null;
  published_at: string | null;
  twitter_post_id: string | null;
  created_at: string | null;
};
