"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ExternalLink, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface ApiKeyStepProps {
  onComplete: () => void;
  onBack: () => void;
  isLoading: boolean;
}

export function ApiKeyStep({ onComplete, onBack, isLoading }: ApiKeyStepProps) {
  const [apiKey, setApiKey] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [isValid, setIsValid] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    loadApiKey();
  }, []);

  const loadApiKey = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("users")
      .select("twitter_api_key")
      .eq("id", user.id)
      .single();

    if (data?.twitter_api_key) {
      setApiKey(data.twitter_api_key);
      setIsValid(true);
    }
  };

  const validateAndSave = async () => {
    if (!apiKey.trim()) {
      toast.error("Please enter your API key");
      return;
    }

    setIsValidating(true);
    try {
      // Test the API key
      const response = await fetch("/api/twitter/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey }),
      });

      if (!response.ok) {
        throw new Error("Invalid API key");
      }

      // Save the API key
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      await supabase
        .from("users")
        .update({ twitter_api_key: apiKey })
        .eq("id", user.id);

      setIsValid(true);
      toast.success("API key validated and saved!");
    } catch (error) {
      toast.error("Invalid API key. Please check and try again.");
      setIsValid(false);
    } finally {
      setIsValidating(false);
    }
  };

  const handleComplete = () => {
    if (!isValid) {
      toast.error("Please validate your API key first");
      return;
    }
    onComplete();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Connect your Twitter API to enable posting, liking, and replying
          directly from the dashboard.
        </p>
        <a
          href="https://docs.twitterapi.io"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Get your API key from twitterapi.io
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      <div className="space-y-2">
        <Label htmlFor="apiKey">Twitter API Key</Label>
        <div className="flex gap-2">
          <Input
            id="apiKey"
            type="password"
            placeholder="Enter your API key..."
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setIsValid(false);
            }}
          />
          <Button onClick={validateAndSave} disabled={isValidating}>
            {isValidating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isValid ? (
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            ) : (
              "Validate"
            )}
          </Button>
        </div>
        {isValid && (
          <p className="text-sm text-green-500 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" />
            API key is valid
          </p>
        )}
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button onClick={handleComplete} disabled={isLoading || !isValid}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Complete Setup
        </Button>
      </div>
    </div>
  );
}
