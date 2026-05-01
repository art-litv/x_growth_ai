import * as React from "react";

export type CancellationOfferVariant = "initial" | "followup";

interface CancellationOfferEmailProps {
  firstName: string;
  reactivateUrl: string;
  variant: CancellationOfferVariant;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const copy = {
  initial: {
    title: "One-Month 30% Discount Before You Go",
    preview:
      "Your Commeta subscription has been cancelled. Come back now and get 30% off your next month.",
    button: "Claim 30% Off →",
  },
  followup: {
    title: "Your Exclusive Offer Expires Soon",
    preview:
      "Last reminder: your 30% discount offer expires in 48 hours. Reactivate in 30 seconds.",
    button: "Reactivate with 30% Off →",
  },
} satisfies Record<
  CancellationOfferVariant,
  { title: string; preview: string; button: string }
>;

export function CancellationOfferEmail({
  firstName,
  reactivateUrl,
  variant,
}: CancellationOfferEmailProps) {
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

                    {variant === "initial" ? (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Your Commeta subscription has been cancelled. Your
                          account stays active until the end of your billing
                          period.
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          We&apos;d hate to lose you &ndash; so here&apos;s a
                          one-time offer: come back now and get 30% off your
                          next month. No conditions, no commitments beyond that.
                        </p>
                        <p style={{ margin: 0 }}>
                          If there was something specific that didn&apos;t work
                          for you, reply here and we&apos;ll do our best to fix
                          it before you decide.
                        </p>
                      </>
                    ) : (
                      <>
                        <p style={{ margin: "0 0 18px 0" }}>
                          This is your last reminder &ndash; your 30% discount
                          offer expires in 48 hours.
                        </p>
                        <p style={{ margin: "0 0 18px 0" }}>
                          Your previous settings, lists, and content rubrics are
                          still saved. Reactivating takes 30 seconds and your
                          first month comes with a discount.
                        </p>
                        <p style={{ margin: 0 }}>
                          If the timing wasn&apos;t right before, now is a
                          lower-risk moment to give it another run.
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
                            href={reactivateUrl}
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
