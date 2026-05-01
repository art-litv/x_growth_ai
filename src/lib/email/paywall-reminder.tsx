import * as React from "react";

export type PaywallReminderVariant = "first" | "day-1" | "day-2";

interface PaywallReminderEmailProps {
  firstName: string;
  trialUrl: string;
  variant: PaywallReminderVariant;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const copy = {
  first: {
    title: "Start Your 3-day Free Trial",
    preview:
      "Your 3-day free trial includes limited access to everything Commeta offers.",
    button: "Start Free Trial →",
  },
  "day-1": {
    title: "Still Thinking About Commeta?",
    preview:
      "Growing on X without a daily system is inconsistent, slow, and very manual.",
    button: "Start Free Trial →",
  },
  "day-2": {
    title: "Your Account Is Ready. Your Audience Isn't.",
    preview:
      "Every day without a consistent engagement system is a day your X presence stays flat.",
    button: "Start Your Free Trial →",
  },
} satisfies Record<
  PaywallReminderVariant,
  { title: string; preview: string; button: string }
>;

export function PaywallReminderEmail({
  firstName,
  trialUrl,
  variant,
}: PaywallReminderEmailProps) {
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
                          You&apos;ve seen what Commeta does. Now see what it
                          does for your account exclusively.
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Your 3-day free trial includes limited access to
                          everything &ndash; Reply Guy, Content Machine, Style
                          Replication, and your complete engagement queue.
                        </p>
                        <p style={{ margin: 0 }}>
                          Three days is enough to see real movement on your X
                          metrics.
                        </p>
                      </>
                    ) : variant === "day-1" ? (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Growing on X without a daily system is like posting
                          into a void &ndash; inconsistent, slow, and very
                          manual.
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Commeta manages your daily reply queue, content
                          generation, and scheduling &ndash; so your audience
                          grows while you focus on work.
                        </p>
                        <p style={{ margin: 0 }}>
                          Your 3-day trial is one step away.
                        </p>
                      </>
                    ) : (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          You set up your Commeta account but haven&apos;t
                          started your trial yet. Meanwhile, every day without a
                          consistent engagement system is a day your X presence
                          stays flat.
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Accounts that run Commeta&apos;s Reply Guy and Content
                          Machine consistently see measurable impressions
                          growth within the first two weeks. Yours could be one
                          of them.
                        </p>
                        <p style={{ margin: 0 }}>
                          Don&rsquo;t miss an opportunity!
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
                            href={trialUrl}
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
