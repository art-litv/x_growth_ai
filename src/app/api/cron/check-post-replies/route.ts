import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { resend } from "@/lib/resend";
import { PendingRepliesEmail } from "@/lib/email/pending-replies";
import { render } from "@react-email/components";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

interface TwitterReply {
  id?: string;
  tweetId?: string;
  text?: string;
  createdAt?: string;
  inReplyToId?: string;
  replyCount?: number;
  author?: {
    id?: string;
    userName?: string;
    name?: string;
    profilePicture?: string;
  };
}

const TWITTER_API_BASE = "https://api.twitterapi.io";

// Only check posts published in the last 7 days
const POST_AGE_LIMIT_DAYS = 7;
// Only ingest replies created in the last 48 hours
const REPLY_AGE_LIMIT_HOURS = 48;

/**
 * Returns true if the reply's createdAt is within REPLY_AGE_LIMIT_HOURS of now.
 */
function isReplyRecent(reply: TwitterReply): boolean {
  const createdAt = reply.createdAt;
  if (!createdAt) return true; // if no date, allow it (conservative)

  const replyDate = new Date(createdAt);
  if (isNaN(replyDate.getTime())) return true; // unparseable date, allow

  const cutoff = new Date(
    Date.now() - REPLY_AGE_LIMIT_HOURS * 60 * 60 * 1000,
  );
  return replyDate >= cutoff;
}

export async function GET() {
  const runId = await logCronJobStart("check-post-replies");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      await logCronJobFailure(runId, "Twitter API key not configured");
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, twitter_username, timezone, active_hours_start, active_hours_end",
      )
      .eq("onboarding_completed", true);

    if (usersError) throw usersError;

    let totalNewReplies = 0;
    let emailsSent = 0;
    let usersProcessed = 0;
    let usersSkipped = 0;

    for (const user of users || []) {
      if (!user.email || !user.twitter_username) continue;

      // Skip users outside their active hours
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
          `Skipping check-post-replies for user ${user.id}: outside active hours (${activeStart}:00-${activeEnd}:00, current: ${currentHour}:00 in ${timezone})`,
        );
        usersSkipped++;
        continue;
      }

      try {
        // Check replies to user's own published posts
        const newRepliesCount = await checkRepliesForUser(
          supabase,
          user,
          apiKey,
        );

        // Check replies to user's own replies on others' posts
        const newRepliesToMyReplies = await checkRepliesToUserReplies(
          supabase,
          user,
          apiKey,
        );

        totalNewReplies += newRepliesCount + newRepliesToMyReplies;
        usersProcessed++;

        const { count: unansweredCount } = await supabase
          .from("post_replies")
          .select("*", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("is_answered", false)
          .eq("notification_sent", false);

        if (unansweredCount && unansweredCount > 0) {
          const sent = await sendNotificationEmail(
            supabase,
            user,
            unansweredCount,
          );
          if (sent) emailsSent++;
        }
      } catch (e) {
        console.error(`Failed to check replies for user ${user.id}:`, e);
      }
    }

    const result = {
      success: true,
      totalNewReplies,
      emailsSent,
      usersProcessed,
    };

    await logCronJobSuccess(runId, {
      usersProcessed,
      usersSkipped,
      itemsAffected: totalNewReplies,
      emailsSent,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Check post replies cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}

async function checkRepliesForUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  user: { id: string; twitter_username: string | null },
  apiKey: string,
): Promise<number> {
  // Only check posts published in the last N days
  const postAgeCutoff = new Date(
    Date.now() - POST_AGE_LIMIT_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: publishedPosts, error: postsError } = await supabase
    .from("generated_posts")
    .select("id, twitter_post_id, replies_count")
    .eq("user_id", user.id)
    .eq("status", "published")
    .not("twitter_post_id", "is", null)
    .gte("published_at", postAgeCutoff);

  if (postsError) throw postsError;
  if (!publishedPosts || publishedPosts.length === 0) return 0;

  let newRepliesCount = 0;

  // --- Optimization: batch fetch metrics for ALL posts (1 call instead of N) ---
  const METRICS_BATCH_SIZE = 50;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const metricsMap = new Map<string, any>();

  for (let i = 0; i < publishedPosts.length; i += METRICS_BATCH_SIZE) {
    const batch = publishedPosts.slice(i, i + METRICS_BATCH_SIZE);
    const tweetIds = batch
      .map((p: { twitter_post_id: string }) => p.twitter_post_id)
      .filter(Boolean)
      .join(",");

    try {
      const metricsResponse = await fetch(
        `${TWITTER_API_BASE}/twitter/tweets?tweet_ids=${tweetIds}`,
        { headers: { "X-API-Key": apiKey } },
      );

      if (metricsResponse.ok) {
        const metricsData = await metricsResponse.json();
        for (const tweet of metricsData.tweets || []) {
          metricsMap.set(tweet.id, tweet);
        }
      } else {
        console.error(
          `Batch metrics fetch failed: ${metricsResponse.status}`,
          await metricsResponse.text(),
        );
      }
    } catch (e) {
      console.error("Batch metrics fetch error:", e);
    }
  }

  console.log(
    `Batch metrics fetched for ${metricsMap.size}/${publishedPosts.length} posts`,
  );

  // --- Process each post: update metrics & only fetch replies if count increased ---
  for (const post of publishedPosts) {
    if (!post.twitter_post_id) continue;

    const metrics = metricsMap.get(post.twitter_post_id);

    // Update metrics in DB from batch result
    if (metrics) {
      console.log(
        `Metrics for post ${post.twitter_post_id}:`,
        JSON.stringify({
          likeCount: metrics.likeCount,
          viewCount: metrics.viewCount,
          replyCount: metrics.replyCount,
        }),
      );

      await supabase
        .from("generated_posts")
        .update({
          likes_count: metrics.likeCount ?? null,
          views_count: metrics.viewCount ?? null,
          replies_count: metrics.replyCount ?? null,
          last_metrics_fetch: new Date().toISOString(),
        })
        .eq("id", post.id);
    }

    // Skip replies fetch if reply count hasn't increased since last check
    const storedReplyCount = post.replies_count;
    const currentReplyCount = metrics?.replyCount ?? 0;
    if (
      storedReplyCount !== null &&
      storedReplyCount !== undefined &&
      currentReplyCount <= storedReplyCount
    ) {
      continue;
    }

    try {
      const repliesUrl = `${TWITTER_API_BASE}/twitter/tweet/replies?tweetId=${post.twitter_post_id}`;
      console.log(`Fetching replies from: ${repliesUrl}`);

      const repliesResponse = await fetch(repliesUrl, {
        headers: {
          "X-API-Key": apiKey,
        },
      });

      const repliesText = await repliesResponse.text();
      console.log(
        `Replies response for ${post.twitter_post_id}: status=${repliesResponse.status}, body=${repliesText.substring(0, 500)}`,
      );

      if (!repliesResponse.ok) {
        console.error(
          `Failed to fetch replies for post ${post.twitter_post_id}:`,
          repliesResponse.status,
          repliesText,
        );
        continue;
      }

      let repliesData;
      try {
        repliesData = JSON.parse(repliesText);
      } catch {
        console.error(
          `Failed to parse replies JSON for ${post.twitter_post_id}`,
        );
        continue;
      }

      const replies =
        repliesData.replies || repliesData.tweets || repliesData.data || [];
      console.log(
        `Found ${replies.length} replies for post ${post.twitter_post_id}`,
      );

      if (replies.length > 0) {
        console.log(
          `Sample reply structure:`,
          JSON.stringify(replies[0], null, 2).substring(0, 500),
        );
      }

      const { data: existingReplies } = await supabase
        .from("post_replies")
        .select("twitter_reply_id")
        .eq("user_id", user.id);

      const existingReplyIds = new Set(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        existingReplies?.map((r: any) => r.twitter_reply_id) || [],
      );

      for (const reply of replies) {
        const replyId = reply.id || reply.tweetId || reply.id_str;
        if (!replyId || existingReplyIds.has(replyId)) continue;

        // Only accept direct replies to this post (not deeper thread replies)
        const inReplyToId = reply.inReplyToId;
        if (inReplyToId && inReplyToId !== post.twitter_post_id) continue;

        // Skip old replies
        if (!isReplyRecent(reply)) continue;

        const authorUsername =
          reply.author?.userName ||
          reply.author?.username ||
          reply.user?.screen_name ||
          "unknown";

        if (
          authorUsername.toLowerCase() === user.twitter_username?.toLowerCase()
        ) {
          console.log(`Skipping own reply from ${authorUsername}`);
          continue;
        }

        console.log(`Inserting new reply ${replyId} from @${authorUsername}`);

        const { error: insertError } = await supabase
          .from("post_replies")
          .upsert(
            {
              post_id: post.id,
              user_id: user.id,
              twitter_reply_id: replyId,
              twitter_author_id:
                reply.author?.id || reply.user?.id_str || reply.authorId || "",
              twitter_author_username: authorUsername,
              twitter_author_display_name:
                reply.author?.name || reply.user?.name || null,
              twitter_author_avatar_url:
                reply.author?.profilePicture ||
                reply.user?.profile_image_url_https ||
                null,
              reply_content: reply.text || reply.full_text || "",
              reply_created_at:
                reply.createdAt || reply.created_at || new Date().toISOString(),
              is_answered: false,
              notification_sent: false,
            },
            { onConflict: "user_id,twitter_reply_id", ignoreDuplicates: true },
          );

        if (insertError) {
          console.error("Error inserting reply:", insertError);
        } else {
          newRepliesCount++;
        }
      }
    } catch (e) {
      console.error(`Error fetching replies for post ${post.id}:`, e);
    }
  }

  return newRepliesCount;
}

// Check replies to user's comments using multiple approaches
async function checkRepliesToUserReplies(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  user: { id: string; twitter_username: string | null },
  apiKey: string,
): Promise<number> {
  if (!user.twitter_username) return 0;

  console.log(`Searching for replies to @${user.twitter_username}'s comments`);

  let newRepliesCount = 0;

  // Only check posts from the last N days
  const postAgeCutoff = new Date(
    Date.now() - POST_AGE_LIMIT_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  try {
    // Fetch replies to user's comments on post_queue posts (reply-guy posts only)
    const { data: userPosts } = await supabase
      .from("post_queue")
      .select("id, twitter_post_id, user_reply_tweet_id")
      .eq("user_id", user.id)
      .eq("status", "liked")
      .gte("created_at", postAgeCutoff)
      .order("created_at", { ascending: false })
      .limit(30);

    // Collect replies per-post (with the user_reply_tweet_id they belong to)
    interface ReplyWithContext extends TwitterReply {
      _userReplyTweetId: string;
    }
    const allReplies: ReplyWithContext[] = [];

    for (const post of userPosts || []) {
      if (!post.twitter_post_id) continue;

      try {
        if (post.user_reply_tweet_id) {
          // user_reply_tweet_id already known — fetch replies to it directly
          const directUrl = `${TWITTER_API_BASE}/twitter/tweet/replies?tweetId=${post.user_reply_tweet_id}`;
          const directRes = await fetch(directUrl, {
            headers: { "X-API-Key": apiKey },
          });

          if (directRes.ok) {
            const directData = await directRes.json();
            const replies: TwitterReply[] = directData.replies || [];
            // Only keep direct replies to the user's tweet
            for (const r of replies) {
              if (r.inReplyToId === post.user_reply_tweet_id) {
                allReplies.push({
                  ...r,
                  _userReplyTweetId: post.user_reply_tweet_id,
                });
              }
            }
          }
        } else {
          // user_reply_tweet_id not yet known — fetch parent post replies to discover it
          const repliesUrl = `${TWITTER_API_BASE}/twitter/tweet/replies?tweetId=${post.twitter_post_id}`;
          const repliesRes = await fetch(repliesUrl, {
            headers: { "X-API-Key": apiKey },
          });

          if (!repliesRes.ok) continue;

          const repliesData = await repliesRes.json();
          const postReplies: TwitterReply[] = repliesData.replies || [];

          // Find user's reply in this thread
          const userReply = postReplies.find(
            (r) =>
              r.author?.userName?.toLowerCase() ===
              user.twitter_username?.toLowerCase(),
          );

          if (userReply && userReply.id) {
            // Persist the discovered user_reply_tweet_id for future runs
            await supabase
              .from("post_queue")
              .update({ user_reply_tweet_id: userReply.id })
              .eq("id", post.id);

            // Collect direct replies to the user's reply from the parent thread
            for (const r of postReplies) {
              if (r.inReplyToId === userReply.id) {
                allReplies.push({ ...r, _userReplyTweetId: userReply.id });
              }
            }

            // Also fetch dedicated replies if the user's reply has a reply count
            if (userReply.replyCount && userReply.replyCount > 0) {
              const userReplyRepliesUrl = `${TWITTER_API_BASE}/twitter/tweet/replies?tweetId=${userReply.id}`;
              const userReplyRepliesRes = await fetch(userReplyRepliesUrl, {
                headers: { "X-API-Key": apiKey },
              });

              if (userReplyRepliesRes.ok) {
                const userReplyRepliesData = await userReplyRepliesRes.json();
                const nestedReplies: TwitterReply[] =
                  userReplyRepliesData.replies || [];
                // Only direct replies to user's tweet
                for (const r of nestedReplies) {
                  if (r.inReplyToId === userReply.id) {
                    allReplies.push({ ...r, _userReplyTweetId: userReply.id });
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        console.error(
          `Error fetching replies for post ${post.twitter_post_id}:`,
          e,
        );
      }
    }

    // Deduplicate replies
    const seenIds = new Set<string>();
    const replies = allReplies.filter((r) => {
      const id = r.id || r.tweetId;
      if (!id || seenIds.has(id)) return false;
      seenIds.add(id);
      return true;
    });

    console.log(`Found ${replies.length} replies to @${user.twitter_username}`);

    if (replies.length === 0) return 0;

    // Get existing reply IDs to avoid duplicates (include answered ones)
    const { data: existingReplies } = await supabase
      .from("post_replies")
      .select("twitter_reply_id")
      .eq("user_id", user.id);

    const existingReplyIds = new Set(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      existingReplies?.map((r: any) => r.twitter_reply_id) || [],
    );

    // Create lookup maps from userPosts fetched earlier
    const postByTwitterId = new Map<string, string>();
    const postByReplyId = new Map<string, string>();
    for (const post of userPosts || []) {
      if (post.twitter_post_id)
        postByTwitterId.set(post.twitter_post_id, post.id);
      if (post.user_reply_tweet_id)
        postByReplyId.set(post.user_reply_tweet_id, post.id);
    }
    console.log(
      `User has ${userPosts?.length || 0} liked posts, ${postByReplyId.size} with user_reply_tweet_id`,
    );

    for (const reply of replies) {
      const replyId = reply.id || reply.tweetId;
      if (!replyId || existingReplyIds.has(replyId)) continue;

      const authorUsername = reply.author?.userName || "unknown";

      // Skip own replies
      if (authorUsername.toLowerCase() === user.twitter_username?.toLowerCase())
        continue;

      // Skip old replies
      if (!isReplyRecent(reply)) continue;

      // Find matching post_queue entry
      const postQueueId =
        postByReplyId.get(reply._userReplyTweetId) || null;

      console.log(`Inserting reply ${replyId} from @${authorUsername}`);

      const { error: insertError } = await supabase.from("post_replies").upsert(
        {
          source_post_queue_id: postQueueId,
          user_id: user.id,
          twitter_reply_id: replyId,
          twitter_author_id: reply.author?.id || "",
          twitter_author_username: authorUsername,
          twitter_author_display_name: reply.author?.name || null,
          twitter_author_avatar_url: reply.author?.profilePicture || null,
          reply_content: reply.text || "",
          reply_created_at: reply.createdAt || new Date().toISOString(),
          is_answered: false,
          notification_sent: false,
        },
        { onConflict: "user_id,twitter_reply_id", ignoreDuplicates: true },
      );

      if (insertError) {
        console.error("Error inserting reply:", insertError);
      } else {
        newRepliesCount++;
        existingReplyIds.add(replyId);
      }
    }
  } catch (e) {
    console.error(`Error searching replies to @${user.twitter_username}:`, e);
  }

  return newRepliesCount;
}

async function sendNotificationEmail(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  user: { id: string; email: string },
  unansweredCount: number,
): Promise<boolean> {
  try {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";

    const emailHtml = await render(
      PendingRepliesEmail({
        replyCount: unansweredCount,
        publishedUrl: `${baseUrl}/reply-guy/my-replies`,
      }),
    );

    const threadId = `<Commeta-replies-${user.id}@aisosupport.space>`;

    await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to: user.email,
      subject: `You have ${unansweredCount} pending ${unansweredCount === 1 ? "reply" : "replies"} on your posts`,
      html: emailHtml,
      headers: {
        "X-Entity-Ref-ID": `Commeta-replies-${Date.now()}`,
        "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
        "List-Id": "<replies.Commeta.aisosupport.space>",
        Precedence: "bulk",
        References: threadId,
        "In-Reply-To": threadId,
      },
    });

    await supabase
      .from("post_replies")
      .update({ notification_sent: true })
      .eq("user_id", user.id)
      .eq("is_answered", false)
      .eq("notification_sent", false);

    console.log(
      `Sent pending replies notification to ${user.email} for ${unansweredCount} replies`,
    );
    return true;
  } catch (error) {
    console.error(`Failed to send notification to ${user.email}:`, error);
    return false;
  }
}
