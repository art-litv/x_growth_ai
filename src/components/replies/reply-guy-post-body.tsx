"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  isDirectPlayableVideoUrl,
  isVideoMediaUrl,
  type ReplyGuyMediaItem,
} from "@/lib/twitter/post-media";

const TCO_LINK_REGEX = /https?:\/\/t\.co\/\S+/g;
const HASHTAG_REGEX = /(#\w+)/g;
const COLLAPSED_CHAR_LIMIT = 280;

interface ReplyGuyPostBodyProps {
  content: string;
  media?: ReplyGuyMediaItem[] | null;
  mediaUrls?: string[] | null;
  tweetId: string;
  isQuoteReply?: boolean | null;
  textClassName?: string;
  mediaClassName?: string;
  compact?: boolean;
}

function normalizePostContent(content: string): string {
  return content.replace(TCO_LINK_REGEX, "").trim();
}

function highlightHashtags(content: string) {
  return content.split(HASHTAG_REGEX).map((part, index) =>
    part.startsWith("#") ? (
      <span key={index} className="text-primary">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function looksTruncated(content: string): boolean {
  return /(?:\.{3}|…)\s*$/.test(content);
}

export function ReplyGuyPostBody({
  content,
  media,
  mediaUrls,
  tweetId,
  isQuoteReply = false,
  textClassName = "text-md whitespace-pre-wrap",
  mediaClassName = "rounded-lg max-h-50 w-full object-cover",
  compact = false,
}: ReplyGuyPostBodyProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const normalizedContent = normalizePostContent(content);
  const shouldCollapse = normalizedContent.length > COLLAPSED_CHAR_LIMIT;
  const visibleContent =
    shouldCollapse && !isExpanded
      ? `${normalizedContent.slice(0, COLLAPSED_CHAR_LIMIT).trimEnd()}…`
      : normalizedContent;

  const attachments = useMemo<ReplyGuyMediaItem[]>(() => {
    if (media?.length) {
      return media.filter(
        (item): item is ReplyGuyMediaItem =>
          typeof item?.url === "string" &&
          item.url.length > 0 &&
          (item.type === "image" || item.type === "video"),
      );
    }

    return (mediaUrls || []).filter(Boolean).map((url) => ({
      url,
      type: isVideoMediaUrl(url) ? "video" : "image",
    }));
  }, [media, mediaUrls]);

  const mediaNeedingEmbedFallback = attachments.some(
    (item) => item.type === "video" && !isDirectPlayableVideoUrl(item.url),
  );
  const playableAttachments = attachments.filter(
    (item) => item.type !== "video" || isDirectPlayableVideoUrl(item.url),
  );
  const shouldShowEmbed = tweetId
    ? (shouldCollapse && isExpanded && looksTruncated(normalizedContent)) ||
      mediaNeedingEmbedFallback
    : false;

  return (
    <div className="space-y-3">
      {isQuoteReply ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 dark:border-sky-900/60 dark:bg-sky-950/30">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-700 dark:text-sky-300">
            Quote Reply
          </p>
          <p className="mt-1 text-sm text-sky-950 dark:text-sky-100">
            This post quotes another X post. Replying here responds to the quote
            post, not the original one.
          </p>
        </div>
      ) : null}

      {normalizedContent ? (
        <div>
          <p className={textClassName}>{highlightHashtags(visibleContent)}</p>
          {shouldCollapse ? (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 mt-2"
              onClick={() => setIsExpanded((current) => !current)}
            >
              {isExpanded ? "Show less" : "Show more"}
            </Button>
          ) : null}
        </div>
      ) : null}

      {playableAttachments.length > 0 ? (
        <div className="grid gap-2">
          {playableAttachments.map((attachment, index) =>
            attachment.type === "video" ? (
              <video
                key={`${attachment.url}-${index}`}
                src={attachment.url}
                className={mediaClassName}
                controls
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
              />
            ) : (
              <img
                key={`${attachment.url}-${index}`}
                src={attachment.url}
                alt={`Post media ${index + 1}`}
                className={mediaClassName}
              />
            ),
          )}
        </div>
      ) : null}

      {shouldShowEmbed ? (
        <div className="overflow-hidden rounded-xl border bg-background">
          <iframe
            title="Original X post"
            src={`https://platform.twitter.com/embed/Tweet.html?id=${tweetId}&dnt=true`}
            className={compact ? "h-[420px] w-full" : "h-[520px] w-full"}
            loading="lazy"
          />
        </div>
      ) : null}
    </div>
  );
}
