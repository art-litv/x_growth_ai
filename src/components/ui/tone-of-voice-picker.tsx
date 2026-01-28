"use client";

import { useState, useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sparkles,
  Briefcase,
  Coffee,
  Lightbulb,
  Rocket,
  GraduationCap,
  Flame,
  BookOpen,
  Minus,
  User,
  Loader2,
} from "lucide-react";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Sparkles,
  Briefcase,
  Coffee,
  Lightbulb,
  Rocket,
  GraduationCap,
  Flame,
  BookOpen,
  Minus,
};

interface Author {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
}

interface ToneOfVoicePickerProps {
  value?: string | null;
  onChange: (styleId: string) => void;
  selectedAuthor?: Author | null;
  onAuthorChange?: (author: Author | null) => void;
  showAuthorStyle?: boolean;
  disabled?: boolean;
  className?: string;
  fetchDefaultFromSettings?: boolean;
}

export function ToneOfVoicePicker({
  value,
  onChange,
  selectedAuthor,
  onAuthorChange,
  showAuthorStyle = true,
  disabled = false,
  className,
  fetchDefaultFromSettings = false,
}: ToneOfVoicePickerProps) {
  const [authorDialogOpen, setAuthorDialogOpen] = useState(false);
  const [authorSource, setAuthorSource] = useState<"following" | "recommended">(
    "following",
  );
  const [followingList, setFollowingList] = useState<Author[]>([]);
  const [recommendedAuthors, setRecommendedAuthors] = useState<Author[]>([]);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [internalStyleId, setInternalStyleId] = useState<string | null>(null);
  const [hasFetchedDefault, setHasFetchedDefault] = useState(false);

  // Use value prop if provided, otherwise use internal state
  const selectedStyleId = value ?? internalStyleId;

  // Only fetch user's default tone from settings when explicitly requested and no value provided
  useEffect(() => {
    if (!fetchDefaultFromSettings || hasFetchedDefault || value) return;

    const fetchDefaultTone = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("user_settings")
          .select("default_tone_of_voice")
          .eq("user_id", user.id)
          .single();
        if (data?.default_tone_of_voice) {
          setInternalStyleId(data.default_tone_of_voice);
          onChange(data.default_tone_of_voice);
        }
      }
      setHasFetchedDefault(true);
    };
    fetchDefaultTone();
  }, [fetchDefaultFromSettings, hasFetchedDefault, value, onChange]);

  const currentStyle = VOICE_STYLES.find((s) => s.id === selectedStyleId);
  const isAuthorStyle = currentStyle?.isAuthorStyle;

  const filteredStyles = showAuthorStyle
    ? VOICE_STYLES
    : VOICE_STYLES.filter((s) => !s.isAuthorStyle);

  useEffect(() => {
    if (
      authorDialogOpen &&
      authorSource === "following" &&
      followingList.length === 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingAuthors(true);
      fetch("/api/twitter/following")
        .then((res) => res.json())
        .then((data) => {
          setFollowingList(data.following || []);
        })
        .catch(console.error)
        .finally(() => setLoadingAuthors(false));
    }
  }, [authorDialogOpen, authorSource, followingList.length]);

  useEffect(() => {
    if (authorDialogOpen && authorSource === "recommended") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingAuthors(true);
      fetch("/api/twitter/popular-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: [] }),
      })
        .then((res) => res.json())
        .then((data) => {
          setRecommendedAuthors(data.accounts || []);
        })
        .catch(console.error)
        .finally(() => setLoadingAuthors(false));
    }
  }, [authorDialogOpen, authorSource]);

  const handleStyleChange = (styleId: string) => {
    setInternalStyleId(styleId);
    onChange(styleId);
    const style = VOICE_STYLES.find((s) => s.id === styleId);
    if (style && !style.isAuthorStyle && onAuthorChange) {
      onAuthorChange(null);
    }
  };

  const handleAuthorSelect = (author: Author) => {
    if (onAuthorChange) {
      onAuthorChange(author);
    }
    setAuthorDialogOpen(false);
  };

  const authors =
    authorSource === "following" ? followingList : recommendedAuthors;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex gap-2">
        <Select
          value={selectedStyleId ?? undefined}
          onValueChange={handleStyleChange}
          disabled={disabled}
        >
          <SelectTrigger
            className={isAuthorStyle && showAuthorStyle ? "flex-1" : "w-full"}
            loading={!selectedStyleId}
          >
            <SelectValue placeholder="Select tone of voice" />
          </SelectTrigger>
          <SelectContent>
            {filteredStyles.map((style) => {
              const Icon = ICON_MAP[style.icon];
              return (
                <SelectItem
                  key={style.id}
                  value={style.id}
                  className={cn(style.isAuthorStyle && "font-semibold")}
                >
                  <div className="flex items-center gap-2">
                    {Icon && (
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          style.isAuthorStyle && "text-amber-500",
                        )}
                      />
                    )}
                    <span>{style.name}</span>
                  </div>
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {isAuthorStyle && showAuthorStyle && onAuthorChange && (
          <Button
            type="button"
            variant="outline"
            className={cn(
              "min-w-[180px] justify-start gap-2",
              selectedAuthor && "border-amber-500",
            )}
            onClick={() => setAuthorDialogOpen(true)}
            disabled={disabled}
          >
            {selectedAuthor ? (
              <>
                <User className="h-4 w-4" />
                <span className="truncate">@{selectedAuthor.username}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-amber-500" />
                <span>Select Author</span>
              </>
            )}
          </Button>
        )}
      </div>

      {currentStyle && (
        <p className="text-xs text-muted-foreground">
          {currentStyle.description}
        </p>
      )}

      {showAuthorStyle && onAuthorChange && (
        <Dialog open={authorDialogOpen} onOpenChange={setAuthorDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" />
                Select Author to Copy Style
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={authorSource === "following" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setAuthorSource("following")}
                >
                  Following
                </Button>
                <Button
                  type="button"
                  variant={
                    authorSource === "recommended" ? "default" : "outline"
                  }
                  size="sm"
                  onClick={() => setAuthorSource("recommended")}
                >
                  Recommended
                </Button>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2">
                {loadingAuthors ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : authors.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    {authorSource === "following"
                      ? "No following found"
                      : "No recommendations available"}
                  </p>
                ) : (
                  authors.map((author) => (
                    <button
                      key={author.id}
                      type="button"
                      className={cn(
                        "w-full p-3 rounded-lg border text-left hover:bg-accent transition-colors",
                        selectedAuthor?.id === author.id &&
                          "border-amber-500 bg-amber-500/10",
                      )}
                      onClick={() => handleAuthorSelect(author)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                          <User className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{author.name}</p>
                          <p className="text-sm text-muted-foreground truncate">
                            @{author.username}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
