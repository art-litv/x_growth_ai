const TWITTER_API_BASE = "https://api.twitterapi.io";

interface TwitterUser {
  id: string;
  userName: string;
  name: string;
  profilePicture: string;
  description?: string;
  followersCount: number;
  followingCount: number;
}

interface TwitterPost {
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

interface SearchResponse {
  tweets: TwitterPost[];
  cursor?: string;
}

interface FollowingResponse {
  users: TwitterUser[];
  cursor?: string;
}

export class TwitterClient {
  private apiKey: string;
  private loginCookies?: string;

  constructor(apiKey: string, loginCookies?: string) {
    this.apiKey = apiKey;
    this.loginCookies = loginCookies;
  }

  private async request<T>(
    endpoint: string,
    params?: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${TWITTER_API_BASE}${endpoint}`);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": this.apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Twitter API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  private async postRequest<T>(
    endpoint: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    const url = `${TWITTER_API_BASE}${endpoint}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "X-API-Key": this.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Twitter API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async searchTweets(query: string, limit = 20): Promise<TwitterPost[]> {
    const response = await this.request<SearchResponse>(
      "/twitter/tweet/advanced_search",
      {
        query,
        queryType: "Latest",
        cursor: "",
      },
    );
    return response.tweets?.slice(0, limit) || [];
  }

  async getTrendingByKeyword(
    keyword: string,
    limit = 10,
  ): Promise<TwitterPost[]> {
    const response = await this.request<SearchResponse>(
      "/twitter/tweet/advanced_search",
      {
        query: `${keyword} min_faves:100`,
        queryType: "Top",
        cursor: "",
      },
    );
    return response.tweets?.slice(0, limit) || [];
  }

  async getUserTimeline(username: string, limit = 10): Promise<TwitterPost[]> {
    const response = await this.request<{ tweets: TwitterPost[] }>(
      "/twitter/user/last_tweets",
      {
        userName: username,
        cursor: "",
      },
    );
    return response.tweets?.slice(0, limit) || [];
  }

  async getFollowing(username: string): Promise<TwitterUser[]> {
    const response = await this.request<FollowingResponse>(
      "/twitter/user/followings",
      {
        userName: username,
        cursor: "",
      },
    );
    return response.users || [];
  }

  async getUserByUsername(username: string): Promise<TwitterUser> {
    const response = await this.request<TwitterUser>("/twitter/user/info", {
      userName: username,
    });
    return response;
  }

  async likeTweet(
    tweetId: string,
  ): Promise<{ status: string; intentUrl: string }> {
    // Disabled - return intent URL instead
    const intentUrl = `https://twitter.com/intent/like?tweet_id=${tweetId}`;
    return { status: "disabled", intentUrl };
  }

  async unlikeTweet(
    tweetId: string,
  ): Promise<{ status: string; intentUrl: string }> {
    // Disabled - return intent URL instead
    const intentUrl = `https://twitter.com/intent/like?tweet_id=${tweetId}`;
    return { status: "disabled", intentUrl };
  }

  async replyToTweet(
    tweetId: string,
    text: string,
  ): Promise<{ status: string; intentUrl: string }> {
    // Disabled - return intent URL instead
    const encodedText = encodeURIComponent(text);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}&in_reply_to=${tweetId}`;
    return { status: "disabled", intentUrl };
  }

  async postTweet(
    text: string,
  ): Promise<{ status: string; intentUrl: string }> {
    // Disabled - return intent URL instead
    const encodedText = encodeURIComponent(text);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    return { status: "disabled", intentUrl };
  }
}

export function createTwitterClient(apiKey: string, loginCookies?: string) {
  return new TwitterClient(apiKey, loginCookies);
}
