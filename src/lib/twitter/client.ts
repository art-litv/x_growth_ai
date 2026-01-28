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
  private userId?: string;

  constructor(accessToken: string) {
    this.client = new TwitterApi(accessToken);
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
    let mediaId: string | undefined;

    if (imageUrl) {
      // Download image and upload to Twitter
      const imageResponse = await fetch(imageUrl);
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      mediaId = await this.client.v1.uploadMedia(imageBuffer, {
        mimeType: "image/png",
      });
    }

    const result = await this.client.v2.tweet(text, {
      media: mediaId ? { media_ids: [mediaId] } : undefined,
    });
    return { id: result.data.id, text: result.data.text };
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
