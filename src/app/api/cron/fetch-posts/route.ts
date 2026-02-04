import { NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { resend } from "@/lib/resend";
import { NewPostsAvailableEmail } from "@/lib/email/new-posts-available";
import { render } from "@react-email/components";
import LanguageDetect from "languagedetect";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

const langDetector = new LanguageDetect();
// Use full language names (not ISO2) to match DEFAULT_ALLOWED_LANGUAGES

// Default blacklist settings
const DEFAULT_ALLOWED_LANGUAGES = ["english"];
const DEFAULT_BAN_WORDS = [
  "hiring",
  "crypto",
  "job post",
  "giveaway",
  "airdrop",
  "web3",
];

const TWITTER_API_BASE = "https://api.twitterapi.io";

// Notification frequency intervals in hours
const FREQUENCY_INTERVALS: Record<string, number> = {
  default: 0, // Send immediately
  occasionally: 2,
  rare: 4,
  daily: 24,
  disabled: Infinity,
};

// Check if notification should be sent based on frequency settings
function shouldSendNotification(
  frequency: string | null,
  lastSentAt: string | null,
): boolean {
  const freq = frequency || "default";

  if (freq === "disabled") return false;
  if (freq === "default") return true;

  const intervalHours = FREQUENCY_INTERVALS[freq] || 0;
  if (intervalHours === 0) return true;

  if (!lastSentAt) return true;

  const lastSent = new Date(lastSentAt);
  const now = new Date();
  const hoursSinceLastSent =
    (now.getTime() - lastSent.getTime()) / (1000 * 60 * 60);

  return hoursSinceLastSent >= intervalHours;
}

// Cron job to fetch posts for all users with Twitter API keys
export async function GET() {
  const runId = await logCronJobStart("fetch-posts");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Clean up expired posts first
    await supabase
      .from("post_queue")
      .update({ status: "expired" } as { status: string })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString());

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      await logCronJobFailure(runId, "Twitter API key not configured");
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Get all users
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, twitter_username, timezone, active_hours_start, active_hours_end, notification_frequency, last_notification_sent_at, pending_notification_count, allowed_languages, ban_words",
      );

    if (usersError) throw usersError;

    let totalAdded = 0;
    let usersProcessed = 0;

    for (const user of users || []) {
      const timezone = user.timezone || "Europe/Kyiv";
      const activeStart = user.active_hours_start ?? 7;
      const activeEnd = user.active_hours_end ?? 23;

      const now = new Date();
      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: timezone }),
      );
      const currentHour = userTime.getHours();

      if (currentHour < activeStart || currentHour >= activeEnd) {
        console.log(
          `Skipping user ${user.id}: outside active hours (${activeStart}:00-${activeEnd}:00, current: ${currentHour}:00 in ${timezone})`,
        );
        continue;
      }

      try {
        const added = await fetchPostsForUser(supabase, user, apiKey);
        totalAdded += added;
        usersProcessed++;
      } catch (e) {
        console.error(`Failed to fetch posts for user ${user.id}:`, e);
      }
    }

    const result = {
      success: true,
      totalAdded,
      usersProcessed,
      totalUsers: users?.length || 0,
    };

    await logCronJobSuccess(runId, {
      usersProcessed,
      itemsAffected: totalAdded,
      totalUsers: result.totalUsers,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Cron job failed:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractMediaUrls(tweet: any): string[] | null {
  const mediaUrls: string[] = [];
  const mediaSources = [
    tweet.media,
    tweet.extendedEntities?.media,
    tweet.entities?.media,
    tweet.extended_entities?.media,
  ];

  for (const mediaArray of mediaSources) {
    if (Array.isArray(mediaArray)) {
      for (const m of mediaArray) {
        const url = m.media_url_https || m.media_url || m.url;
        if (url && !mediaUrls.includes(url)) {
          mediaUrls.push(url);
        }
      }
    }
  }

  return mediaUrls.length > 0 ? mediaUrls : null;
}

type ContentSourceType = "communities" | "authors" | "topics" | "keywords";

interface SourcePriority {
  source_type: ContentSourceType;
  priority: number;
  is_enabled: boolean;
  selected_topic_ids: string[] | null;
  selected_author_group_ids: string[] | null;
}

// Helper to detect language of text
function detectLanguage(text: string): string | null {
  try {
    const results = langDetector.detect(text, 1);
    if (results && results.length > 0) {
      // languagedetect returns language names in lowercase
      return results[0][0].toLowerCase();
    }
  } catch {
    // Ignore detection errors
  }
  return null;
}

// Helper to check if text contains any banned words
function containsBanWord(text: string, banWords: string[]): boolean {
  const lowerText = text.toLowerCase();
  return banWords.some((word) => lowerText.includes(word.toLowerCase()));
}

async function fetchPostsForUser(
  supabase: SupabaseClient,
  user: {
    id: string;
    email: string | null;
    twitter_username: string | null;
    notification_frequency: string | null;
    last_notification_sent_at: string | null;
    pending_notification_count: number | null;
    allowed_languages: string[] | null;
    ban_words: string[] | null;
  },
  apiKey: string,
) {
  // Get blacklist settings with defaults
  const allowedLanguages = user.allowed_languages || DEFAULT_ALLOWED_LANGUAGES;
  const banWords = user.ban_words || DEFAULT_BAN_WORDS;

  // Get user's content source priorities
  const { data: priorities } = await supabase
    .from("content_source_priorities")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_enabled", true)
    .order("priority", { ascending: true });

  // Only use explicitly enabled sources - no defaults
  const sourcePriorities: SourcePriority[] = (priorities ||
    []) as SourcePriority[];

  if (sourcePriorities.length === 0) {
    console.log(`No enabled content sources for user ${user.id} - skipping`);
    return 0;
  }

  // Get already seen post IDs to avoid duplicates (last 7 days)
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const { data: seenPosts } = await supabase
    .from("post_queue")
    .select("twitter_post_id")
    .eq("user_id", user.id)
    .gte("created_at", sevenDaysAgo.toISOString());

  const seenIds = new Set(seenPosts?.map((p) => p.twitter_post_id) || []);

  // Posts expire after 24 hours
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 1);

  const postsToAdd: Array<{
    user_id: string;
    twitter_post_id: string;
    twitter_author_id: string;
    twitter_author_username: string;
    twitter_author_display_name: string;
    twitter_author_avatar_url: string;
    twitter_author_follower_count?: number;
    post_content: string;
    post_media_urls: string[] | null;
    source_type: string;
    source_keyword: string;
    expires_at: string;
    fetched_at: string;
    twitter_created_at: string;
  }> = [];

  const now = new Date();
  const nowIso = now.toISOString();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  // Helper to find which keywords match the tweet content
  const findMatchingKeywords = (
    tweetText: string,
    searchKeywords: string[],
  ): string => {
    const lowerText = tweetText.toLowerCase();
    const matched = searchKeywords.filter((kw) =>
      lowerText.includes(kw.toLowerCase().replace("#", "")),
    );
    return matched.length > 0 ? matched.join(", ") : searchKeywords[0];
  };

  // Minimum follower count for community posts
  const MIN_FOLLOWERS_COMMUNITY = 1000;

  // Helper to process tweets and add to postsToAdd
  const processTweets = (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tweets: any[],
    sourceType: string,
    sourceKeyword: string,
    searchKeywords?: string[],
    skipTimeCheck = false,
    minFollowers = 0,
  ): number => {
    let addedCount = 0;
    for (const tweet of tweets) {
      const followerCount =
        tweet.author?.followers || tweet.user?.followers_count || 0;
      const tweetContent = tweet.text || tweet.full_text || "";
      const authorName =
        tweet.author?.userName || tweet.user?.screen_name || "unknown";

      // Log for high-follower tweets to debug why they're not added
      const shouldLog = minFollowers > 0 && followerCount >= minFollowers;

      if (seenIds.has(tweet.id)) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): already seen`,
          );
        continue;
      }

      const tweetDate = new Date(tweet.createdAt || tweet.created_at || 0);
      // Skip time check for authors/followers, apply to keyword/topic searches
      if (!skipTimeCheck && tweetDate < oneHourAgo) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): too old (${tweet.createdAt})`,
          );
        continue;
      }

      // Filter by minimum follower count if specified
      if (minFollowers > 0 && followerCount < minFollowers) continue;

      // Apply blacklist filtering: check for banned words
      if (containsBanWord(tweetContent, banWords)) {
        if (shouldLog)
          console.log(`    SKIP ${authorName} (${followerCount}): banned word`);
        continue;
      }

      // Apply blacklist filtering: check language
      const detectedLang = detectLanguage(tweetContent);
      if (detectedLang && !allowedLanguages.includes(detectedLang)) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): language ${detectedLang}`,
          );
        continue;
      }

      const matchedKeyword = searchKeywords
        ? findMatchingKeywords(tweetContent, searchKeywords)
        : sourceKeyword;

      seenIds.add(tweet.id);
      postsToAdd.push({
        user_id: user.id,
        twitter_post_id: tweet.id,
        twitter_author_id: tweet.author?.id || tweet.user?.id || tweet.id,
        twitter_author_username:
          tweet.author?.userName || tweet.user?.screen_name || sourceKeyword,
        twitter_author_display_name:
          tweet.author?.name || tweet.user?.name || sourceKeyword,
        twitter_author_avatar_url:
          tweet.author?.profilePicture || tweet.user?.profile_image_url || "",
        twitter_author_follower_count:
          tweet.author?.followers || tweet.user?.followers_count || 0,
        post_content: tweetContent,
        post_media_urls: extractMediaUrls(tweet),
        source_type: sourceType,
        source_keyword: matchedKeyword,
        expires_at: expiresAt.toISOString(),
        fetched_at: nowIso,
        twitter_created_at: tweetDate.toISOString(),
      });
      addedCount++;
    }
    return addedCount;
  };

  // Track API calls for logging
  let apiCallsUsed = 0;

  console.log(`\n========== FETCHING POSTS FOR USER ${user.id} ==========`);
  console.log(
    `Sources configured: ${sourcePriorities.map((s) => `${s.source_type}(priority:${s.priority})`).join(", ")}`,
  );

  // Fetch data needed for different source types
  const { data: userAuthorsRaw } = await supabase
    .from("user_content_authors")
    .select("twitter_user_id, username, group_id")
    .eq("user_id", user.id);

  const userAuthors = userAuthorsRaw as Array<{
    twitter_user_id: string;
    username: string;
    group_id: string | null;
  }> | null;

  const { data: globalKeywords } = await supabase
    .from("keywords")
    .select("keyword")
    .eq("user_id", user.id);

  const { data: userCommunities } = await supabase
    .from("user_communities")
    .select(
      "community_id, twitter_communities!inner(twitter_community_id, name)",
    )
    .eq("user_id", user.id);

  // Process sources in priority order, stop when posts found
  for (const source of sourcePriorities) {
    if (postsToAdd.length > 0) {
      console.log(
        `✓ Found ${postsToAdd.length} posts - stopping source iteration`,
      );
      break;
    }

    console.log(
      `\n--- Processing source: ${source.source_type.toUpperCase()} (priority: ${source.priority}) ---`,
    );

    switch (source.source_type) {
      case "authors": {
        // Fetch posts from user's content authors, filtered by selected groups
        let authorsToFetch = userAuthors;

        // Filter by selected author groups if specified
        if (
          source.selected_author_group_ids &&
          source.selected_author_group_ids.length > 0
        ) {
          console.log(
            `  Filtering authors by groups: ${source.selected_author_group_ids.join(", ")}`,
          );
          authorsToFetch =
            userAuthors?.filter(
              (author) =>
                author.group_id &&
                source.selected_author_group_ids?.includes(author.group_id),
            ) || [];
          console.log(`  Authors after group filter: ${authorsToFetch.length}`);
        }

        if (authorsToFetch && authorsToFetch.length > 0) {
          const endpoint = `${TWITTER_API_BASE}/twitter/user/last_tweets`;
          console.log(`  API Endpoint: ${endpoint}`);
          console.log(`  Authors to fetch: ${authorsToFetch.length}`);

          for (const author of authorsToFetch) {
            console.log(`  Fetching from @${author.username}...`);

            try {
              const timelineUrl = new URL(endpoint);
              timelineUrl.searchParams.append("userName", author.username);

              const response = await fetch(timelineUrl.toString(), {
                headers: { "X-API-Key": apiKey },
              });
              apiCallsUsed++;

              if (response.ok) {
                const data = await response.json();
                const tweetsRaw =
                  data.tweets || data.data || data.results || [];
                const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
                console.log(`    Raw tweets returned: ${tweets.length}`);
                const addedCount = processTweets(
                  tweets,
                  "author",
                  author.username,
                  undefined,
                  true,
                );
                console.log(`    Posts added after filtering: ${addedCount}`);
              } else {
                console.log(
                  `    API error: ${response.status} ${response.statusText}`,
                );
              }
            } catch (e) {
              console.error(
                `Error fetching posts from @${author.username}:`,
                e,
              );
            }
          }
        } else {
          console.log(
            `  No authors configured for this user (or no authors match selected groups)`,
          );
        }
        break;
      }

      case "topics": {
        // Fetch posts using keywords from selected topics
        let topicKeywords: string[] = [];

        if (source.selected_topic_ids && source.selected_topic_ids.length > 0) {
          console.log(
            `  Selected topic IDs: ${source.selected_topic_ids.join(", ")}`,
          );
          const { data: categoryKeywords } = await supabase
            .from("category_keywords")
            .select("keyword:keywords(keyword)")
            .in("category_id", source.selected_topic_ids);

          topicKeywords =
            categoryKeywords
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ?.map((ck: any) => ck.keyword?.keyword)
              .filter(Boolean) || [];
        } else {
          // Use all category keywords if no specific topics selected
          console.log(
            `  Using all category keywords (no specific topics selected)`,
          );
          const { data: categoryKeywords } = await supabase
            .from("category_keywords")
            .select("keyword:keywords(keyword), categories!inner(user_id)")
            .eq("categories.user_id", user.id);

          topicKeywords =
            categoryKeywords
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ?.map((ck: any) => ck.keyword?.keyword)
              .filter(Boolean) || [];
        }

        console.log(`  Topic keywords found: ${topicKeywords.length}`);

        if (topicKeywords.length > 0) {
          const selectedKeywords = topicKeywords.slice(0, 5);
          const combinedQuery = selectedKeywords.join(" OR ");
          const endpoint = `${TWITTER_API_BASE}/twitter/tweet/advanced_search`;

          console.log(`  API Endpoint: ${endpoint}`);
          console.log(`  Query: ${combinedQuery}`);

          try {
            const searchUrl = new URL(endpoint);
            searchUrl.searchParams.append("query", combinedQuery);
            searchUrl.searchParams.append("queryType", "Top");

            const response = await fetch(searchUrl.toString(), {
              headers: { "X-API-Key": apiKey },
            });
            apiCallsUsed++;

            if (response.ok) {
              const data = await response.json();
              const tweetsRaw = data.tweets || data.data || data.results || [];
              const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
              console.log(`  Raw tweets returned: ${tweets.length}`);
              const addedCount = processTweets(
                tweets,
                "topic",
                selectedKeywords[0],
                selectedKeywords,
              );
              console.log(`  Posts added after filtering: ${addedCount}`);
            } else {
              console.log(
                `  API error: ${response.status} ${response.statusText}`,
              );
            }
          } catch (e) {
            console.error(`Error fetching topic posts:`, e);
          }
        } else {
          console.log(`  No topic keywords found - skipping`);
        }
        break;
      }

      case "keywords": {
        // Fetch posts using global keywords
        const keywords =
          globalKeywords?.map((k) => k.keyword).filter(Boolean) || [];

        console.log(`  Global keywords found: ${keywords.length}`);

        if (keywords.length > 0) {
          const selectedKeywords = keywords.slice(0, 5);
          const combinedQuery = selectedKeywords.join(" OR ");
          const endpoint = `${TWITTER_API_BASE}/twitter/tweet/advanced_search`;

          console.log(`  API Endpoint: ${endpoint}`);
          console.log(`  Query: ${combinedQuery}`);

          try {
            const searchUrl = new URL(endpoint);
            searchUrl.searchParams.append("query", combinedQuery);
            searchUrl.searchParams.append("queryType", "Top");

            const response = await fetch(searchUrl.toString(), {
              headers: { "X-API-Key": apiKey },
            });
            apiCallsUsed++;

            if (response.ok) {
              const data = await response.json();
              const tweetsRaw = data.tweets || data.data || data.results || [];
              const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
              console.log(`  Raw tweets returned: ${tweets.length}`);
              const addedCount = processTweets(
                tweets,
                "keyword",
                selectedKeywords[0],
                selectedKeywords,
              );
              console.log(`  Posts added after filtering: ${addedCount}`);
            } else {
              console.log(
                `  API error: ${response.status} ${response.statusText}`,
              );
            }
          } catch (e) {
            console.error(`Error fetching keyword posts:`, e);
          }
        } else {
          console.log(`  No keywords configured - skipping`);
        }
        break;
      }

      case "communities": {
        // Fetch ALL posts from ALL communities where author has 5k+ followers
        if (userCommunities && userCommunities.length > 0) {
          console.log(`  User communities: ${userCommunities.length}`);

          for (const uc of userCommunities) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const communityData = (uc as any).twitter_communities as {
              twitter_community_id: string;
              name: string;
            };
            const twitterCommunityId = communityData.twitter_community_id;
            const communityName = communityData.name;

            console.log(`  Community: ${communityName}`);

            try {
              const communityUrl = new URL(
                `${TWITTER_API_BASE}/twitter/community/tweets`,
              );
              communityUrl.searchParams.append(
                "community_id",
                twitterCommunityId,
              );

              const response = await fetch(communityUrl.toString(), {
                headers: { "X-API-Key": apiKey },
              });
              apiCallsUsed++;

              const data = await response.json();

              if (response.ok) {
                const tweetsRaw =
                  data.tweets || data.data || data.results || [];
                const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
                console.log(`    Raw tweets: ${tweets.length}`);
                const addedCount = processTweets(
                  tweets,
                  "community",
                  communityName,
                  undefined,
                  false, // Apply 1-hour time filter
                  MIN_FOLLOWERS_COMMUNITY,
                );
                console.log(`    Added (1k+ followers): ${addedCount}`);
              } else {
                console.log(`    API error: ${response.status}`);
              }
            } catch (e) {
              console.error(`Error fetching ${communityName}:`, e);
            }
          }
        } else {
          console.log(`  No communities configured for this user`);
        }
        break;
      }
    }
  }

  console.log(`\n========== FETCH COMPLETE ==========`);
  console.log(`Total API calls used: ${apiCallsUsed}`);
  console.log(`Total posts to add: ${postsToAdd.length}`);

  if (postsToAdd.length > 0) {
    const { data: insertedPosts, error } = await supabase
      .from("post_queue")
      .insert(postsToAdd)
      .select(
        "id, twitter_post_id, twitter_author_username, twitter_author_display_name, post_content, twitter_created_at",
      );

    if (error) {
      console.error(`Error inserting posts for user ${user.id}:`, error);
      return 0;
    }

    // Check notification frequency settings before sending email
    if (user.email && insertedPosts && insertedPosts.length > 0) {
      const shouldSend = shouldSendNotification(
        user.notification_frequency,
        user.last_notification_sent_at,
      );

      if (shouldSend) {
        // Calculate total posts (new + pending)
        const pendingCount = user.pending_notification_count || 0;
        const totalPostCount = insertedPosts.length + pendingCount;

        const baseUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";

        try {
          const emailHtml = await render(
            NewPostsAvailableEmail({
              postCount: totalPostCount,
              repliesUrl: `${baseUrl}/replies`,
            }),
          );

          // Generate consistent thread ID based on user ID for email threading
          const threadId = `<Commeta-posts-${user.id}@aisosupport.space>`;

          await resend.emails.send({
            from: "Commeta <notifications@aisosupport.space>",
            to: user.email,
            subject: `🔥 New posts waiting for your reply!`,
            html: emailHtml,
            headers: {
              "X-Entity-Ref-ID": `Commeta-${Date.now()}`,
              "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
              "List-Id": "<notifications.Commeta.aisosupport.space>",
              Precedence: "bulk",
              References: threadId,
              "In-Reply-To": threadId,
            },
          });

          // Reset pending count and update last sent timestamp
          await supabase
            .from("users")
            .update({
              last_notification_sent_at: new Date().toISOString(),
              pending_notification_count: 0,
            })
            .eq("id", user.id);

          console.log(
            `Email sent to ${user.email} with ${totalPostCount} posts`,
          );
        } catch (emailError) {
          console.error(`Failed to send email notification:`, emailError);
        }
      } else {
        // Increment pending notification count
        await supabase
          .from("users")
          .update({
            pending_notification_count:
              (user.pending_notification_count || 0) + insertedPosts.length,
          })
          .eq("id", user.id);

        console.log(
          `Skipped email for ${user.email} (frequency: ${user.notification_frequency}), added ${insertedPosts.length} to pending`,
        );
      }
    }
  }

  return postsToAdd.length;
}
