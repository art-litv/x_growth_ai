import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Resend } from "resend";
import { NewPostsAvailableEmail } from "@/lib/email/new-posts-available";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's email
    const { data: userData } = await supabase
      .from("users")
      .select("email")
      .eq("id", user.id)
      .single();

    if (!userData?.email) {
      return NextResponse.json({ error: "No email found" }, { status: 400 });
    }

    // Send mock email with headers for Gmail Updates tab
    const { error } = await resend.emails.send({
      from: "Commeta <notifications@aisosupport.space>",
      to: userData.email,
      subject: "🔥 3 new posts waiting for your reply!",
      react: NewPostsAvailableEmail({
        postCount: 3,
        repliesUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/replies`,
      }),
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

    return NextResponse.json({ success: true, email: userData.email });
  } catch (error) {
    console.error("Failed to send test email:", error);
    return NextResponse.json(
      { error: "Failed to send email" },
      { status: 500 },
    );
  }
}
