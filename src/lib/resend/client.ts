import { Resend } from "resend";
import { render } from "@react-email/components";
import { FeedbackSubmittedEmail } from "@/lib/email/feedback-submitted";
import { OrganizationInviteEmail } from "@/lib/email/organization-invite";

const resend = new Resend(process.env.RESEND_API_KEY);

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://acerous-murkily-skyler.ngrok-free.dev";

interface SendNewPostEmailParams {
  to: string;
  postId: string;
  postContent: string;
  authorUsername: string;
}

export async function sendNewPostEmail({
  to,
  postId,
  postContent,
  authorUsername,
}: SendNewPostEmailParams) {
  const postUrl = `${APP_URL}/replies/${postId}`;
  const truncatedContent =
    postContent.length > 100
      ? postContent.substring(0, 100) + "..."
      : postContent;

  try {
    await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to,
      subject: `New post from @${authorUsername} to engage with!`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #1a1a1a; margin-bottom: 20px;">🔔 New Post Alert</h2>
          
          <div style="background: #f5f5f5; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <p style="margin: 0 0 10px 0; font-weight: 600;">@${authorUsername}</p>
            <p style="margin: 0; color: #333;">${truncatedContent}</p>
          </div>
          
          <a href="${postUrl}" style="display: inline-block; background: #1d9bf0; color: white; padding: 12px 24px; border-radius: 25px; text-decoration: none; font-weight: 600;">
            View & Engage
          </a>
          
          <p style="color: #666; font-size: 14px; margin-top: 20px;">
            This link expires at the end of today (Kyiv time). React now to keep your streak!
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          
          <p style="color: #999; font-size: 12px;">
            You received this email because you have notifications enabled in Commeta.
          </p>
        </div>
      `,
      headers: {
        "X-Entity-Ref-ID": `Commeta-${Date.now()}`,
        "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
        "List-Id": "<notifications.Commeta.aisosupport.space>",
        Precedence: "bulk",
      },
    });
    return { success: true };
  } catch (error) {
    console.error("Failed to send email:", error);
    return { success: false, error };
  }
}

interface SendFeedbackNotificationParams {
  adminEmails: string[];
  type: "bug" | "feature" | "other";
  title: string;
  description: string | null;
  userName: string | null;
  userEmail: string;
  pageUrl: string | null;
}

interface SendOrganizationInviteEmailParams {
  to: string;
  inviteUrl: string;
  invitedByEmail: string | null;
  invitedEmail: string;
  roleLabel: string;
  roleDescription: string;
}

export async function sendFeedbackNotification({
  adminEmails,
  type,
  title,
  description,
  userName,
  userEmail,
  pageUrl,
}: SendFeedbackNotificationParams) {
  const feedbackUrl = `${APP_URL}/admin/feedback`;
  const typeLabels: Record<string, string> = {
    bug: "Bug Report",
    feature: "Feature Request",
    other: "Feedback",
  };
  const label = typeLabels[type] || "Feedback";

  try {
    await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to: adminEmails,
      subject: `[${label}] ${title}`,
      react: FeedbackSubmittedEmail({
        type,
        title,
        description,
        userName,
        userEmail,
        pageUrl,
        feedbackUrl,
      }),
    });
    return { success: true };
  } catch (error) {
    console.error("[feedback] Failed to send admin notification:", error);
    return { success: false, error };
  }
}

export async function sendOrganizationInviteEmail({
  to,
  inviteUrl,
  invitedByEmail,
  invitedEmail,
  roleLabel,
  roleDescription,
}: SendOrganizationInviteEmailParams) {
  try {
    const html = await render(
      OrganizationInviteEmail({
        acceptUrl: inviteUrl,
        invitedByEmail,
        invitedEmail,
        roleLabel,
        roleDescription,
      }),
    );

    await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to,
      subject: "You were invited to join a Commeta workspace",
      html,
    });
    return { success: true };
  } catch (error) {
    console.error("[organization-invite] Failed to send invite email:", error);
    return { success: false, error };
  }
}
