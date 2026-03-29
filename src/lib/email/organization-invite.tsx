import * as React from "react";

interface OrganizationInviteEmailProps {
  acceptUrl: string;
  invitedByEmail: string | null;
  invitedEmail: string;
  roleLabel: string;
  roleDescription: string;
}

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function OrganizationInviteEmail({
  acceptUrl,
  invitedByEmail,
  invitedEmail,
  roleLabel,
  roleDescription,
}: OrganizationInviteEmailProps) {
  const previewText = `${
    invitedByEmail ? `${invitedByEmail} invited you` : "You were invited"
  } to join a shared Commeta workspace as ${roleLabel}.`;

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
                      color: "#1a1a1a",
                    }}
                  >
                    You&apos;re invited to join a workspace
                  </td>
                </tr>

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
                    {invitedByEmail ? (
                      <>
                        <strong style={{ color: "#111827" }}>
                          {invitedByEmail}
                        </strong>{" "}
                        invited you to join a shared Commeta workspace.
                      </>
                    ) : (
                      "You were invited to join a shared Commeta workspace."
                    )}
                  </td>
                </tr>

                <tr>
                  <td style={{ padding: "20px 24px 0 24px" }}>
                    <table
                      role="presentation"
                      width="100%"
                      cellPadding={0}
                      cellSpacing={0}
                      style={{
                        backgroundColor: "#f9fafb",
                        borderRadius: "12px",
                        border: "1px solid #e5e7eb",
                      }}
                    >
                      <tr>
                        <td style={{ padding: "16px 20px" }}>
                          <p
                            style={{
                              margin: "0 0 8px 0",
                              fontFamily: font,
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "#6b7280",
                              letterSpacing: "0.08em",
                              textTransform: "uppercase",
                            }}
                          >
                            Access Role
                          </p>
                          <p
                            style={{
                              margin: "0 0 8px 0",
                              fontFamily: font,
                              fontSize: "18px",
                              fontWeight: 600,
                              color: "#111827",
                            }}
                          >
                            {roleLabel}
                          </p>
                          <p
                            style={{
                              margin: 0,
                              fontFamily: font,
                              fontSize: "14px",
                              color: "#4b5563",
                              lineHeight: "1.6",
                            }}
                          >
                            {roleDescription}
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <tr>
                  <td
                    align="center"
                    style={{
                      padding: "16px 32px 0 32px",
                      fontFamily: font,
                      fontSize: "14px",
                      color: "#6b7280",
                      lineHeight: "1.6",
                    }}
                  >
                    Accept this invite using{" "}
                    <strong style={{ color: "#111827" }}>{invitedEmail}</strong>.
                    You&apos;ll be able to create a password or continue with
                    Google, then go straight into the shared dashboard.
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
                            href={acceptUrl}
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
                            Accept Invite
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
