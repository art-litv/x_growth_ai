"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Mail } from "lucide-react";
import { toast } from "sonner";

import { Loader } from "@/components/ui/loader";

export function TestEmailButton() {
  const [isSending, setIsSending] = useState(false);

  const sendTestEmail = async () => {
    setIsSending(true);
    try {
      const response = await fetch("/api/email/test", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send email");
      }

      toast.success(`Test email sent to ${data.email}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to send email"
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Button variant="outline" onClick={sendTestEmail} disabled={isSending}>
      {isSending ? (
        <Loader className="h-4 w-4 mr-2" />
      ) : (
        <Mail className="h-4 w-4 mr-2" />
      )}
      Send Test Email
    </Button>
  );
}
