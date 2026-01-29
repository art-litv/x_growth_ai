import { TwitterApi, TweetV2, UserV2 } from "twitter-api-v2";

export interface TwitterUser {
  id: string;
  userName: string;
  name: string;
  profilePicture: string;
  description?: string;
  followersCount: number;
  followingCount: number;
}

export interface TwitterPost {
  id: string;
  text: string;
  author: TwitterUser;
  createdAt: string;
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  viewCount: number;
  media?: { url: string; type: string }[];
}

function mapUserV2ToTwitterUser(user: UserV2): TwitterUser {
  return {
    id: user.id,
    userName: user.username,
    name: user.name,
    profilePicture: user.profile_image_url || "",
    description: user.description,
    followersCount: user.public_metrics?.followers_count || 0,
    followingCount: user.public_metrics?.following_count || 0,
  };
}

function mapTweetV2ToTwitterPost(tweet: TweetV2, author?: UserV2): TwitterPost {
  return {
    id: tweet.id,
    text: tweet.text,
    author: author
      ? mapUserV2ToTwitterUser(author)
      : {
          id: tweet.author_id || "",
          userName: "",
          name: "",
          profilePicture: "",
          followersCount: 0,
          followingCount: 0,
        },
    createdAt: tweet.created_at || new Date().toISOString(),
    likeCount: tweet.public_metrics?.like_count || 0,
    retweetCount: tweet.public_metrics?.retweet_count || 0,
    replyCount: tweet.public_metrics?.reply_count || 0,
    viewCount: tweet.public_metrics?.impression_count || 0,
  };
}

export class TwitterClient {
  private client: TwitterApi;
  private accessToken: string;
  private userId?: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
    this.client = new TwitterApi(accessToken);
  }

  private async uploadMediaV2(
    imageBuffer: Buffer,
    mimeType: string,
  ): Promise<string> {
    const totalBytes = imageBuffer.length;

    // Step 1: Initialize
    console.log("[TwitterClient] v2 media init, size:", totalBytes);
    const initRes = await fetch(
      "https://api.twitter.com/2/media/upload/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          media_category: "tweet_image",
          media_type: mimeType,
          total_bytes: totalBytes,
        }),
      },
    );

    if (!initRes.ok) {
      const err = await initRes.text();
      throw new Error(`Media init failed: ${initRes.status} ${err}`);
    }

    const initData = await initRes.json();
    const mediaId = initData.data.id;
    console.log("[TwitterClient] Media initialized:", mediaId);

    // Step 2: Append
    const formData = new FormData();
    formData.append(
      "media",
      new Blob([new Uint8Array(imageBuffer)], { type: mimeType }),
    );
    formData.append("segment_index", "0");

    const appendRes = await fetch(
      `https://api.twitter.com/2/media/upload/${mediaId}/append`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: formData,
      },
    );

    if (!appendRes.ok) {
      const err = await appendRes.text();
      throw new Error(`Media append failed: ${appendRes.status} ${err}`);
    }
    console.log("[TwitterClient] Media appended");

    // Step 3: Finalize
    const finalRes = await fetch(
      `https://api.twitter.com/2/media/upload/${mediaId}/finalize`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      },
    );

    if (!finalRes.ok) {
      const err = await finalRes.text();
      throw new Error(`Media finalize failed: ${finalRes.status} ${err}`);
    }

    console.log("[TwitterClient] Media finalized:", mediaId);
    return mediaId;
  }

  private async getMyUserId(): Promise<string> {
    if (this.userId) return this.userId;
    const me = await this.client.v2.me();
    this.userId = me.data.id;
    return this.userId;
  }

  async searchTweets(query: string, limit = 20): Promise<TwitterPost[]> {
    const result = await this.client.v2.search(query, {
      max_results: Math.min(limit, 100),
      "tweet.fields": ["created_at", "public_metrics", "author_id"],
      "user.fields": ["profile_image_url", "description", "public_metrics"],
      expansions: ["author_id"],
    });

    const users = new Map(result.includes?.users?.map((u) => [u.id, u]));
    return (
      result.data?.data?.map((tweet) =>
        mapTweetV2ToTwitterPost(tweet, users.get(tweet.author_id || "")),
      ) || []
    );
  }

  async getTrendingByKeyword(
    keyword: string,
    limit = 10,
  ): Promise<TwitterPost[]> {
    return this.searchTweets(`${keyword} min_faves:100`, limit);
  }

  async getUserTimeline(username: string, limit = 10): Promise<TwitterPost[]> {
    const user = await this.client.v2.userByUsername(username);
    if (!user.data) return [];

    const timeline = await this.client.v2.userTimeline(user.data.id, {
      max_results: Math.min(limit, 100),
      "tweet.fields": ["created_at", "public_metrics"],
      "user.fields": ["profile_image_url", "description", "public_metrics"],
      expansions: ["author_id"],
    });

    return (
      timeline.data?.data?.map((tweet) =>
        mapTweetV2ToTwitterPost(tweet, user.data),
      ) || []
    );
  }

  async getFollowing(username: string): Promise<TwitterUser[]> {
    const user = await this.client.v2.userByUsername(username);
    if (!user.data) return [];

    const following = await this.client.v2.following(user.data.id, {
      "user.fields": ["profile_image_url", "description", "public_metrics"],
    });

    return following.data?.map(mapUserV2ToTwitterUser) || [];
  }

  async getUserByUsername(username: string): Promise<TwitterUser> {
    const user = await this.client.v2.userByUsername(username, {
      "user.fields": ["profile_image_url", "description", "public_metrics"],
    });
    if (!user.data) throw new Error("User not found");
    return mapUserV2ToTwitterUser(user.data);
  }

  async likeTweet(tweetId: string): Promise<{ liked: boolean }> {
    const userId = await this.getMyUserId();
    const result = await this.client.v2.like(userId, tweetId);
    return { liked: result.data.liked };
  }

  async unlikeTweet(tweetId: string): Promise<{ liked: boolean }> {
    const userId = await this.getMyUserId();
    const result = await this.client.v2.unlike(userId, tweetId);
    return { liked: result.data.liked };
  }

  async replyToTweet(
    tweetId: string,
    text: string,
  ): Promise<{ id: string; text: string }> {
    const result = await this.client.v2.reply(text, tweetId);
    return { id: result.data.id, text: result.data.text };
  }

  async postTweet(
    text: string,
    imageUrl?: string,
  ): Promise<{ id: string; text: string }> {
    console.log(
      "[TwitterClient] Posting tweet, text length:",
      text.length,
      "hasImage:",
      !!imageUrl,
    );

    try {
      if (imageUrl) {
        console.log("[TwitterClient] Downloading image from:", imageUrl);
        const imageResponse = await fetch(imageUrl);

        if (!imageResponse.ok) {
          console.error(
            "[TwitterClient] Failed to download image:",
            imageResponse.status,
          );
          const result = await this.client.v2.tweet(text);
          return { id: result.data.id, text: result.data.text };
        }

        const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
        const contentType =
          imageResponse.headers.get("content-type") || "image/png";

        // Use v2 media upload API with OAuth 2.0
        const mediaId = await this.uploadMediaV2(imageBuffer, contentType);

        const result = await this.client.v2.tweet(text, {
          media: { media_ids: [mediaId] },
        });
        console.log("[TwitterClient] Tweet with image posted:", result.data.id);
        return { id: result.data.id, text: result.data.text };
      } else {
        const result = await this.client.v2.tweet(text);
        console.log("[TwitterClient] Tweet posted:", result.data.id);
        return { id: result.data.id, text: result.data.text };
      }
    } catch (tweetError: unknown) {
      console.error("[TwitterClient] Tweet failed:", tweetError);
      if (typeof tweetError === "object" && tweetError !== null) {
        const err = tweetError as Record<string, unknown>;
        console.error("[TwitterClient] Error details:", {
          code: err.code,
          data: err.data,
          errors: err.errors,
          rateLimit: err.rateLimit,
        });
      }
      throw tweetError;
    }
  }

  async retweet(tweetId: string): Promise<{ retweeted: boolean }> {
    const userId = await this.getMyUserId();
    const result = await this.client.v2.retweet(userId, tweetId);
    return { retweeted: result.data.retweeted };
  }

  async unretweet(tweetId: string): Promise<{ retweeted: boolean }> {
    const userId = await this.getMyUserId();
    const result = await this.client.v2.unretweet(userId, tweetId);
    return { retweeted: result.data.retweeted };
  }

  async follow(username: string): Promise<{ following: boolean }> {
    const userId = await this.getMyUserId();
    const targetUser = await this.client.v2.userByUsername(username);
    if (!targetUser.data) throw new Error("User not found");
    const result = await this.client.v2.follow(userId, targetUser.data.id);
    return { following: result.data.following };
  }

  async unfollow(username: string): Promise<{ following: boolean }> {
    const userId = await this.getMyUserId();
    const targetUser = await this.client.v2.userByUsername(username);
    if (!targetUser.data) throw new Error("User not found");
    const result = await this.client.v2.unfollow(userId, targetUser.data.id);
    return { following: result.data.following };
  }
}

export function createTwitterClient(accessToken: string) {
  return new TwitterClient(accessToken);
}
