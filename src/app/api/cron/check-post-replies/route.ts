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

const TWITTER_API_BASE = "https://api.twitterapi.io";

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
      .select("id, email, twitter_username");

    if (usersError) throw usersError;

    let totalNewReplies = 0;
    let emailsSent = 0;
    let usersProcessed = 0;

    for (const user of users || []) {
      if (!user.email || !user.twitter_username) continue;

      try {
        const newRepliesCount = await checkRepliesForUser(
          supabase,
          user,
          apiKey,
        );
        totalNewReplies += newRepliesCount;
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
  const { data: publishedPosts, error: postsError } = await supabase
    .from("generated_posts")
    .select("id, twitter_post_id")
    .eq("user_id", user.id)
    .eq("status", "published")
    .not("twitter_post_id", "is", null);

  if (postsError) throw postsError;
  if (!publishedPosts || publishedPosts.length === 0) return 0;

  let newRepliesCount = 0;

  for (const post of publishedPosts) {
    if (!post.twitter_post_id) continue;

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
        .eq("post_id", post.id);

      const existingReplyIds = new Set(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        existingReplies?.map((r: any) => r.twitter_reply_id) || [],
      );

      for (const reply of replies) {
        const replyId = reply.id || reply.tweetId || reply.id_str;
        if (!replyId || existingReplyIds.has(replyId)) continue;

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
          .insert({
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
          });

        if (insertError) {
          console.error("Error inserting reply:", insertError);
        } else {
          newRepliesCount++;
        }
      }

      const metricsResponse = await fetch(
        `${TWITTER_API_BASE}/twitter/tweets?tweet_ids=${post.twitter_post_id}`,
        {
          headers: {
            "X-API-Key": apiKey,
          },
        },
      );

      if (metricsResponse.ok) {
        const metricsData = await metricsResponse.json();
        const tweet = metricsData.tweets?.[0];

        if (tweet) {
          console.log(
            `Metrics for post ${post.twitter_post_id}:`,
            JSON.stringify({
              likeCount: tweet.likeCount,
              viewCount: tweet.viewCount,
              replyCount: tweet.replyCount,
            }),
          );

          await supabase
            .from("generated_posts")
            .update({
              likes_count: tweet.likeCount ?? null,
              views_count: tweet.viewCount ?? null,
              replies_count: tweet.replyCount ?? null,
              last_metrics_fetch: new Date().toISOString(),
            })
            .eq("id", post.id);
        } else {
          console.error(`No tweet data returned for ${post.twitter_post_id}`);
        }
      } else {
        console.error(
          `Metrics fetch failed for ${post.twitter_post_id}:`,
          metricsResponse.status,
          await metricsResponse.text(),
        );
      }
    } catch (e) {
      console.error(`Error fetching replies for post ${post.id}:`, e);
    }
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
