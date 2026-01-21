import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

// Default community IDs to seed
const DEFAULT_COMMUNITY_IDS = [
  "1453877367030484992", // Design
  "1699807431709041070", // Software Engineering
  "1470913825125937164", // Art
  "1669501013441806336", // Memes
  "1506785088536780808", // Baseball
  "1471476634461089793", // Animals
  "1601841656147345410", // AI
  "1589365710655979520", // Comics
  "1506800881525829633", // Finance
  "1471580197908586507", // Startup
  "1455305732912418820", // Gaming (Xbox)
  "1508884825905770496", // iOS Development
  "1546040107538546690", // Soccer
  "1539049437791666176", // Cats
  "1473400180514906114", // Science
  "1497121287910662144", // Gaming
  "1472105760389668865", // Technology
  "1488952693443997701", // Web Development
  "1579498693752938496", // Frontend Dev
  "1498424846052638726", // Open Source
  "1509381007950204928", // AI (ML)
  "1762494276565426592", // AI News
  "1471182551540715528", // Android
  "1728595151461961832", // Tech (Other)
  "1501121122468835331", // Marketing
  "1499441613193547782", // Politics
  "1638354269777666049", // Gym
  "1509656798256631809", // Health
  "1470837803642605572", // Diet
  "1532313139810906114", // Learn to Code
];

interface CommunityInfo {
  id: string;
  name: string;
  description: string;
  member_count: number;
  banner_url: string;
  created_at: string;
}

async function fetchCommunityById(
  communityId: string,
  apiKey: string,
): Promise<CommunityInfo | null> {
  try {
    const url = new URL(`${TWITTER_API_BASE}/twitter/community/info`);
    url.searchParams.set("communityId", communityId);

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      console.error(
        `Failed to fetch community ${communityId}: ${response.status}`,
      );
      return null;
    }

    const data = await response.json();

    if (data.community_info) {
      const c = data.community_info;
      return {
        id: c.rest_id || c.id || communityId,
        name: c.name || "",
        description: c.description || "",
        member_count: c.member_count || 0,
        banner_url:
          c.default_banner_media?.media_info?.original_img_url ||
          c.custom_banner_media?.media_info?.original_img_url ||
          "",
        created_at: c.created_at || new Date().toISOString(),
      };
    }

    return null;
  } catch (error) {
    console.error(`Error fetching community ${communityId}:`, error);
    return null;
  }
}

export async function POST() {
  try {
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "TWITTER_API_KEY not configured" },
        { status: 500 },
      );
    }

    const supabase = await createClient();

    const results: { id: string; name: string; status: string }[] = [];

    for (const communityId of DEFAULT_COMMUNITY_IDS) {
      // Check if already exists
      const { data: existing } = await supabase
        .from("twitter_communities")
        .select("id")
        .eq("twitter_community_id", communityId)
        .single();

      if (existing) {
        // Fetch and update with latest data
        const communityData = await fetchCommunityById(communityId, apiKey);
        if (communityData) {
          await supabase
            .from("twitter_communities")
            .update({
              name: communityData.name,
              description: communityData.description,
              member_count: communityData.member_count,
              banner_url: communityData.banner_url,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);

          results.push({
            id: communityId,
            name: communityData.name,
            status: "updated",
          });
        } else {
          results.push({ id: communityId, name: "", status: "fetch_failed" });
        }
      } else {
        // Fetch and insert new
        const communityData = await fetchCommunityById(communityId, apiKey);
        if (communityData) {
          await supabase.from("twitter_communities").insert({
            twitter_community_id: communityId,
            name: communityData.name,
            description: communityData.description,
            member_count: communityData.member_count,
            banner_url: communityData.banner_url,
          });

          results.push({
            id: communityId,
            name: communityData.name,
            status: "inserted",
          });
        } else {
          results.push({ id: communityId, name: "", status: "fetch_failed" });
        }
      }

      // Small delay to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    return NextResponse.json({
      message: "Seed completed",
      results,
      total: results.length,
      successful: results.filter((r) => r.status !== "fetch_failed").length,
    });
  } catch (error) {
    console.error("Seed error:", error);
    return NextResponse.json(
      { error: "Failed to seed communities" },
      { status: 500 },
    );
  }
}
