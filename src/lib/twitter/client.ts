import { TwitterApi, TweetV2, UserV2 } from "twitter-api-v2";
import {
  createMockTweetResult,
  getMockFollowing,
  getMockSearchTweets,
  getMockTimelineTweets,
  isMockTwitterToken,
} from "@/lib/twitter/test-mode";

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
  private isMock: boolean;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
    this.isMock = isMockTwitterToken(accessToken);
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
    if (this.isMock) {
      return "mock-self-user";
    }
    if (this.userId) return this.userId;
    const me = await this.client.v2.me();
    this.userId = me.data.id;
    return this.userId;
  }

  async searchTweets(query: string, limit = 20): Promise<TwitterPost[]> {
    if (this.isMock) {
      return getMockSearchTweets(query, limit).map((tweet) => ({
        id: tweet.id,
        text: tweet.text,
        createdAt: tweet.createdAt,
        likeCount: tweet.likeCount,
        retweetCount: tweet.retweetCount,
        replyCount: tweet.replyCount,
        viewCount: tweet.viewCount,
        author: {
          id: tweet.author.id,
          userName: tweet.author.userName,
          name: tweet.author.name,
          profilePicture: tweet.author.profilePicture,
          description: tweet.author.description,
          followersCount: tweet.author.followers,
          followingCount: tweet.author.following,
        },
      }));
    }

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

  async getCommunityTrendingPosts(
    communityName: string,
    limit = 20,
  ): Promise<TwitterPost[]> {
    // Twitter API v2 doesn't support community: operator
    // Instead, search for popular posts related to the community's topic/name
    try {
      // Clean up community name for search (remove special chars, use as keywords)
      const searchTerms = communityName
        .replace(/[^\w\s]/g, " ")
        .split(/\s+/)
        .filter((term) => term.length > 2)
        .slice(0, 3)
        .join(" ");

      console.log(
        `[TwitterClient] Searching for community posts with terms: "${searchTerms}"`,
      );

      const result = await this.client.v2.search(
        `${searchTerms} min_faves:100 -is:retweet -is:reply lang:en`,
        {
          max_results: Math.min(limit, 100),
          "tweet.fields": ["created_at", "public_metrics", "author_id"],
          "user.fields": ["profile_image_url", "description", "public_metrics"],
          expansions: ["author_id"],
          sort_order: "relevancy",
        },
      );

      const users = new Map(result.includes?.users?.map((u) => [u.id, u]));
      const posts =
        result.data?.data?.map((tweet) =>
          mapTweetV2ToTwitterPost(tweet, users.get(tweet.author_id || "")),
        ) || [];

      console.log(
        `[TwitterClient] Found ${posts.length} posts for community "${communityName}"`,
      );
      return posts;
    } catch (error) {
      console.error(
        `[TwitterClient] Failed to fetch community trending posts for ${communityName}:`,
        error,
      );
      return [];
    }
  }

  async getUserTimeline(username: string, limit = 10): Promise<TwitterPost[]> {
    if (this.isMock) {
      return getMockTimelineTweets(username, limit).map((tweet) => ({
        id: tweet.id,
        text: tweet.text,
        createdAt: tweet.createdAt,
        likeCount: tweet.likeCount,
        retweetCount: tweet.retweetCount,
        replyCount: tweet.replyCount,
        viewCount: tweet.viewCount,
        author: {
          id: tweet.author.id,
          userName: tweet.author.userName,
          name: tweet.author.name,
          profilePicture: tweet.author.profilePicture,
          description: tweet.author.description,
          followersCount: tweet.author.followers,
          followingCount: tweet.author.following,
        },
      }));
    }

    // Use twitterapi.io endpoint for fetching user tweets
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      console.error("[TwitterClient] TWITTER_API_KEY not configured");
      return [];
    }

    try {
      const url = new URL("https://api.twitterapi.io/twitter/user/last_tweets");
      url.searchParams.append("userName", username);

      console.log(`[TwitterClient] Fetching timeline for @${username}`);

      const response = await fetch(url.toString(), {
        headers: {
          "X-API-Key": apiKey,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        console.error(
          `[TwitterClient] Failed to fetch timeline for @${username}:`,
          response.status,
        );
        return [];
      }

      const data = await response.json();

      // API returns { status, data: { tweets: [...] } }
      const tweets = data.data?.tweets || data.tweets || [];

      if (tweets.length === 0) {
        console.log(
          `[TwitterClient] No tweets found for @${username}. Response:`,
          JSON.stringify(data).slice(0, 300),
        );
        return [];
      }

      console.log(
        `[TwitterClient] Got ${tweets.length} tweets for @${username}`,
      );

      // Map twitterapi.io response to TwitterPost format
      const posts: TwitterPost[] = tweets.slice(0, limit).map(
        (tweet: {
          id: string;
          text: string;
          createdAt: string;
          likeCount?: number;
          retweetCount?: number;
          replyCount?: number;
          viewCount?: number;
          author?: {
            id: string;
            userName: string;
            name: string;
            profilePicture?: string;
            description?: string;
            followers?: number;
            following?: number;
          };
        }) => ({
          id: tweet.id,
          text: tweet.text,
          createdAt: tweet.createdAt,
          likeCount: tweet.likeCount || 0,
          retweetCount: tweet.retweetCount || 0,
          replyCount: tweet.replyCount || 0,
          viewCount: tweet.viewCount || 0,
          author: tweet.author
            ? {
                id: tweet.author.id,
                userName: tweet.author.userName,
                name: tweet.author.name,
                profilePicture: tweet.author.profilePicture || "",
                description: tweet.author.description,
                followersCount: tweet.author.followers || 0,
                followingCount: tweet.author.following || 0,
              }
            : {
                id: "",
                userName: username,
                name: username,
                profilePicture: "",
                followersCount: 0,
                followingCount: 0,
              },
        }),
      );

      return posts;
    } catch (error) {
      console.error(
        `[TwitterClient] Error fetching timeline for @${username}:`,
        error,
      );
      return [];
    }
  }

  async getFollowing(username: string): Promise<TwitterUser[]> {
    if (this.isMock) {
      return getMockFollowing({
        id: `mock-${username}`,
        email: `${username}@example.com`,
        full_name: username,
        is_test_user: true,
        twitter_username: username,
        twitter_name: username,
        twitter_id: `mock-${username}`,
        onboarding_completed: true,
      }).map((user) => ({
        id: user.id,
        userName: user.username,
        name: user.name,
        profilePicture: user.avatar,
        description: user.description,
        followersCount: user.followers_count,
        followingCount: 100,
      }));
    }

    const user = await this.client.v2.userByUsername(username);
    if (!user.data) return [];

    const following = await this.client.v2.following(user.data.id, {
      "user.fields": ["profile_image_url", "description", "public_metrics"],
    });

    return following.data?.map(mapUserV2ToTwitterUser) || [];
  }

  async getUserByUsername(username: string): Promise<TwitterUser> {
    if (this.isMock) {
      return {
        id: `mock-${username}`,
        userName: username,
        name: username.replace(/_/g, " "),
        profilePicture: "",
        description: `Mock X user for ${username}`,
        followersCount: 4200,
        followingCount: 128,
      };
    }

    const user = await this.client.v2.userByUsername(username, {
      "user.fields": ["profile_image_url", "description", "public_metrics"],
    });
    if (!user.data) throw new Error("User not found");
    return mapUserV2ToTwitterUser(user.data);
  }

  async likeTweet(tweetId: string): Promise<{ liked: boolean }> {
    if (this.isMock) {
      return { liked: true };
    }
    const userId = await this.getMyUserId();
    const result = await this.client.v2.like(userId, tweetId);
    return { liked: result.data.liked };
  }

  async unlikeTweet(tweetId: string): Promise<{ liked: boolean }> {
    if (this.isMock) {
      return { liked: false };
    }
    const userId = await this.getMyUserId();
    const result = await this.client.v2.unlike(userId, tweetId);
    return { liked: result.data.liked };
  }

  async replyToTweet(
    tweetId: string,
    text: string,
  ): Promise<{ id: string; text: string }> {
    if (this.isMock) {
      return createMockTweetResult(text, `${tweetId}:${text}`);
    }
    const result = await this.client.v2.reply(text, tweetId);
    return { id: result.data.id, text: result.data.text };
  }

  async postTweet(
    text: string,
    imageUrl?: string,
  ): Promise<{ id: string; text: string }> {
    if (this.isMock) {
      return createMockTweetResult(text, `${text}:${imageUrl || "no-image"}`);
    }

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
    if (this.isMock) {
      return { retweeted: true };
    }
    const userId = await this.getMyUserId();
    const result = await this.client.v2.retweet(userId, tweetId);
    return { retweeted: result.data.retweeted };
  }

  async unretweet(tweetId: string): Promise<{ retweeted: boolean }> {
    if (this.isMock) {
      return { retweeted: false };
    }
    const userId = await this.getMyUserId();
    const result = await this.client.v2.unretweet(userId, tweetId);
    return { retweeted: result.data.retweeted };
  }

  async follow(username: string): Promise<{ following: boolean }> {
    if (this.isMock) {
      return { following: true };
    }
    const userId = await this.getMyUserId();
    const targetUser = await this.client.v2.userByUsername(username);
    if (!targetUser.data) throw new Error("User not found");
    const result = await this.client.v2.follow(userId, targetUser.data.id);
    return { following: result.data.following };
  }

  async unfollow(username: string): Promise<{ following: boolean }> {
    if (this.isMock) {
      return { following: false };
    }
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
