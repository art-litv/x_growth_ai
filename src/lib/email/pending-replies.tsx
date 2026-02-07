import * as React from "react";

interface PendingRepliesProps {
  replyCount: number;
  publishedUrl: string;
}

export function PendingRepliesEmail({
  replyCount,
  publishedUrl,
}: PendingRepliesProps) {
  return (
    <html>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          backgroundColor: "#f5f5f5",
          margin: 0,
          padding: "20px",
        }}
      >
        <div
          style={{
            maxWidth: "600px",
            margin: "0 auto",
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
          }}
        >
          <div
            style={{
              backgroundColor: "#3266e4",
              padding: "32px 24px",
              textAlign: "center" as const,
            }}
          >
            <img
              src="https://x-growth-ai.vercel.app/logo_full_dark.svg"
              alt="Commeta"
              width="160"
              height="41"
              style={{
                display: "block",
                margin: "0 auto",
                maxWidth: "160px",
                height: "auto",
              }}
            />
          </div>

          <div style={{ padding: "32px 24px" }}>
            <h1
              style={{
                fontSize: "24px",
                fontWeight: "600",
                color: "#1a1a1a",
                margin: "0 0 16px 0",
                textAlign: "center" as const,
              }}
            >
              You Have Pending Replies!
            </h1>

            <p
              style={{
                fontSize: "16px",
                color: "#4a4a4a",
                lineHeight: "1.6",
                margin: "0 0 24px 0",
                textAlign: "center" as const,
              }}
            >
              {replyCount === 1
                ? "You have 1 unanswered reply on your posts."
                : `You have ${replyCount} unanswered replies on your posts.`}
            </p>

            <p
              style={{
                fontSize: "16px",
                color: "#4a4a4a",
                lineHeight: "1.6",
                margin: "0 0 32px 0",
                textAlign: "center" as const,
              }}
            >
              Engaging with your community is key to growing your presence on X.
              Take a moment to respond to your followers!
            </p>

            <div style={{ textAlign: "center" as const }}>
              <a
                href={publishedUrl}
                style={{
                  display: "inline-block",
                  backgroundColor: "#3266e4",
                  color: "#ffffff",
                  padding: "14px 32px",
                  borderRadius: "8px",
                  textDecoration: "none",
                  fontWeight: "600",
                  fontSize: "16px",
                }}
              >
                View & Respond to Replies
              </a>
            </div>
          </div>

          <div
            style={{
              backgroundColor: "#f8f9fa",
              padding: "24px",
              borderTop: "1px solid #e5e5e5",
            }}
          >
            <p
              style={{
                fontSize: "14px",
                color: "#666666",
                margin: "0 0 12px 0",
                fontWeight: "600",
              }}
            >
              Tips for Better Engagement:
            </p>
            <ul
              style={{
                fontSize: "14px",
                color: "#666666",
                margin: "0",
                paddingLeft: "20px",
                lineHeight: "1.8",
              }}
            >
              <li>Respond promptly to build stronger connections</li>
              <li>Ask follow-up questions to keep conversations going</li>
              <li>Thank people for their thoughtful replies</li>
            </ul>
          </div>

          <div
            style={{
              padding: "20px 24px",
              textAlign: "center" as const,
              borderTop: "1px solid #e5e5e5",
            }}
          >
            <p
              style={{
                fontSize: "12px",
                color: "#999999",
                margin: "0",
              }}
            >
              Sent by{" "}
              <img
                src="https://x-growth-ai.vercel.app/logo_full.svg"
                alt="Commeta"
                width="72"
                height="18"
                style={{
                  display: "inline-block",
                  verticalAlign: "middle",
                  maxWidth: "72px",
                  height: "auto",
                }}
              />{" "}
              - Your AI-powered X growth assistant
            </p>
          </div>
        </div>
      </body>
    </html>
  );
}
