"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";

interface TwitterSetupStepProps {
  onNext: (profileDescription: string, interests?: string[]) => void;
  onReady?: (ready: boolean) => void;
}

export function TwitterSetupStep({ onReady }: TwitterSetupStepProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [profileData, setProfileData] = useState<{
    username: string;
    name: string;
    description: string;
    avatar: string;
  } | null>(null);
  const supabase = createClient();

  useEffect(() => {
    checkExistingConnection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkExistingConnection = async () => {
    setIsLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from("users")
        .select(
          "twitter_username, twitter_access_token, twitter_name, twitter_description, twitter_avatar",
        )
        .eq("id", user.id)
        .single();

      if (data?.twitter_username && data?.twitter_access_token) {
        // Use cached data if available
        if (data.twitter_name && data.twitter_avatar) {
          setProfileData({
            username: data.twitter_username,
            name: data.twitter_name,
            description: data.twitter_description || "",
            avatar: data.twitter_avatar,
          });
          onReady?.(true);
        } else {
          // Fallback to API call only if cached data is missing
          const response = await fetch("/api/twitter/profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: data.twitter_username }),
          });

          if (response.ok) {
            const profileResponse = await response.json();
            setProfileData({
              username: profileResponse.username,
              name: profileResponse.name,
              description: profileResponse.description,
              avatar: profileResponse.avatar,
            });
            onReady?.(true);

            // Cache the data in database to avoid future API calls
            await supabase
              .from("users")
              .update({
                twitter_name: profileResponse.name,
                twitter_description: profileResponse.description,
                twitter_avatar: profileResponse.avatar,
              })
              .eq("id", user.id);
          }
        }
      }
    } catch (error) {
      console.error("Failed to check existing connection:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const connectTwitter = async () => {
    setIsConnecting(true);
    try {
      const response = await fetch("/api/auth/twitter");
      if (!response.ok) {
        throw new Error("Failed to initiate Twitter OAuth");
      }
      const { url } = await response.json();
      window.location.href = url;
    } catch (error) {
      toast.error("Failed to connect Twitter");
      console.error(error);
      setIsConnecting(false);
    }
  };

  const extractInterests = (description: string): string[] => {
    // Extract potential interests from bio
    const keywords = description.toLowerCase();
    const interests: string[] = [];

    const interestMap: Record<string, string[]> = {
      ai: [
        "ai",
        "artificial intelligence",
        "machine learning",
        "ml",
        "gpt",
        "llm",
      ],
      tech: [
        "tech",
        "technology",
        "software",
        "developer",
        "programming",
        "coding",
      ],
      startup: ["startup", "founder", "entrepreneur", "building", "saas"],
      crypto: ["crypto", "bitcoin", "web3", "blockchain", "nft", "defi"],
      design: ["design", "ux", "ui", "figma", "creative"],
      marketing: ["marketing", "growth", "content", "social media"],
    };

    for (const [interest, terms] of Object.entries(interestMap)) {
      if (terms.some((term) => keywords.includes(term))) {
        interests.push(interest);
      }
    }

    return interests;
  };

  // Auto-advance when profile is loaded and onReady signals parent
  useEffect(() => {
    if (profileData) {
      const interests = extractInterests(profileData.description || "");
      // Store data for parent to use when Next is clicked
      (
        window as unknown as {
          twitterProfileData?: { description: string; interests: string[] };
        }
      ).twitterProfileData = {
        description: profileData.description || "",
        interests,
      };
    }
    return () => {
      delete (window as unknown as { twitterProfileData?: unknown })
        .twitterProfileData;
    };
  }, [profileData]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {!profileData ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <svg
                viewBox="0 0 24 24"
                className="w-10 h-10"
                fill="currentColor"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold">Connect your X account</h2>
            <p className="text-muted-foreground max-w-md">
              We&apos;ll analyze your profile to recommend relevant communities
              and help you grow your audience.
            </p>
          </div>

          <Button
            size="lg"
            onClick={connectTwitter}
            disabled={isConnecting}
            className="gap-2"
          >
            {isConnecting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Connecting...
              </>
            ) : (
              <>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5"
                  fill="currentColor"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                Connect with X
              </>
            )}
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-green-600">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-medium">Account connected!</span>
            </div>

            <div className="flex items-start gap-4">
              {profileData.avatar && (
                <Image
                  src={profileData.avatar}
                  alt={profileData.name}
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-full"
                />
              )}
              <div className="flex-1">
                <p className="font-semibold text-lg">{profileData.name}</p>
                <p className="text-muted-foreground">@{profileData.username}</p>
                {profileData.description && (
                  <p className="text-sm mt-2 text-muted-foreground">
                    {profileData.description}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
