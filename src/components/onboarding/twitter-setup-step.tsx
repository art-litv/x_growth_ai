"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ExternalLink, CheckCircle2, User } from "lucide-react";
import { toast } from "sonner";

interface TwitterSetupStepProps {
  onNext: (profileDescription: string) => void;
}

export function TwitterSetupStep({ onNext }: TwitterSetupStepProps) {
  const [apiKey, setApiKey] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [isApiKeyValid, setIsApiKeyValid] = useState(false);
  const [profileData, setProfileData] = useState<{
    username: string;
    name: string;
    description: string;
    avatar: string;
  } | null>(null);
  const supabase = createClient();

  useEffect(() => {
    loadExistingData();
  }, []);

  const loadExistingData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("users")
      .select("twitter_api_key, twitter_username")
      .eq("id", user.id)
      .single();

    if (data?.twitter_api_key) {
      setApiKey(data.twitter_api_key);
      setIsApiKeyValid(true);
    }
    if (data?.twitter_username) {
      setProfileUrl(`https://x.com/${data.twitter_username}`);
    }
  };

  const extractUsername = (url: string): string | null => {
    // Handle formats: https://x.com/user, https://twitter.com/user, @user, user
    const patterns = [
      /(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/(@?[\w]+)/i,
      /^@?([\w]+)$/i,
    ];

    for (const pattern of patterns) {
      const match = url.trim().match(pattern);
      if (match) {
        return match[1].replace("@", "");
      }
    }
    return null;
  };

  const validateAndFetchProfile = async () => {
    if (!apiKey.trim()) {
      toast.error("Please enter your Twitter API key");
      return;
    }

    const username = extractUsername(profileUrl);
    if (!username) {
      toast.error(
        "Please enter a valid Twitter profile URL (e.g., https://x.com/username)"
      );
      return;
    }

    setIsValidating(true);
    try {
      // Fetch profile using the API key
      const response = await fetch("/api/twitter/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, username }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to fetch profile");
      }

      const data = await response.json();

      // Save API key and username
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from("users")
          .update({
            twitter_api_key: apiKey,
            twitter_username: data.username,
          })
          .eq("id", user.id);
      }

      setIsApiKeyValid(true);
      setProfileData({
        username: data.username,
        name: data.name,
        description: data.description,
        avatar: data.avatar,
      });

      toast.success("Profile fetched successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to validate"
      );
      setIsApiKeyValid(false);
      setProfileData(null);
    } finally {
      setIsValidating(false);
    }
  };

  const handleNext = () => {
    if (!profileData) {
      toast.error("Please validate your API key and fetch your profile first");
      return;
    }
    onNext(profileData.description);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Connect your Twitter account to get started. We&apos;ll use your
          profile to generate relevant keywords.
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

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="apiKey">Twitter API Key</Label>
          <Input
            id="apiKey"
            type="password"
            placeholder="Enter your API key..."
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setIsApiKeyValid(false);
              setProfileData(null);
            }}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profileUrl">Your Twitter Profile URL</Label>
          <Input
            id="profileUrl"
            type="text"
            placeholder="https://x.com/yourusername"
            value={profileUrl}
            onChange={(e) => {
              setProfileUrl(e.target.value);
              setProfileData(null);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Example: https://x.com/elonmusk or @elonmusk
          </p>
        </div>

        <Button
          onClick={validateAndFetchProfile}
          disabled={isValidating || !apiKey.trim() || !profileUrl.trim()}
          className="w-full"
        >
          {isValidating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Fetching profile...
            </>
          ) : (
            <>
              <User className="h-4 w-4 mr-2" />
              Validate & Fetch Profile
            </>
          )}
        </Button>
      </div>

      {profileData && (
        <div className="p-4 border rounded-lg bg-muted/50 space-y-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            <span className="font-medium text-green-500">
              Profile verified!
            </span>
          </div>
          <div className="flex items-start gap-3">
            {profileData.avatar && (
              <img
                src={profileData.avatar}
                alt={profileData.name}
                className="w-12 h-12 rounded-full"
              />
            )}
            <div>
              <p className="font-medium">{profileData.name}</p>
              <p className="text-sm text-muted-foreground">
                @{profileData.username}
              </p>
              {profileData.description && (
                <p className="text-sm mt-2">{profileData.description}</p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={handleNext} disabled={!profileData}>
          Continue
        </Button>
      </div>
    </div>
  );
}
