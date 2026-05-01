"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mail, Send } from "lucide-react";
import { toast } from "sonner";

import { Loader } from "@/components/ui/loader";

const templates = [
  {
    id: "pending-replies",
    name: "Pending Replies",
    description:
      "Notifies users that replies are ready to publish. Uses mock data: 4 replies.",
  },
  {
    id: "scheduled-posts-reminder",
    name: "Scheduled Posts Reminder (Morning)",
    description:
      "Morning reminder about scheduled posts for today. Uses mock data: 2 posts.",
  },
  {
    id: "scheduled-posts-reminder-evening",
    name: "Scheduled Posts Reminder (Evening)",
    description:
      "Evening reminder about scheduled posts for tomorrow. Uses mock data: 2 posts.",
  },
  {
    id: "onboarding-reminder-15m",
    name: "Onboarding Reminder (15 minutes)",
    description:
      "Sent to registered users who have not completed onboarding after 15 minutes.",
  },
  {
    id: "onboarding-reminder-1d",
    name: "Onboarding Reminder (1 day)",
    description:
      "Follow-up sent to registered users who still have not completed onboarding after 1 day.",
  },
  {
    id: "paywall-reminder-30m",
    name: "Paywall Reminder (30 minutes)",
    description:
      "Sent 30 minutes after a user reaches the paywall without starting a trial or subscribing.",
  },
  {
    id: "paywall-reminder-1d",
    name: "Paywall Reminder (Day 1)",
    description:
      "Follow-up sent 1 day after the paywall was reached and no trial was started.",
  },
  {
    id: "paywall-reminder-2d",
    name: "Paywall Reminder (Day 2)",
    description:
      "Final reminder sent 2 days after the paywall was reached and no trial was started.",
  },
];

export default function AdminEmailsPage() {
  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleSendTest = async (templateId: string) => {
    setSendingId(templateId);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: templateId }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send email");
      }

      toast.success(`Test email sent to ${data.email}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to send test email",
      );
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Emails</h1>
        <p className="text-muted-foreground">
          Send test emails to yourself using mock data
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base">{t.name}</CardTitle>
              </div>
              <CardDescription>{t.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                size="sm"
                onClick={() => handleSendTest(t.id)}
                disabled={sendingId !== null}
              >
                {sendingId === t.id ? (
                  <Loader className="h-4 w-4 mr-2" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                Send Test
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
