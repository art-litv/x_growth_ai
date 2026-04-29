import * as React from "react";

export type OnboardingReminderVariant = "first" | "follow-up";

interface OnboardingReminderEmailProps {
  firstName: string;
  setupUrl: string;
  blogUrl: string;
  variant: OnboardingReminderVariant;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const copy = {
  first: {
    title: "Your account is ready",
    preview:
      "Your account is ready. You're one step away from your first automated reply queue.",
    button: "Complete Setup \u2192",
  },
  "follow-up": {
    title: "Your Commeta Setup Is Waiting",
    preview: "Consistency is the single biggest factor in X growth.",
    button: "Finish Setup Now \u2192",
  },
} satisfies Record<
  OnboardingReminderVariant,
  { title: string; preview: string; button: string }
>;

export function OnboardingReminderEmail({
  firstName,
  setupUrl,
  blogUrl,
  variant,
}: OnboardingReminderEmailProps) {
  const content = copy[variant];

  return (
    <html>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: "#f0f2f5" }}>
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
          {content.preview}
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

                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "32px 24px 0 24px",
                      fontFamily: font,
                      fontSize: "20px",
                      fontWeight: 600,
                      color: "#111827",
                      lineHeight: "1.35",
                    }}
                  >
                    {content.title}
                  </td>
                </tr>

                <tr>
                  <td
                    style={{
                      padding: "24px 32px 0 32px",
                      fontFamily: font,
                      fontSize: "15px",
                      color: "#111827",
                      lineHeight: "1.65",
                    }}
                  >
                    <p style={{ margin: "0 0 18px 0" }}>Hi {firstName},</p>

                    {variant === "first" ? (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Your account is ready. You&apos;re one step away from
                          your first automated reply queue.
                        </p>
                        <p style={{ margin: "0 0 12px 0" }}>
                          Getting started takes under 5 minutes:
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          &rarr;&nbsp; Add your Twitter Lists
                          <br />
                          &rarr;&nbsp; Add your niche Communities
                          <br />
                          &rarr;&nbsp; Run your first reply queue
                        </p>
                        <p style={{ margin: 0 }}>
                          Commeta handles everything from there.
                        </p>
                      </>
                    ) : (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Consistency is the single biggest factor in X growth.
                          Every day without a system is a day your competitors
                          are showing up in conversations you&apos;re missing.
                        </p>
                        <p style={{ margin: 0 }}>
                          Finishing your Commeta setup takes 5 minutes. Your
                          first results show up within days.
                        </p>
                      </>
                    )}
                  </td>
                </tr>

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
                            href={setupUrl}
                            style={{
                              display: "inline-block",
                              padding: "14px 34px",
                              fontFamily: font,
                              fontSize: "15px",
                              fontWeight: 600,
                              color: "#ffffff",
                              textDecoration: "none",
                            }}
                          >
                            {content.button}
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {variant === "follow-up" ? (
                  <tr>
                    <td
                      align="center"
                      style={{
                        padding: "24px 32px 0 32px",
                        fontFamily: font,
                        fontSize: "13px",
                        color: "#6b7280",
                        lineHeight: "1.5",
                      }}
                    >
                      Need help? Visit our{" "}
                      <a
                        href={blogUrl}
                        style={{ color: "#3266e4", textDecoration: "none" }}
                      >
                        Blog
                      </a>{" "}
                      or reply to this email.
                    </td>
                  </tr>
                ) : null}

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
