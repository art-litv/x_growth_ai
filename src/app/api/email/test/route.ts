import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Resend } from "resend";
import { PendingRepliesEmail } from "@/lib/email/pending-replies";
import { ScheduledPostsReminderEmail } from "@/lib/email/scheduled-posts-reminder";
import { OnboardingReminderEmail } from "@/lib/email/onboarding-reminder";
import { PaywallReminderEmail } from "@/lib/email/paywall-reminder";

const resend = new Resend(process.env.RESEND_API_KEY);

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

function getTemplateConfig(template: string) {
  switch (template) {
    case "pending-replies":
      return {
        subject: "💬 4 replies ready to publish!",
        react: PendingRepliesEmail({
          replyCount: 4,
          publishedUrl: `${appUrl}/published`,
        }),
      };
    case "scheduled-posts-reminder":
      return {
        subject: "📅 2 posts scheduled for today!",
        react: ScheduledPostsReminderEmail({
          postCount: 2,
          categoriesUrl: `${appUrl}/categories`,
        }),
      };
    case "scheduled-posts-reminder-evening":
      return {
        subject: "🌙 2 posts scheduled for tomorrow!",
        react: ScheduledPostsReminderEmail({
          postCount: 2,
          categoriesUrl: `${appUrl}/categories`,
          isEvening: true,
        }),
      };
    case "onboarding-reminder-15m":
      return {
        subject: "Your Commeta account is ready",
        react: OnboardingReminderEmail({
          firstName: "Alex",
          setupUrl: `${appUrl}/onboarding`,
          blogUrl: `${appUrl}/blog`,
          variant: "first",
        }),
      };
    case "onboarding-reminder-1d":
      return {
        subject: "Your Commeta Setup Is Waiting",
        react: OnboardingReminderEmail({
          firstName: "Alex",
          setupUrl: `${appUrl}/onboarding`,
          blogUrl: `${appUrl}/blog`,
          variant: "follow-up",
        }),
      };
    case "paywall-reminder-30m":
      return {
        subject: "Start Your 3-day Free Trial",
        react: PaywallReminderEmail({
          firstName: "Alex",
          trialUrl: `${appUrl}/pricing?onboarding=complete`,
          variant: "first",
        }),
      };
    case "paywall-reminder-1d":
      return {
        subject: "Still Thinking About Commeta?",
        react: PaywallReminderEmail({
          firstName: "Alex",
          trialUrl: `${appUrl}/pricing?onboarding=complete`,
          variant: "day-1",
        }),
      };
    case "paywall-reminder-2d":
      return {
        subject: "Your Account Is Ready. Your Audience Isn't.",
        react: PaywallReminderEmail({
          firstName: "Alex",
          trialUrl: `${appUrl}/pricing?onboarding=complete`,
          variant: "day-2",
        }),
      };
    default:
      return {
        subject: "💬 4 replies ready to publish!",
        react: PendingRepliesEmail({
          replyCount: 4,
          publishedUrl: `${appUrl}/published`,
        }),
      };
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check admin
    const { data: userData } = await supabase
      .from("users")
      .select("email, is_admin")
      .eq("id", user.id)
      .single();

    if (!userData?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!userData.email) {
      return NextResponse.json({ error: "No email found" }, { status: 400 });
    }

    let template = "pending-replies";
    try {
      const body = await req.json();
      if (body?.template) {
        template = body.template;
      }
    } catch {
      // No body or invalid JSON — use default
    }

    const { subject, react } = getTemplateConfig(template);

    const { error } = await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to: userData.email,
      subject,
      react,
      headers: {
        "X-Entity-Ref-ID": `Commeta-${Date.now()}`,
        "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
        "List-Id": "<notifications.Commeta.aisosupport.space>",
        Precedence: "bulk",
      },
    });

    if (error) {
      console.error("Failed to send test email:", error);
      return NextResponse.json(
        { error: "Failed to send email" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      template,
      email: userData.email,
    });
  } catch (error) {
    console.error("Failed to send test email:", error);
    return NextResponse.json(
      { error: "Failed to send email" },
      { status: 500 },
    );
  }
}
