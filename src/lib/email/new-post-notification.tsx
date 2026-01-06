import * as React from "react";

interface NewPostNotificationProps {
  authorUsername: string;
  authorDisplayName: string | null;
  postContent: string;
  postUrl: string;
  replyUrl: string;
}

export function NewPostNotificationEmail({
  authorUsername,
  authorDisplayName,
  postContent,
  postUrl,
  replyUrl,
}: NewPostNotificationProps) {
  const truncatedContent =
    postContent.length > 280 ? postContent.slice(0, 280) + "..." : postContent;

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
          {/* Header */}
          <div
            style={{
              backgroundColor: "#3266e4",
              padding: "24px",
              textAlign: "center" as const,
            }}
          >
            <h1
              style={{
                color: "#ffffff",
                margin: 0,
                fontSize: "24px",
                fontWeight: 600,
              }}
            >
              New Post to Reply
            </h1>
          </div>

          {/* Content */}
          <div style={{ padding: "32px 24px" }}>
            <p
              style={{
                color: "#666666",
                fontSize: "16px",
                lineHeight: "1.5",
                margin: "0 0 24px 0",
              }}
            >
              A new post matching your interests has been found!
            </p>

            {/* Post Card */}
            <div
              style={{
                backgroundColor: "#f9fafb",
                borderRadius: "8px",
                padding: "20px",
                marginBottom: "24px",
                border: "1px solid #e5e7eb",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <span
                  style={{
                    fontWeight: 600,
                    color: "#111827",
                    fontSize: "15px",
                  }}
                >
                  {authorDisplayName || authorUsername}
                </span>
                <span
                  style={{
                    color: "#6b7280",
                    fontSize: "14px",
                    marginLeft: "8px",
                  }}
                >
                  @{authorUsername}
                </span>
              </div>
              <p
                style={{
                  color: "#374151",
                  fontSize: "15px",
                  lineHeight: "1.6",
                  margin: 0,
                  whiteSpace: "pre-wrap" as const,
                }}
              >
                {truncatedContent}
              </p>
            </div>

            {/* CTA Button */}
            <div style={{ textAlign: "center" as const }}>
              <a
                href={replyUrl}
                style={{
                  display: "inline-block",
                  backgroundColor: "#3266e4",
                  color: "#ffffff",
                  padding: "14px 32px",
                  borderRadius: "8px",
                  textDecoration: "none",
                  fontWeight: 600,
                  fontSize: "16px",
                }}
              >
                Reply to Post
              </a>
            </div>

            <p
              style={{
                color: "#9ca3af",
                fontSize: "13px",
                textAlign: "center" as const,
                marginTop: "24px",
              }}
            >
              Or{" "}
              <a
                href={postUrl}
                style={{ color: "#3266e4", textDecoration: "underline" }}
              >
                view on Twitter
              </a>
            </p>
          </div>

          {/* Footer */}
          <div
            style={{
              backgroundColor: "#f9fafb",
              padding: "16px 24px",
              textAlign: "center" as const,
              borderTop: "1px solid #e5e7eb",
            }}
          >
            <p
              style={{
                color: "#9ca3af",
                fontSize: "12px",
                margin: 0,
              }}
            >
              X Growth AI • Grow your Twitter presence
            </p>
          </div>
        </div>
      </body>
    </html>
  );
}
