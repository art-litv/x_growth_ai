"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Loader2,
  Ban,
  X,
  ChevronDown,
  Search,
  Plus,
  Languages,
  MessageSquareOff,
} from "lucide-react";
import { toast } from "sonner";

interface BlacklistSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Languages supported by languagedetect library
const SUPPORTED_LANGUAGES = [
  "albanian",
  "arabic",
  "azeri",
  "bengali",
  "bulgarian",
  "cebuano",
  "croatian",
  "czech",
  "danish",
  "dutch",
  "english",
  "estonian",
  "farsi",
  "finnish",
  "french",
  "german",
  "greek",
  "hausa",
  "hawaiian",
  "hindi",
  "hungarian",
  "icelandic",
  "indonesian",
  "italian",
  "kazakh",
  "kyrgyz",
  "latin",
  "latvian",
  "lithuanian",
  "macedonian",
  "mongolian",
  "nepali",
  "norwegian",
  "pashto",
  "pidgin",
  "polish",
  "portuguese",
  "romanian",
  "russian",
  "serbian",
  "slovak",
  "slovene",
  "somali",
  "spanish",
  "swahili",
  "swedish",
  "tagalog",
  "turkish",
  "ukrainian",
  "urdu",
  "uzbek",
  "vietnamese",
  "welsh",
];

export function BlacklistSettingsDialog({
  open,
  onOpenChange,
}: BlacklistSettingsDialogProps) {
  const [allowedLanguages, setAllowedLanguages] = useState<string[]>([
    "english",
  ]);
  const [banWords, setBanWords] = useState<string[]>([]);
  const [newBanWord, setNewBanWord] = useState("");
  const [languageSearch, setLanguageSearch] = useState("");
  const [languagePopoverOpen, setLanguagePopoverOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      loadSettings();
    }
  }, [open]);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/user/blacklist-settings");
      if (res.ok) {
        const data = await res.json();
        setAllowedLanguages(data.allowed_languages || ["english"]);
        setBanWords(data.ban_words || []);
      }
    } catch (error) {
      console.error("Failed to load blacklist settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/user/blacklist-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowed_languages: allowedLanguages,
          ban_words: banWords,
        }),
      });

      if (res.ok) {
        toast.success("Blacklist settings updated");
        onOpenChange(false);
      } else {
        toast.error("Failed to update settings");
      }
    } catch (error) {
      console.error("Failed to save blacklist settings:", error);
      toast.error("Failed to update settings");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleLanguage = (language: string) => {
    setAllowedLanguages((prev) =>
      prev.includes(language)
        ? prev.filter((l) => l !== language)
        : [...prev, language],
    );
  };

  const addBanWord = () => {
    const word = newBanWord.trim().toLowerCase();
    if (word && !banWords.includes(word)) {
      setBanWords([...banWords, word]);
      setNewBanWord("");
    }
  };

  const removeBanWord = (word: string) => {
    setBanWords(banWords.filter((w) => w !== word));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addBanWord();
    }
  };

  const filteredLanguages = useMemo(() => {
    const search = languageSearch.toLowerCase();
    return SUPPORTED_LANGUAGES.filter((lang) => lang.includes(search));
  }, [languageSearch]);

  const formatLanguage = (lang: string) => {
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ban className="h-5 w-5" />
            Blacklist Settings
          </DialogTitle>
          <DialogDescription>
            Filter out posts by language or specific words. Only posts in
            allowed languages without banned words will appear in your queue.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Allowed Languages Section */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-muted-foreground" />
                <h4 className="text-sm font-medium">Allowed Languages</h4>
              </div>

              <Popover
                open={languagePopoverOpen}
                onOpenChange={setLanguagePopoverOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between h-auto min-h-10 py-2"
                  >
                    <div className="flex flex-wrap gap-1">
                      {allowedLanguages.length === 0 ? (
                        <span className="text-muted-foreground">
                          Select languages...
                        </span>
                      ) : allowedLanguages.length <= 3 ? (
                        allowedLanguages.map((lang) => (
                          <Badge
                            key={lang}
                            variant="secondary"
                            className="text-xs"
                          >
                            {formatLanguage(lang)}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-sm">
                          {allowedLanguages.length} languages selected
                        </span>
                      )}
                    </div>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <div className="p-2 border-b">
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search languages..."
                        value={languageSearch}
                        onChange={(e) => setLanguageSearch(e.target.value)}
                        className="pl-8 h-8"
                      />
                    </div>
                  </div>
                  <ScrollArea className="h-[200px] p-2">
                    {filteredLanguages.map((lang) => (
                      <div
                        key={lang}
                        className="flex items-center space-x-2 p-2 rounded hover:bg-muted cursor-pointer"
                        onClick={() => toggleLanguage(lang)}
                      >
                        <Checkbox
                          checked={allowedLanguages.includes(lang)}
                          onCheckedChange={() => toggleLanguage(lang)}
                        />
                        <span className="text-sm">{formatLanguage(lang)}</span>
                      </div>
                    ))}
                    {filteredLanguages.length === 0 && (
                      <div className="text-center py-4 text-sm text-muted-foreground">
                        No languages found
                      </div>
                    )}
                  </ScrollArea>
                </PopoverContent>
              </Popover>

              <p className="text-xs text-muted-foreground">
                Posts not in these languages will be filtered out.
              </p>
            </div>

            {/* Ban Words Section */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquareOff className="h-4 w-4 text-muted-foreground" />
                <h4 className="text-sm font-medium">Banned Words</h4>
              </div>

              <div className="flex gap-2">
                <Input
                  placeholder="Add a word to ban..."
                  value={newBanWord}
                  onChange={(e) => setNewBanWord(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="flex-1"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={addBanWord}
                  disabled={!newBanWord.trim()}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {banWords.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {banWords.map((word) => (
                    <Badge
                      key={word}
                      variant="secondary"
                      className="gap-1 pr-1"
                    >
                      {word}
                      <button
                        onClick={() => removeBanWord(word)}
                        className="ml-1 rounded-full hover:bg-muted-foreground/20 p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Posts containing any of these words will be filtered out
                (case-insensitive).
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
