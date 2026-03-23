export type ReplyGuyMediaItem = {
  url: string;
  type: "image" | "video";
};

const VIDEO_URL_REGEX = /\.(mp4|webm|mov|m3u8)(?:$|\?)/i;
const DIRECT_VIDEO_URL_REGEX = /\.(mp4|webm|mov)(?:$|\?)/i;
const IMAGE_URL_REGEX = /\.(avif|gif|jpe?g|png|svg|webp)(?:$|\?)/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractTweetText(tweet: any): string {
  return (
    tweet?.note_tweet?.note_tweet_results?.result?.text ||
    tweet?.note_tweet?.text ||
    tweet?.extended_tweet?.full_text ||
    tweet?.full_text ||
    tweet?.text ||
    ""
  );
}

export function isVideoMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname.includes("video.twimg.com") ||
      parsed.hostname.includes("amplify.twimg.com")
    ) {
      return true;
    }
  } catch {
    // Fall through to regex checks for relative or malformed URLs.
  }

  return VIDEO_URL_REGEX.test(url);
}

export function isDirectPlayableVideoUrl(url: string): boolean {
  return DIRECT_VIDEO_URL_REGEX.test(url);
}

function isImageMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("pbs.twimg.com")) {
      return true;
    }
  } catch {
    // Fall through to regex checks for relative or malformed URLs.
  }

  return IMAGE_URL_REGEX.test(url);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getBestVideoUrl(media: any): string | null {
  const variants = [
    ...(Array.isArray(media?.video_info?.variants) ? media.video_info.variants : []),
    ...(Array.isArray(media?.variants) ? media.variants : []),
    ...(Array.isArray(media?.video?.variants) ? media.video.variants : []),
  ]
    .map((variant) => ({
      url: variant?.url || variant?.src || "",
      bitrate:
        typeof variant?.bitrate === "number" ? variant.bitrate : Number.NEGATIVE_INFINITY,
      contentType:
        variant?.content_type || variant?.mime_type || variant?.type || "",
    }))
    .filter((variant) => {
      if (!variant.url) return false;
      if (variant.contentType.startsWith("video/")) return true;
      return isVideoMediaUrl(variant.url);
    })
    .sort((a, b) => {
      const aDirect = isDirectPlayableVideoUrl(a.url) ? 1 : 0;
      const bDirect = isDirectPlayableVideoUrl(b.url) ? 1 : 0;
      if (aDirect !== bDirect) return bDirect - aDirect;
      return b.bitrate - a.bitrate;
    });

  return variants[0]?.url || null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getBestImageUrl(media: any): string | null {
  const candidates = [
    media?.media_url_https,
    media?.media_url,
    media?.image?.url,
    media?.preview_image_url,
    media?.preview_image?.url,
    media?.url,
  ].filter((candidate): candidate is string => typeof candidate === "string" && candidate.length > 0);

  return candidates.find((candidate) => isImageMediaUrl(candidate)) || candidates[0] || null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractPostMedia(tweet: any): ReplyGuyMediaItem[] | null {
  const mediaItems: ReplyGuyMediaItem[] = [];
  const seenUrls = new Set<string>();
  const mediaSources = [
    tweet?.media,
    tweet?.extendedEntities?.media,
    tweet?.entities?.media,
    tweet?.extended_entities?.media,
  ];

  for (const mediaArray of mediaSources) {
    if (!Array.isArray(mediaArray)) continue;

    for (const media of mediaArray) {
      const mediaTypeValue = String(media?.type || media?.media_type || "").toLowerCase();
      const isVideoMedia =
        mediaTypeValue === "video" ||
        mediaTypeValue === "animated_gif" ||
        !!media?.video_info ||
        Array.isArray(media?.variants) ||
        Array.isArray(media?.video?.variants);
      const url =
        isVideoMedia ? getBestVideoUrl(media) || getBestImageUrl(media) : getBestImageUrl(media);

      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      mediaItems.push({
        url,
        type: isVideoMedia && isVideoMediaUrl(url) ? "video" : "image",
      });
    }
  }

  return mediaItems.length > 0 ? mediaItems : null;
}

export function extractMediaUrls(
  mediaItems: ReplyGuyMediaItem[] | null,
): string[] | null {
  if (!mediaItems?.length) return null;
  return mediaItems.map((mediaItem) => mediaItem.url);
}
