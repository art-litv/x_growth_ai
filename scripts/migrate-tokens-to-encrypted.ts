#!/usr/bin/env node
/**
 * Migration script to encrypt existing Twitter tokens
 * Run once after deploying encryption code
 *
 * Usage: TOKEN_ENCRYPTION_KEY=xxx npx tsx scripts/migrate-tokens-to-encrypted.ts
 */

import { createClient } from "@supabase/supabase-js";
import { encryptNullable } from "../src/lib/crypto/tokens";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing required env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY",
  );
  process.exit(1);
}

async function migrateTokens() {
  const supabase = createClient(supabaseUrl!, serviceRoleKey!);

  console.log("Fetching users with unencrypted tokens...");

  const { data: users, error } = await supabase
    .from("users")
    .select("id, twitter_access_token, twitter_refresh_token")
    .not("twitter_access_token", "is", null);

  if (error) {
    console.error("Failed to fetch users:", error);
    process.exit(1);
  }

  if (!users || users.length === 0) {
    console.log("No users with tokens to migrate");
    return;
  }

  console.log(`Found ${users.length} users to migrate`);

  for (const user of users) {
    try {
      if (!user.twitter_access_token) continue;

      const updates: {
        twitter_access_token_encrypted: string;
        twitter_refresh_token_encrypted?: string | null;
      } = {
        twitter_access_token_encrypted: encryptNullable(
          user.twitter_access_token,
        )!,
      };

      if (user.twitter_refresh_token) {
        updates.twitter_refresh_token_encrypted = encryptNullable(
          user.twitter_refresh_token,
        );
      }

      const { error: updateError } = await supabase
        .from("users")
        .update(updates)
        .eq("id", user.id);

      if (updateError) {
        console.error(`Failed to migrate user ${user.id}:`, updateError);
      } else {
        console.log(`✓ Migrated user ${user.id}`);
      }
    } catch (e) {
      console.error(`Error migrating user ${user.id}:`, e);
    }
  }

  console.log("Migration complete!");
  console.log("\nNext steps:");
  console.log("1. Verify tokens work by testing autopost");
  console.log(
    "2. Optionally drop old columns: twitter_access_token, twitter_refresh_token",
  );
}

migrateTokens().catch(console.error);
