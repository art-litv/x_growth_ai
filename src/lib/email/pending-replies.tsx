import * as React from "react";

interface PendingRepliesProps {
  replyCount: number;
  publishedUrl: string;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function PendingRepliesEmail({
  replyCount,
  publishedUrl,
}: PendingRepliesProps) {
  const previewText =
    replyCount === 1
      ? "You have 1 unanswered reply on your posts"
      : `You have ${replyCount} unanswered replies on your posts`;

  return (
    <html>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: "#f0f2f5" }}>
        {/* Hidden preheader text for email preview */}
        <div
          style={{
            display: "none",
            fontSize: "1px",
            color: "#f0f2f5",
            lineHeight: "1px",
            maxHeight: 0,
            maxWidth: 0,
            opacity: 0,
            overflow: "hidden",
          }}
        >
          {previewText}
        </div>
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: "#f0f2f5" }}
        >
          <tr>
            <td align="center" style={{ padding: "40px 16px" }}>
              <table
                role="presentation"
                width={520}
                cellPadding={0}
                cellSpacing={0}
                style={{
                  maxWidth: "520px",
                  width: "100%",
                  backgroundColor: "#ffffff",
                  borderRadius: "16px",
                  overflow: "hidden",
                }}
              >
                {/* Logo */}
                <tr>
                  <td align="center" style={{ padding: "40px 24px 0 24px" }}>
                    <img
                      src={`${process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app"}/logo_icon.svg`}
                      alt="Commeta"
                      width={44}
                      height={44}
                      style={{
                        display: "block",
                        width: "44px",
                        height: "44px",
                      }}
                    />
                  </td>
                </tr>

                {/* Brand name */}
                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "12px 24px 0 24px",
                      fontFamily: font,
                      fontSize: "22px",
                      fontWeight: 700,
                      color: "#1a1a1a",
                      letterSpacing: "-0.3px",
                    }}
                  >
                    Commeta
                  </td>
                </tr>

                {/* Heading */}
                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "32px 24px 0 24px",
                      fontFamily: font,
                      fontSize: "20px",
                      fontWeight: 600,
                      color: "#1a1a1a",
                    }}
                  >
                    You have pending replies
                  </td>
                </tr>

                {/* Body text */}
                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "12px 32px 0 32px",
                      fontFamily: font,
                      fontSize: "15px",
                      color: "#6b7280",
                      lineHeight: "1.6",
                    }}
                  >
                    {replyCount === 1
                      ? "You have 1 unanswered reply on your posts. Respond to keep conversations going and grow your presence on X."
                      : `You have ${replyCount} unanswered replies on your posts. Respond to keep conversations going and grow your presence on X.`}
                  </td>
                </tr>

                {/* CTA Button */}
                <tr>
                  <td align="center" style={{ padding: "28px 24px 0 24px" }}>
                    <table role="presentation" cellPadding={0} cellSpacing={0}>
                      <tr>
                        <td
                          align="center"
                          style={{
                            backgroundColor: "#3266e4",
                            borderRadius: "10px",
                          }}
                        >
                          <a
                            href={publishedUrl}
                            style={{
                              display: "inline-block",
                              padding: "14px 36px",
                              fontFamily: font,
                              fontSize: "15px",
                              fontWeight: 600,
                              color: "#ffffff",
                              textDecoration: "none",
                            }}
                          >
                            View &amp; Respond
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* Divider */}
                <tr>
                  <td style={{ padding: "32px 24px 0 24px" }}>
                    <table
                      role="presentation"
                      width="100%"
                      cellPadding={0}
                      cellSpacing={0}
                    >
                      <tr>
                        <td
                          style={{
                            borderTop: "1px solid #e5e7eb",
                            fontSize: 0,
                            lineHeight: 0,
                          }}
                        >
                          &nbsp;
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* Footer */}
                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "20px 24px 32px 24px",
                      fontFamily: font,
                      fontSize: "12px",
                      color: "#9ca3af",
                      lineHeight: "1.5",
                    }}
                  >
                    &copy; Commeta &bull; AI-powered X growth
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  );
}
