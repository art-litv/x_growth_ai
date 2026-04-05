export type GeneratedPost = {
  title: string;
  content: string;
};

const DASH_CHAR_REGEX = /[\u2012\u2013\u2014\u2015\u2212]/g;

export function normalizeGeneratedPostText(text: string): string {
  return text.replace(DASH_CHAR_REGEX, "-").trim();
}

export function sanitizeGeneratedPost(post: GeneratedPost): GeneratedPost {
  return {
    title: normalizeGeneratedPostText(post.title),
    content: normalizeGeneratedPostText(post.content),
  };
}

export function sanitizeGeneratedPosts(posts: GeneratedPost[]): GeneratedPost[] {
  return posts.map(sanitizeGeneratedPost);
}
