import * as React from "react";

interface NewPostsAvailableProps {
  postCount: number;
  repliesUrl: string;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function NewPostsAvailableEmail({
  postCount,
  repliesUrl,
}: NewPostsAvailableProps) {
  const previewText =
    postCount === 1
      ? "1 new post is ready to help you make progress on today's goals"
      : `${postCount} new posts are ready to help you make progress on today's goals`;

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
                      src="https://dashboard.commeta.app/logo_email.png"
                      alt="Commeta"
                      width={160}
                      height={41}
                      style={{
                        display: "block",
                        width: "160px",
                        height: "41px",
                      }}
                    />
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
                    Stay on track today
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
                    {postCount === 1
                      ? "You have 1 new post ready to review. Jump in now to keep moving toward today's engagement goals on X."
                      : `You have ${postCount} new posts ready to review. Jump in now to keep moving toward today's engagement goals on X.`}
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
                            href={repliesUrl}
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
                            Engage with New Posts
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
