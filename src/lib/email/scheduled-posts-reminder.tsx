import * as React from "react";

interface ScheduledPostsReminderProps {
  postCount: number;
  categoriesUrl: string;
  isEvening?: boolean;
}

export function ScheduledPostsReminderEmail({
  postCount,
  categoriesUrl,
  isEvening = false,
}: ScheduledPostsReminderProps) {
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
          {/* Header with Commeta branding */}
          <div
            style={{
              backgroundColor: isEvening ? "#f59e0b" : "#3266e4",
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

          {/* Main content */}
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
              {isEvening
                ? "⏰ Don't Forget to Publish!"
                : "📅 Posts Scheduled for Today"}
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
              {isEvening
                ? postCount === 1
                  ? "You have 1 post scheduled for today that hasn't been published yet!"
                  : `You have ${postCount} posts scheduled for today that haven't been published yet!`
                : postCount === 1
                  ? "You have 1 post scheduled to publish today!"
                  : `You have ${postCount} posts scheduled to publish today!`}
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
              {isEvening
                ? "The day is almost over. Don't miss your posting schedule - publish now to stay consistent!"
                : "Start your day by reviewing and publishing your scheduled content to maintain your posting streak."}
            </p>

            {/* CTA Button */}
            <div style={{ textAlign: "center" as const }}>
              <a
                href={categoriesUrl}
                style={{
                  display: "inline-block",
                  backgroundColor: isEvening ? "#f59e0b" : "#3266e4",
                  color: "#ffffff",
                  padding: "14px 32px",
                  borderRadius: "8px",
                  textDecoration: "none",
                  fontWeight: "600",
                  fontSize: "16px",
                }}
              >
                View & Publish Posts →
              </a>
            </div>
          </div>

          {/* Tips section */}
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
              💡 {isEvening ? "Quick Reminder:" : "Tips for Today:"}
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
              {isEvening ? (
                <>
                  <li>Consistency is key for growing your audience</li>
                  <li>Publishing at the end of day still counts!</li>
                  <li>Set a daily reminder to stay on track</li>
                </>
              ) : (
                <>
                  <li>Review your posts before publishing</li>
                  <li>Best engagement times are usually morning and evening</li>
                  <li>Stay consistent with your posting schedule</li>
                </>
              )}
            </ul>
          </div>

          {/* Footer */}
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
              • Your AI-powered X growth assistant
            </p>
          </div>
        </div>
      </body>
    </html>
  );
}
