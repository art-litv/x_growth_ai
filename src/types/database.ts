export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      twitter_communities: {
        Row: {
          id: string;
          twitter_community_id: string;
          name: string;
          description: string | null;
          member_count: number | null;
          banner_url: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          twitter_community_id: string;
          name: string;
          description?: string | null;
          member_count?: number | null;
          banner_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          twitter_community_id?: string;
          name?: string;
          description?: string | null;
          member_count?: number | null;
          banner_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      user_recommended_authors_cache: {
        Row: {
          id: string;
          user_id: string;
          authors: Json;
          communities_hash: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          authors: Json;
          communities_hash: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          authors?: Json;
          communities_hash?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      community_keywords: {
        Row: {
          id: string;
          community_id: string;
          keyword: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          community_id: string;
          keyword: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          community_id?: string;
          keyword?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      user_communities: {
        Row: {
          id: string;
          user_id: string;
          community_id: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          community_id: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          community_id?: string;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "user_communities_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_communities_community_id_fkey";
            columns: ["community_id"];
            isOneToOne: false;
            referencedRelation: "twitter_communities";
            referencedColumns: ["id"];
          },
        ];
      };
      recommended_authors: {
        Row: {
          id: string;
          twitter_user_id: string;
          username: string;
          name: string;
          avatar_url: string | null;
          description: string | null;
          followers_count: number;
          profile_url: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          twitter_user_id: string;
          username: string;
          name: string;
          avatar_url?: string | null;
          description?: string | null;
          followers_count?: number;
          profile_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          twitter_user_id?: string;
          username?: string;
          name?: string;
          avatar_url?: string | null;
          description?: string | null;
          followers_count?: number;
          profile_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      recommended_author_communities: {
        Row: {
          id: string;
          author_id: string;
          community_id: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          author_id: string;
          community_id: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          author_id?: string;
          community_id?: string;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "recommended_author_communities_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "recommended_authors";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recommended_author_communities_community_id_fkey";
            columns: ["community_id"];
            isOneToOne: false;
            referencedRelation: "twitter_communities";
            referencedColumns: ["id"];
          },
        ];
      };
      user_content_authors: {
        Row: {
          id: string;
          user_id: string;
          twitter_user_id: string;
          username: string;
          name: string;
          avatar_url: string | null;
          description: string | null;
          followers_count: number;
          profile_url: string | null;
          source: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          twitter_user_id: string;
          username: string;
          name: string;
          avatar_url?: string | null;
          description?: string | null;
          followers_count?: number;
          profile_url?: string | null;
          source?: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          twitter_user_id?: string;
          username?: string;
          name?: string;
          avatar_url?: string | null;
          description?: string | null;
          followers_count?: number;
          profile_url?: string | null;
          source?: string;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "user_content_authors_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          color: string | null;
          created_at: string | null;
          default_tone_of_voice: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string | null;
          default_tone_of_voice?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          color?: string | null;
          created_at?: string | null;
          default_tone_of_voice?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      category_followers: {
        Row: {
          category_id: string;
          created_at: string | null;
          id: string;
          twitter_avatar_url: string | null;
          twitter_display_name: string | null;
          twitter_user_id: string;
          twitter_username: string;
        };
        Insert: {
          category_id: string;
          created_at?: string | null;
          id?: string;
          twitter_avatar_url?: string | null;
          twitter_display_name?: string | null;
          twitter_user_id: string;
          twitter_username: string;
        };
        Update: {
          category_id?: string;
          created_at?: string | null;
          id?: string;
          twitter_avatar_url?: string | null;
          twitter_display_name?: string | null;
          twitter_user_id?: string;
          twitter_username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "category_followers_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      category_keywords: {
        Row: {
          category_id: string;
          created_at: string | null;
          id: string;
          keyword_id: string;
        };
        Insert: {
          category_id: string;
          created_at?: string | null;
          id?: string;
          keyword_id: string;
        };
        Update: {
          category_id?: string;
          created_at?: string | null;
          id?: string;
          keyword_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "category_keywords_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "category_keywords_keyword_id_fkey";
            columns: ["keyword_id"];
            isOneToOne: false;
            referencedRelation: "keywords";
            referencedColumns: ["id"];
          },
        ];
      };
      generated_posts: {
        Row: {
          content: string;
          created_at: string | null;
          generation_id: string | null;
          id: string;
          image_url: string | null;
          published_at: string | null;
          status: string;
          tags: string[] | null;
          title: string;
          twitter_post_id: string | null;
          updated_at: string | null;
          user_id: string;
          scheduled_date: string | null;
          category_id: string | null;
          schedule_run_id: string | null;
          likes_count: number | null;
          views_count: number | null;
          replies_count: number | null;
          last_metrics_fetch: string | null;
        };
        Insert: {
          content: string;
          created_at?: string | null;
          generation_id?: string | null;
          id?: string;
          image_url?: string | null;
          published_at?: string | null;
          status?: string;
          tags?: string[] | null;
          title: string;
          twitter_post_id?: string | null;
          updated_at?: string | null;
          user_id: string;
          scheduled_date?: string | null;
          category_id?: string | null;
          schedule_run_id?: string | null;
          likes_count?: number | null;
          views_count?: number | null;
          replies_count?: number | null;
          last_metrics_fetch?: string | null;
        };
        Update: {
          content?: string;
          created_at?: string | null;
          generation_id?: string | null;
          id?: string;
          image_url?: string | null;
          published_at?: string | null;
          status?: string;
          tags?: string[] | null;
          title?: string;
          twitter_post_id?: string | null;
          updated_at?: string | null;
          user_id?: string;
          scheduled_date?: string | null;
          category_id?: string | null;
          schedule_run_id?: string | null;
          likes_count?: number | null;
          views_count?: number | null;
          replies_count?: number | null;
          last_metrics_fetch?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "generated_posts_generation_id_fkey";
            columns: ["generation_id"];
            isOneToOne: false;
            referencedRelation: "post_generations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "generated_posts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "generated_posts_schedule_run_id_fkey";
            columns: ["schedule_run_id"];
            isOneToOne: false;
            referencedRelation: "schedule_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      post_replies: {
        Row: {
          id: string;
          post_id: string;
          user_id: string;
          twitter_reply_id: string;
          twitter_author_id: string;
          twitter_author_username: string;
          twitter_author_display_name: string | null;
          twitter_author_avatar_url: string | null;
          reply_content: string;
          reply_created_at: string | null;
          is_answered: boolean;
          is_liked: boolean;
          notification_sent: boolean;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          post_id: string;
          user_id: string;
          twitter_reply_id: string;
          twitter_author_id: string;
          twitter_author_username: string;
          twitter_author_display_name?: string | null;
          twitter_author_avatar_url?: string | null;
          reply_content: string;
          reply_created_at?: string | null;
          is_answered?: boolean;
          is_liked?: boolean;
          notification_sent?: boolean;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          post_id?: string;
          user_id?: string;
          twitter_reply_id?: string;
          twitter_author_id?: string;
          twitter_author_username?: string;
          twitter_author_display_name?: string | null;
          twitter_author_avatar_url?: string | null;
          reply_content?: string;
          reply_created_at?: string | null;
          is_answered?: boolean;
          is_liked?: boolean;
          notification_sent?: boolean;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "post_replies_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "generated_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_replies_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      schedule_runs: {
        Row: {
          id: string;
          user_id: string;
          created_at: string | null;
          total_posts: number;
          date_range_start: string | null;
          date_range_end: string | null;
          categories: string[] | null;
          start_time: string | null;
          time_gap: number | null;
          posts_per_day: number | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          created_at?: string | null;
          total_posts?: number;
          date_range_start?: string | null;
          date_range_end?: string | null;
          categories?: string[] | null;
          start_time?: string | null;
          time_gap?: number | null;
          posts_per_day?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          created_at?: string | null;
          total_posts?: number;
          date_range_start?: string | null;
          date_range_end?: string | null;
          categories?: string[] | null;
          start_time?: string | null;
          time_gap?: number | null;
          posts_per_day?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "schedule_runs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      keywords: {
        Row: {
          created_at: string | null;
          id: string;
          keyword: string;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          keyword: string;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          keyword?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "keywords_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      post_generations: {
        Row: {
          category_id: string;
          created_at: string | null;
          generated_count: number;
          id: string;
          status: string;
          total_count: number;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          category_id: string;
          created_at?: string | null;
          generated_count?: number;
          id?: string;
          status?: string;
          total_count?: number;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          category_id?: string;
          created_at?: string | null;
          generated_count?: number;
          id?: string;
          status?: string;
          total_count?: number;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_generations_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_generations_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      post_queue: {
        Row: {
          created_at: string | null;
          email_sent: boolean | null;
          expires_at: string;
          fetched_at: string | null;
          id: string;
          post_content: string;
          twitter_created_at: string | null;
          post_media_urls: string[] | null;
          reply_suggestions: string[] | null;
          source_keyword: string | null;
          source_type: string;
          status: string;
          twitter_author_avatar_url: string | null;
          twitter_author_display_name: string | null;
          twitter_author_follower_count: number | null;
          twitter_author_id: string;
          twitter_author_username: string;
          twitter_post_id: string;
          user_id: string;
          view_count: number | null;
        };
        Insert: {
          created_at?: string | null;
          email_sent?: boolean | null;
          expires_at: string;
          fetched_at?: string | null;
          id?: string;
          post_content: string;
          twitter_created_at?: string | null;
          post_media_urls?: string[] | null;
          reply_suggestions?: string[] | null;
          source_keyword?: string | null;
          source_type: string;
          status?: string;
          twitter_author_avatar_url?: string | null;
          twitter_author_display_name?: string | null;
          twitter_author_follower_count?: number | null;
          twitter_author_id: string;
          twitter_author_username: string;
          twitter_post_id: string;
          user_id: string;
          view_count?: number | null;
        };
        Update: {
          created_at?: string | null;
          email_sent?: boolean | null;
          expires_at?: string;
          fetched_at?: string | null;
          id?: string;
          post_content?: string;
          twitter_created_at?: string | null;
          post_media_urls?: string[] | null;
          reply_suggestions?: string[] | null;
          source_keyword?: string | null;
          source_type?: string;
          status?: string;
          twitter_author_avatar_url?: string | null;
          twitter_author_display_name?: string | null;
          twitter_author_follower_count?: number | null;
          twitter_author_id?: string;
          twitter_author_username?: string;
          twitter_post_id?: string;
          user_id?: string;
          view_count?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "post_queue_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      seen_posts: {
        Row: {
          id: string;
          seen_at: string | null;
          twitter_post_id: string;
          user_id: string;
        };
        Insert: {
          id?: string;
          seen_at?: string | null;
          twitter_post_id: string;
          user_id: string;
        };
        Update: {
          id?: string;
          seen_at?: string | null;
          twitter_post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seen_posts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      streaks: {
        Row: {
          created_at: string | null;
          current_streak: number | null;
          id: string;
          last_completed_date: string | null;
          longest_streak: number | null;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          current_streak?: number | null;
          id?: string;
          last_completed_date?: string | null;
          longest_streak?: number | null;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          current_streak?: number | null;
          id?: string;
          last_completed_date?: string | null;
          longest_streak?: number | null;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "streaks_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      user_activities: {
        Row: {
          activity_date: string;
          activity_type: string;
          created_at: string | null;
          id: string;
          reference_id: string | null;
          tags: string[] | null;
          user_id: string;
        };
        Insert: {
          activity_date?: string;
          activity_type: string;
          created_at?: string | null;
          id?: string;
          reference_id?: string | null;
          tags?: string[] | null;
          user_id: string;
        };
        Update: {
          activity_date?: string;
          activity_type?: string;
          created_at?: string | null;
          id?: string;
          reference_id?: string | null;
          tags?: string[] | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_activities_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      user_settings: {
        Row: {
          created_at: string | null;
          daily_comments_goal: number | null;
          daily_likes_goal: number | null;
          daily_posts_goal: number | null;
          default_tone_of_voice: string | null;
          id: string;
          post_prompt: string | null;
          reply_prompt: string | null;
          reply_suggestions_count: number | null;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          daily_comments_goal?: number | null;
          daily_likes_goal?: number | null;
          daily_posts_goal?: number | null;
          default_tone_of_voice?: string | null;
          id?: string;
          post_prompt?: string | null;
          reply_prompt?: string | null;
          reply_suggestions_count?: number | null;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          daily_comments_goal?: number | null;
          daily_likes_goal?: number | null;
          daily_posts_goal?: number | null;
          default_tone_of_voice?: string | null;
          id?: string;
          post_prompt?: string | null;
          reply_prompt?: string | null;
          reply_suggestions_count?: number | null;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          avatar_url: string | null;
          created_at: string | null;
          email: string;
          full_name: string | null;
          id: string;
          is_blue_verified: boolean | null;
          onboarding_completed: boolean | null;
          timezone: string | null;
          active_hours_start: number | null;
          active_hours_end: number | null;
          scheduling_start_time: string | null;
          scheduling_time_gap: number | null;
          calendar_view_mode: string | null;
          twitter_api_key: string | null;
          twitter_email: string | null;
          twitter_login_cookies: string | null;
          twitter_password: string | null;
          twitter_proxy: string | null;
          twitter_totp_secret: string | null;
          twitter_username: string | null;
          twitter_id: string | null;
          twitter_name: string | null;
          twitter_description: string | null;
          twitter_avatar: string | null;
          suggested_keywords: string[] | null;
          twitter_access_token: string | null;
          twitter_refresh_token: string | null;
          twitter_oauth_state: string | null;
          twitter_oauth_verifier: string | null;
          twitter_character_limit: number | null;
          updated_at: string | null;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string | null;
          email: string;
          full_name?: string | null;
          id: string;
          is_blue_verified?: boolean | null;
          onboarding_completed?: boolean | null;
          timezone?: string | null;
          active_hours_start?: number | null;
          active_hours_end?: number | null;
          scheduling_start_time?: string | null;
          scheduling_time_gap?: number | null;
          calendar_view_mode?: string | null;
          twitter_api_key?: string | null;
          twitter_email?: string | null;
          twitter_login_cookies?: string | null;
          twitter_password?: string | null;
          twitter_proxy?: string | null;
          twitter_totp_secret?: string | null;
          twitter_username?: string | null;
          twitter_id?: string | null;
          twitter_name?: string | null;
          twitter_description?: string | null;
          twitter_avatar?: string | null;
          suggested_keywords?: string[] | null;
          twitter_access_token?: string | null;
          twitter_refresh_token?: string | null;
          twitter_oauth_state?: string | null;
          twitter_oauth_verifier?: string | null;
          twitter_character_limit?: number | null;
          updated_at?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string | null;
          email?: string;
          full_name?: string | null;
          id?: string;
          is_blue_verified?: boolean | null;
          onboarding_completed?: boolean | null;
          timezone?: string | null;
          active_hours_start?: number | null;
          active_hours_end?: number | null;
          scheduling_start_time?: string | null;
          scheduling_time_gap?: number | null;
          calendar_view_mode?: string | null;
          twitter_api_key?: string | null;
          twitter_email?: string | null;
          twitter_login_cookies?: string | null;
          twitter_password?: string | null;
          twitter_proxy?: string | null;
          twitter_totp_secret?: string | null;
          twitter_username?: string | null;
          twitter_id?: string | null;
          twitter_name?: string | null;
          twitter_description?: string | null;
          twitter_avatar?: string | null;
          suggested_keywords?: string[] | null;
          twitter_access_token?: string | null;
          twitter_refresh_token?: string | null;
          twitter_oauth_state?: string | null;
          twitter_oauth_verifier?: string | null;
          twitter_character_limit?: number | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      content_source_priorities: {
        Row: {
          id: string;
          user_id: string;
          source_type: "communities" | "authors" | "topics" | "keywords";
          priority: number;
          is_enabled: boolean;
          selected_topic_ids: string[] | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          source_type: "communities" | "authors" | "topics" | "keywords";
          priority?: number;
          is_enabled?: boolean;
          selected_topic_ids?: string[] | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          source_type?: "communities" | "authors" | "topics" | "keywords";
          priority?: number;
          is_enabled?: boolean;
          selected_topic_ids?: string[] | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "content_source_priorities_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      check_and_update_streak: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Tables<
  PublicTableNameOrOptions extends
    | keyof (Database["public"]["Tables"] & Database["public"]["Views"])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
        Database[PublicTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
      Database[PublicTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (Database["public"]["Tables"] &
        Database["public"]["Views"])
    ? (Database["public"]["Tables"] &
        Database["public"]["Views"])[PublicTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof Database["public"]["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof Database["public"]["Tables"]
    ? Database["public"]["Tables"][PublicTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof Database["public"]["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof Database["public"]["Tables"]
    ? Database["public"]["Tables"][PublicTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export interface GeneratedPost {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: string;
  image_url?: string | null;
}
