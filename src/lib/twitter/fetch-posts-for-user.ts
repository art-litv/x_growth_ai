import { SupabaseClient } from "@supabase/supabase-js";
import LanguageDetect from "languagedetect";
import {
  fetchListTweets,
  fetchListTweetsUnofficial,
} from "@/lib/twitter/lists";
import {
  extractMediaUrls,
  extractPostMedia,
  extractTweetText,
  type ReplyGuyMediaItem,
} from "@/lib/twitter/post-media";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import {
  buildMockTwitterIdentity,
  getMockSearchTweets,
} from "@/lib/twitter/test-mode";

const langDetector = new LanguageDetect();

export const DEFAULT_ALLOWED_LANGUAGES = ["english"];
export const DEFAULT_BAN_WORDS = [
  "hiring",
  "crypto",
  "job post",
  "giveaway",
  "airdrop",
  "web3",
];

export const TWITTER_API_BASE = "https://api.twitterapi.io";

export type ContentSourceType =
  | "communities"
  | "authors"
  | "topics"
  | "keywords";

export interface SourcePriority {
  source_type: ContentSourceType;
  priority: number;
  is_enabled: boolean;
  selected_topic_ids: string[] | null;
  selected_author_group_ids: string[] | null;
  selected_community_ids: string[] | null;
}

export function detectLanguage(text: string): string | null {
  try {
    const results = langDetector.detect(text, 1);
    if (results && results.length > 0) {
      return results[0][0].toLowerCase();
    }
  } catch {
    // Ignore detection errors
  }
  return null;
}

export function detectLanguageCandidates(
  text: string,
  limit = 3,
): string[] {
  const normalizedText = text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[@#][\p{L}\p{N}_]+/gu, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const wordCount = normalizedText
    ? normalizedText.split(/\s+/).filter(Boolean).length
    : 0;
  const letterCount = normalizedText.replace(/\s+/g, "").length;

  // LanguageDetect is noisy on short posts and link-only content.
  // Treat those as inconclusive so we don't drop legitimate author-list posts.
  if (wordCount < 5 || letterCount < 25) {
    return [];
  }

  try {
    const results = langDetector.detect(normalizedText, limit);
    if (!results || results.length === 0) return [];
    return results
      .map((result) => result[0]?.toLowerCase())
      .filter((language): language is string => Boolean(language));
  } catch {
    return [];
  }
}

export function containsBanWord(text: string, banWords: string[]): boolean {
  const lowerText = text.toLowerCase();
  return banWords.some((word) => lowerText.includes(word.toLowerCase()));
}

// twitterapi.io payloads can mark replies in slightly different ways depending on endpoint.
// Keep them out of the reply-guy queue so we only surface standalone posts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isReplyTweet(tweet: any): boolean {
  if (tweet?.isReply) return true;

  if (
    tweet?.inReplyToId ||
    tweet?.inReplyToStatusId ||
    tweet?.inReplyToStatusIdStr ||
    tweet?.in_reply_to_status_id ||
    tweet?.in_reply_to_status_id_str
  ) {
    return true;
  }

  const referencedTweets = Array.isArray(tweet?.referencedTweets)
    ? tweet.referencedTweets
    : Array.isArray(tweet?.referenced_tweets)
      ? tweet.referenced_tweets
      : [];

  return referencedTweets.some(
    (referencedTweet: { type?: string }) => referencedTweet?.type === "replied_to",
  );
}

// twitterapi.io can expose quote tweets via multiple field names depending on endpoint.
// Preserve that signal so Reply Guy can distinguish quote replies from direct comments.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isQuoteTweet(tweet: any): boolean {
  if (
    tweet?.isQuote ||
    tweet?.isQuoteStatus ||
    tweet?.quoted_tweet ||
    tweet?.quotedTweet ||
    tweet?.quoted_status_id ||
    tweet?.quoted_status_id_str ||
    tweet?.quotedStatusId ||
    tweet?.quotedStatusIdStr
  ) {
    return true;
  }

  const referencedTweets = Array.isArray(tweet?.referencedTweets)
    ? tweet.referencedTweets
    : Array.isArray(tweet?.referenced_tweets)
      ? tweet.referenced_tweets
      : [];

  return referencedTweets.some(
    (referencedTweet: { type?: string }) => referencedTweet?.type === "quoted",
  );
}

export type FetchProgress =
  | { type: "source_start"; sourceName: string }
  | { type: "entity_start"; sourceName: string; entityName: string }
  | {
      type: "entity_complete";
      sourceName: string;
      entityName: string;
      postsCount: number;
    }
  | {
      type: "source_complete";
      sourceName: string;
      totalPosts: number;
    };

export interface FetchPostsForUserOptions {
  maxPostsToAdd?: number;
  skipNotification?: boolean;
  fetchAllSources?: boolean;
  onProgress?: (progress: FetchProgress) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onPostsInserted?: (insertedPosts: any[]) => Promise<void>;
}

export interface FetchPostsUser {
  id: string;
  email: string | null;
  twitter_username: string | null;
  allowed_languages: string[] | null;
  ban_words: string[] | null;
  is_test_user?: boolean | null;
}

export async function fetchPostsForUser(
  supabase: SupabaseClient,
  user: FetchPostsUser,
  apiKey: string,
  options?: FetchPostsForUserOptions,
) {
  if (user.is_test_user) {
    const mockLimit = options?.maxPostsToAdd;
    if (typeof mockLimit === "number" && mockLimit <= 0) {
      return 0;
    }

    const identity = buildMockTwitterIdentity({
      id: user.id,
      email: user.email,
      full_name: user.email,
      twitter_username: user.twitter_username,
      twitter_name: user.twitter_username,
      twitter_id: null,
    });
    const todayKey = new Date().toISOString().slice(0, 10);
    const mockTweets = getMockSearchTweets(
      `${identity.username}-${todayKey}`,
      mockLimit || 3,
    );

    const postsToInsert = mockTweets.map((tweet) => ({
      user_id: user.id,
      twitter_post_id: tweet.id,
      twitter_author_id: tweet.author.id,
      twitter_author_username: tweet.author.userName,
      twitter_author_display_name: tweet.author.name,
      twitter_author_avatar_url: tweet.author.profilePicture,
      twitter_author_follower_count: tweet.author.followers,
      post_content: tweet.text,
      post_media: null,
      post_media_urls: null,
      source_type: "keyword",
      source_keyword: "test-user-mock",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      fetched_at: new Date().toISOString(),
      twitter_created_at: tweet.createdAt,
      is_quote_reply: false,
    }));

    const { data: insertedPosts, error } = await supabase
      .from("post_queue")
      .insert(postsToInsert)
      .select(
        "id, twitter_post_id, twitter_author_username, twitter_author_display_name, post_content, twitter_created_at",
      );

    if (error) {
      console.error(`Error inserting mock posts for user ${user.id}:`, error);
      return 0;
    }

    if (
      !options?.skipNotification &&
      options?.onPostsInserted &&
      insertedPosts &&
      insertedPosts.length > 0
    ) {
      await options.onPostsInserted(insertedPosts);
    }

    return postsToInsert.length;
  }

  const allowedLanguages = user.allowed_languages || DEFAULT_ALLOWED_LANGUAGES;
  const allowedLanguageSet = new Set(
    allowedLanguages.map((language) => language.toLowerCase()),
  );
  const banWords = user.ban_words || DEFAULT_BAN_WORDS;
  const maxPostsToAdd = options?.maxPostsToAdd;
  const fetchAllSources = options?.fetchAllSources ?? false;
  const onProgress = options?.onProgress;

  const SOURCE_DISPLAY_NAMES: Record<ContentSourceType, string> = {
    authors: "author groups",
    communities: "communities",
    topics: "topics",
    keywords: "keywords",
  };

  if (typeof maxPostsToAdd === "number" && maxPostsToAdd <= 0) {
    console.log(`No remaining post budget for user ${user.id} - skipping`);
    return 0;
  }

  // Get user's content source priorities
  const { data: priorities } = await supabase
    .from("content_source_priorities")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_enabled", true)
    .order("priority", { ascending: true });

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
    post_media: ReplyGuyMediaItem[] | null;
    post_media_urls: string[] | null;
    source_type: string;
    source_keyword: string;
    expires_at: string;
    fetched_at: string;
    twitter_created_at: string;
    is_quote_reply: boolean;
  }> = [];

  const now = new Date();
  const nowIso = now.toISOString();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const hasReachedPostBudget = () =>
    typeof maxPostsToAdd === "number" && postsToAdd.length >= maxPostsToAdd;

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

  const isTwitterAuthError = (error: unknown): boolean => {
    if (!error || typeof error !== "object") return false;

    const errorWithMeta = error as {
      code?: number;
      status?: number;
      data?: { title?: string; detail?: string };
      message?: string;
    };

    return (
      errorWithMeta.code === 401 ||
      errorWithMeta.status === 401 ||
      errorWithMeta.data?.title?.toLowerCase().includes("unauthorized") ||
      errorWithMeta.data?.detail?.toLowerCase().includes("expired") ||
      errorWithMeta.message?.toLowerCase().includes("401") ||
      errorWithMeta.message?.toLowerCase().includes("unauthorized") ||
      false
    );
  };

  const MIN_FOLLOWERS_COMMUNITY = 1000;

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
      if (hasReachedPostBudget()) {
        console.log(`    Reached max post budget (${maxPostsToAdd})`);
        break;
      }

      const followerCount =
        tweet.author?.followers || tweet.user?.followers_count || 0;
      const tweetContent = extractTweetText(tweet);
      const tweetMedia = extractPostMedia(tweet);
      const authorName =
        tweet.author?.userName || tweet.user?.screen_name || "unknown";

      const shouldLog = minFollowers > 0 && followerCount >= minFollowers;

      if (seenIds.has(tweet.id)) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): already seen`,
          );
        continue;
      }

      if (isReplyTweet(tweet)) {
        if (shouldLog) {
          console.log(`    SKIP ${authorName} (${followerCount}): reply/comment`);
        }
        continue;
      }

      const tweetDate = new Date(tweet.createdAt || tweet.created_at || 0);
      if (!skipTimeCheck && tweetDate < oneHourAgo) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): too old (${tweet.createdAt})`,
          );
        continue;
      }

      if (minFollowers > 0 && followerCount < minFollowers) continue;

      if (containsBanWord(tweetContent, banWords)) {
        if (shouldLog)
          console.log(`    SKIP ${authorName} (${followerCount}): banned word`);
        continue;
      }

      const detectedLanguages = detectLanguageCandidates(tweetContent);
      const detectedLang = detectedLanguages[0] || null;
      const languageAllowed =
        detectedLanguages.length === 0 ||
        detectedLanguages.some((language) =>
          allowedLanguageSet.has(language),
        );

      if (!languageAllowed) {
        if (shouldLog)
          console.log(
            `    SKIP ${authorName} (${followerCount}): language ${detectedLanguages.join(", ") || detectedLang}`,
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
        post_media: tweetMedia,
        post_media_urls: extractMediaUrls(tweetMedia),
        source_type: sourceType,
        source_keyword: matchedKeyword,
        expires_at: expiresAt.toISOString(),
        fetched_at: nowIso,
        twitter_created_at: tweetDate.toISOString(),
        is_quote_reply: isQuoteTweet(tweet),
      });
      addedCount++;

      if (hasReachedPostBudget()) {
        console.log(`    Reached max post budget (${maxPostsToAdd})`);
        break;
      }
    }
    return addedCount;
  };

  let apiCallsUsed = 0;

  console.log(`\n========== FETCHING POSTS FOR USER ${user.id} ==========`);
  console.log(
    `Sources configured: ${sourcePriorities.map((s) => `${s.source_type}(priority:${s.priority})`).join(", ")}`,
  );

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

  const followedCommunities = (userCommunities || []) as Array<{
    community_id: string;
    twitter_communities:
      | {
          twitter_community_id: string;
          name: string;
        }
      | Array<{
          twitter_community_id: string;
          name: string;
        }>;
  }>;

  for (const source of sourcePriorities) {
    if (!fetchAllSources && postsToAdd.length > 0) {
      console.log(
        `✓ Found ${postsToAdd.length} posts - stopping source iteration`,
      );
      break;
    }

    const sourceDisplayName = SOURCE_DISPLAY_NAMES[source.source_type] || source.source_type;
    const postsBeforeSource = postsToAdd.length;

    console.log(
      `\n--- Processing source: ${source.source_type.toUpperCase()} (priority: ${source.priority}) ---`,
    );

    onProgress?.({ type: "source_start", sourceName: sourceDisplayName });

    switch (source.source_type) {
      case "authors": {
        // Fetch author groups with twitter_list_id for list-based fetching
        const { data: authorGroups } = await supabase
          .from("author_groups")
          .select("id, name, twitter_list_id, is_public_reference")
          .eq("user_id", user.id)
          .not("twitter_list_id", "is", null);

        let groupsToFetch = (authorGroups || []) as Array<{
          id: string;
          name: string;
          twitter_list_id: string;
          is_public_reference: boolean;
        }>;

        // Apply selected group filter if configured
        if (
          source.selected_author_group_ids &&
          source.selected_author_group_ids.length > 0
        ) {
          console.log(
            `  Filtering by groups: ${source.selected_author_group_ids.join(", ")}`,
          );
          groupsToFetch = groupsToFetch.filter((g) =>
            source.selected_author_group_ids?.includes(g.id),
          );
        }

        if (groupsToFetch.length === 0) {
          console.log(`  No author groups with Twitter lists found — skipping`);
          break;
        }

        const publicGroups = groupsToFetch.filter((g) => g.is_public_reference);
        const privateGroups = groupsToFetch.filter((g) => !g.is_public_reference);

        let accessToken = await getValidTwitterToken(user.id, {
          supabase,
          validateToken: false,
        });

        console.log(
          accessToken
            ? `  Lists to fetch: ${groupsToFetch.length} total via official API (${publicGroups.length} public, ${privateGroups.length} private)`
            : `  Lists to fetch: ${publicGroups.length} public via unofficial API, ${privateGroups.length} private unavailable without X token`,
        );

        for (const group of groupsToFetch) {
          if (hasReachedPostBudget()) break;

          const useOfficialApi = Boolean(accessToken);

          if (!useOfficialApi && !group.is_public_reference) {
            console.log(
              `  Skipping private list "${group.name}" — no valid Twitter token`,
            );
            onProgress?.({
              type: "entity_start",
              sourceName: sourceDisplayName,
              entityName: group.name,
            });
            onProgress?.({
              type: "entity_complete",
              sourceName: sourceDisplayName,
              entityName: group.name,
              postsCount: 0,
            });
            continue;
          }

          console.log(
            `  Fetching list tweets for "${group.name}" (list: ${group.twitter_list_id}) [${useOfficialApi ? "official API" : "unofficial API"}]`,
          );
          onProgress?.({
            type: "entity_start",
            sourceName: sourceDisplayName,
            entityName: group.name,
          });

          try {
            let allTweets;

            if (useOfficialApi) {
              try {
                allTweets = await fetchListTweets(
                  accessToken!,
                  group.twitter_list_id,
                );
              } catch (error) {
                if (!isTwitterAuthError(error)) {
                  throw error;
                }

                console.log(
                  `    Access token rejected for list fetch, refreshing and retrying once`,
                );

                const refreshedAccessToken = await getValidTwitterToken(
                  user.id,
                  { supabase },
                );

                if (!refreshedAccessToken) {
                  throw error;
                }

                accessToken = refreshedAccessToken;
                allTweets = await fetchListTweets(
                  accessToken,
                  group.twitter_list_id,
                );
              }
            } else {
              allTweets = await fetchListTweetsUnofficial(
                apiKey,
                group.twitter_list_id,
              );
            }

            apiCallsUsed++;

            const recentCutoff = new Date(Date.now() - 60 * 60 * 1000);
            const tweets = allTweets.filter(
              (t) => new Date(t.createdAt) >= recentCutoff,
            );

            console.log(
              `    Raw tweets: ${allTweets.length}, after 1h filter: ${tweets.length}`,
            );
            const addedCount = processTweets(
              tweets,
              "author",
              group.name,
              undefined,
              true,
            );
            console.log(`    Posts added after filtering: ${addedCount}`);
            onProgress?.({
              type: "entity_complete",
              sourceName: sourceDisplayName,
              entityName: group.name,
              postsCount: addedCount,
            });
          } catch (e) {
            console.error(`Error fetching list tweets for "${group.name}":`, e);
            onProgress?.({
              type: "entity_complete",
              sourceName: sourceDisplayName,
              entityName: group.name,
              postsCount: 0,
            });
          }
        }
        break;
      }

      case "topics": {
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
          onProgress?.({ type: "entity_start", sourceName: sourceDisplayName, entityName: combinedQuery });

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
              onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: addedCount });
            } else {
              console.log(
                `  API error: ${response.status} ${response.statusText}`,
              );
              onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: 0 });
            }
          } catch (e) {
            console.error(`Error fetching topic posts:`, e);
            onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: 0 });
          }
        } else {
          console.log(`  No topic keywords found - skipping`);
        }
        break;
      }

      case "keywords": {
        const keywords =
          globalKeywords?.map((k) => k.keyword).filter(Boolean) || [];

        console.log(`  Global keywords found: ${keywords.length}`);

        if (keywords.length > 0) {
          const selectedKeywords = keywords.slice(0, 5);
          const combinedQuery = selectedKeywords.join(" OR ");
          const endpoint = `${TWITTER_API_BASE}/twitter/tweet/advanced_search`;

          console.log(`  API Endpoint: ${endpoint}`);
          console.log(`  Query: ${combinedQuery}`);
          onProgress?.({ type: "entity_start", sourceName: sourceDisplayName, entityName: combinedQuery });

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
              onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: addedCount });
            } else {
              console.log(
                `  API error: ${response.status} ${response.statusText}`,
              );
              onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: 0 });
            }
          } catch (e) {
            console.error(`Error fetching keyword posts:`, e);
            onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: combinedQuery, postsCount: 0 });
          }
        } else {
          console.log(`  No keywords configured - skipping`);
        }
        break;
      }

      case "communities": {
        let communitiesToFetch = followedCommunities;

        if (
          source.selected_community_ids &&
          source.selected_community_ids.length > 0
        ) {
          console.log(
            `  Filtering by communities: ${source.selected_community_ids.join(", ")}`,
          );
          communitiesToFetch = communitiesToFetch.filter((community) =>
            source.selected_community_ids?.includes(community.community_id),
          );
        }

        if (communitiesToFetch.length > 0) {
          console.log(`  User communities: ${communitiesToFetch.length}`);

          for (const uc of communitiesToFetch) {
            if (hasReachedPostBudget()) {
              break;
            }

            const communityData = Array.isArray(uc.twitter_communities)
              ? uc.twitter_communities[0]
              : uc.twitter_communities;

            if (!communityData?.twitter_community_id) {
              continue;
            }

            const twitterCommunityId = communityData.twitter_community_id;
            const communityName = communityData.name;

            console.log(`  Community: ${communityName}`);
            onProgress?.({ type: "entity_start", sourceName: sourceDisplayName, entityName: communityName });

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
                  false,
                  MIN_FOLLOWERS_COMMUNITY,
                );
                console.log(`    Added (1k+ followers): ${addedCount}`);
                onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: communityName, postsCount: addedCount });

                if (hasReachedPostBudget()) {
                  break;
                }
              } else {
                console.log(`    API error: ${response.status}`);
                onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: communityName, postsCount: 0 });
              }
            } catch (e) {
              console.error(`Error fetching ${communityName}:`, e);
              onProgress?.({ type: "entity_complete", sourceName: sourceDisplayName, entityName: communityName, postsCount: 0 });
            }
          }
        } else {
          console.log(`  No communities configured for this source`);
        }
        break;
      }
    }

    onProgress?.({ type: "source_complete", sourceName: sourceDisplayName, totalPosts: postsToAdd.length - postsBeforeSource });
  }

  console.log(`\n========== FETCH COMPLETE ==========`);
  console.log(`Total API calls used: ${apiCallsUsed}`);
  console.log(`Total posts to add: ${postsToAdd.length}`);

  const postsToInsert =
    typeof maxPostsToAdd === "number"
      ? postsToAdd.slice(0, maxPostsToAdd)
      : postsToAdd;

  if (postsToInsert.length > 0) {
    const { data: insertedPosts, error } = await supabase
      .from("post_queue")
      .insert(postsToInsert)
      .select(
        "id, twitter_post_id, twitter_author_username, twitter_author_display_name, post_content, twitter_created_at",
      );

    if (error) {
      console.error(`Error inserting posts for user ${user.id}:`, error);
      return 0;
    }

    // Handle notifications via callback if provided
    if (
      !options?.skipNotification &&
      options?.onPostsInserted &&
      insertedPosts &&
      insertedPosts.length > 0
    ) {
      await options.onPostsInserted(insertedPosts);
    }
  }

  return postsToInsert.length;
}
