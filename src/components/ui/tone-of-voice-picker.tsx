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
import { Sparkles, Briefcase, Coffee, Lightbulb, Rocket, GraduationCap, Flame, BookOpen, Minus, User, UserPen, UserPlus } from "lucide-react";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { AuthorCard } from "@/components/ui/author-card";

import { OrbitLoader } from "@/components/ui/orbit-loader";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  UserPen,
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
  initialAuthorUsername?: string | null;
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
  initialAuthorUsername,
}: ToneOfVoicePickerProps) {
  const [authorDialogOpen, setAuthorDialogOpen] = useState(false);
  const [savedAuthors, setSavedAuthors] = useState<Author[]>([]);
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
  const isMyStyle = currentStyle?.isMyStyle;

  const filteredStyles = showAuthorStyle
    ? VOICE_STYLES
    : VOICE_STYLES.filter((s) => !s.isAuthorStyle);

  // Load user's saved authors from database (no Twitter API calls)
  useEffect(() => {
    if (
      (authorDialogOpen || initialAuthorUsername) &&
      savedAuthors.length === 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingAuthors(true);
      const supabase = createClient();
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) {
          supabase
            .from("user_content_authors")
            .select("id, username, name, avatar_url, description")
            .eq("user_id", user.id)
            .order("name")
            .then(({ data }) => {
              const authors = (data || []).map((a) => ({
                id: a.id,
                username: a.username,
                name: a.name,
                avatar: a.avatar_url || undefined,
                description: a.description || undefined,
              }));
              setSavedAuthors(authors);
              setLoadingAuthors(false);
              // Restore selected author from username if provided
              if (initialAuthorUsername && onAuthorChange) {
                const matchedAuthor = authors.find(
                  (a) => a.username === initialAuthorUsername,
                );
                if (matchedAuthor) {
                  onAuthorChange(matchedAuthor);
                }
              }
            });
        } else {
          setLoadingAuthors(false);
        }
      });
    }
  }, [
    authorDialogOpen,
    savedAuthors.length,
    initialAuthorUsername,
    onAuthorChange,
  ]);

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
            loading={fetchDefaultFromSettings && !hasFetchedDefault && !selectedStyleId}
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
                  className={cn(
                    (style.isAuthorStyle || style.isMyStyle) && "font-semibold",
                    style.isMyStyle && "text-violet-600 dark:text-violet-400",
                  )}
                >
                  <div className="flex items-center gap-2">
                    {Icon && (
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          style.isAuthorStyle && "text-amber-500",
                          style.isMyStyle && "text-violet-500",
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

      {isAuthorStyle && (
        <p className="text-xs text-amber-600">
          By selecting a specific author, our tool will generate content with a
          similar tone of voice and writing style as the selected author.
        </p>
      )}

      {isMyStyle && (
        <p className="text-xs text-violet-600">
          Content will be generated to match your own writing style based on
          your recent posts.
        </p>
      )}

      {showAuthorStyle && onAuthorChange && (
        <Dialog open={authorDialogOpen} onOpenChange={setAuthorDialogOpen}>
          <DialogContent className="max-w-200! max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" />
                Select Author to Copy Style
              </DialogTitle>
            </DialogHeader>

            <p className="text-sm text-muted-foreground">
              Select from your saved content authors
            </p>

            <div className="flex-1 overflow-y-auto max-h-[400px]">
              {loadingAuthors ? (
                <div className="flex items-center justify-center py-8">
                  <OrbitLoader className="h-6 w-6 text-muted-foreground" />
                </div>
              ) : savedAuthors.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8 flex flex-col gap-6">
                  No authors added yet. Add authors in Content Sources.
                  <a href="/content-sources/authors">
                    <Button>
                      <UserPlus className="h-4 w-4 mr-2" />
                      Go to Authors
                    </Button>
                  </a>
                </p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {savedAuthors.map((author) => (
                    <AuthorCard
                      key={author.id}
                      author={{
                        id: author.id,
                        username: author.username,
                        name: author.name,
                        avatar_url: author.avatar,
                        description: author.description,
                      }}
                      isSelected={selectedAuthor?.id === author.id}
                      onClick={() => handleAuthorSelect(author)}
                    />
                  ))}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
