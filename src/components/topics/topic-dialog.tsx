"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { X, Search, ChevronsUpDown, Check, FileText } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
import { DocumentUpload } from "@/components/topics/document-upload";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
  type AdvancedOnboardingTargetId,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";
import { Loader } from "@/components/ui/loader";
import { cn } from "@/lib/utils";

export interface Keyword {
  id: string;
  keyword: string;
}

interface Author {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
}

export interface TopicDocument {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
}

export interface TopicFormData {
  name: string;
  description: string;
  color: string;
  defaultToneOfVoice: string | null;
  authorUsername: string | null;
  selectedKeywordIds: string[];
  autoIncludeInSources?: boolean;
}

export interface TopicDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initialData?: TopicFormData;
  categoryId?: string;
  documents?: TopicDocument[];
  onDocumentsChange?: (documents: TopicDocument[]) => void;
  defaultTone?: string;
  keywords: Keyword[];
  isLoading?: boolean;
  onSubmit: (data: TopicFormData) => Promise<void>;
  hasTopicsSource?: boolean;
  onboardingTargetId?: AdvancedOnboardingTargetId;
  allowBusinessDocs?: boolean;
}

const PRESET_COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

function getRandomColor() {
  return PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)];
}

function TagsMultiSelect({
  keywords,
  selectedIds,
  onToggle,
}: {
  keywords: Keyword[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredKeywords = keywords.filter((k) =>
    k.keyword.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const selectedKeywords = keywords.filter((k) => selectedIds.includes(k.id));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex min-h-9 w-full items-start justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <div className="flex flex-wrap gap-1 flex-1 max-h-12 overflow-y-auto">
            {selectedKeywords.length === 0 ? (
              <span className="text-muted-foreground">Select tags...</span>
            ) : (
              selectedKeywords.map((keyword) => (
                <Badge
                  key={keyword.id}
                  variant="secondary"
                  className="text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggle(keyword.id);
                  }}
                >
                  {keyword.keyword}
                  <X className="h-3 w-3 ml-1 cursor-pointer" />
                </Badge>
              ))
            )}
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50 ml-2" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start">
        <div className="p-2 border-b">
          <div className="flex items-center gap-2 px-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          </div>
        </div>
        <div className="max-h-48 overflow-y-auto p-1">
          {filteredKeywords.length === 0 ? (
            <p className="text-sm text-muted-foreground p-2 text-center">
              No tags found
            </p>
          ) : (
            filteredKeywords.map((keyword) => {
              const isSelected = selectedIds.includes(keyword.id);
              return (
                <button
                  key={keyword.id}
                  type="button"
                  onClick={() => onToggle(keyword.id)}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent cursor-pointer"
                >
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded-sm border ${
                      isSelected
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-input"
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                  {keyword.keyword}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function TopicDialog({
  open,
  onOpenChange,
  mode,
  initialData,
  categoryId,
  documents = [],
  onDocumentsChange,
  defaultTone = "professional",
  keywords,
  isLoading = false,
  onSubmit,
  hasTopicsSource = false,
  onboardingTargetId,
  allowBusinessDocs = false,
}: TopicDialogProps) {
  const advancedOnboarding = useAdvancedOnboarding();
  const onboardingTarget = useAdvancedOnboardingTarget(onboardingTargetId ?? null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(getRandomColor());
  const [defaultToneOfVoice, setDefaultToneOfVoice] = useState<string | null>(
    defaultTone,
  );
  const [selectedKeywordIds, setSelectedKeywordIds] = useState<string[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<Author | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [documentsDialogOpen, setDocumentsDialogOpen] = useState(false);
  const [autoIncludeInSources, setAutoIncludeInSources] = useState(true);

  useEffect(() => {
    if (open) {
      if (mode === "edit" && initialData) {
        setName(initialData.name);
        setDescription(initialData.description);
        setColor(initialData.color);
        setDefaultToneOfVoice(initialData.defaultToneOfVoice);
        setSelectedKeywordIds(initialData.selectedKeywordIds);
        // Restore selected author from saved username
        if (initialData.authorUsername) {
          // Author will be fetched/selected by ToneOfVoicePicker based on username
          setSelectedAuthor(null);
        } else {
          setSelectedAuthor(null);
        }
      } else {
        setName("");
        setDescription("");
        setColor(getRandomColor());
        setDefaultToneOfVoice(defaultTone);
        setSelectedKeywordIds([]);
        setSelectedAuthor(null);
        setAutoIncludeInSources(true);
      }
    }
  }, [open, mode, initialData, defaultTone]);

  const toggleKeyword = (keywordId: string) => {
    setSelectedKeywordIds((prev) =>
      prev.includes(keywordId)
        ? prev.filter((id) => id !== keywordId)
        : [...prev, keywordId],
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        color,
        defaultToneOfVoice,
        authorUsername: selectedAuthor?.username || null,
        selectedKeywordIds,
        autoIncludeInSources: mode === "create" ? autoIncludeInSources : undefined,
      });
      if (mode === "create" && onboardingTargetId) {
        advancedOnboarding.completeActionStep(onboardingTargetId);
      }
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const loading = isLoading || isSubmitting;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <div
            ref={onboardingTarget?.ref}
            className={cn(
              "-m-6 space-y-4 rounded-lg p-6 pr-12",
              onboardingTarget?.isActive && "relative z-[70]",
            )}
          >
            <DialogHeader>
              <DialogTitle>
                {mode === "edit" ? "Edit Topic" : "Create Topic"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., AI & Machine Learning"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Prompt</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add unique prompt for better content generation relevant to topic..."
                rows={4}
                className="resize-none max-h-24 overflow-y-auto" />
            </div>

            <div className="space-y-2">
              <Label>Tone of Voice</Label>
              <ToneOfVoicePicker
                value={defaultToneOfVoice}
                onChange={(id) => setDefaultToneOfVoice(id)}
                selectedAuthor={selectedAuthor}
                onAuthorChange={setSelectedAuthor}
                showAuthorStyle={true}
                fetchDefaultFromSettings={mode === "create"}
                initialAuthorUsername={initialData?.authorUsername}
              />
            </div>

            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      color === c
                        ? "border-foreground scale-110"
                        : "border-transparent"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {keywords.length > 0 && (
              <div className="space-y-2">
                <Label>Tags</Label>
                <TagsMultiSelect
                  keywords={keywords}
                  selectedIds={selectedKeywordIds}
                  onToggle={toggleKeyword}
                />
              </div>
            )}

            {mode === "edit" && categoryId && allowBusinessDocs && (
              <div className="space-y-2">
                <Label>Context Documents</Label>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm hover:bg-accent/50 transition-colors"
                  onClick={() => setDocumentsDialogOpen(true)}
                >
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <FileText className="h-4 w-4" />
                    <span>
                      {documents.length === 0
                        ? "No documents attached"
                        : `${documents.length} file${documents.length !== 1 ? "s" : ""} selected`}
                    </span>
                  </div>
                  <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                </button>
              </div>
            )}

            {mode === "create" && hasTopicsSource && (
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="auto-include"
                  checked={autoIncludeInSources}
                  onCheckedChange={(checked) =>
                    setAutoIncludeInSources(checked === true)
                  }
                />
                <label
                  htmlFor="auto-include"
                  className="text-sm text-muted-foreground cursor-pointer select-none"
                >
                  Include in content sources
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={loading || !name.trim()}>
                {loading && <Loader className="h-4 w-4 mr-2" />}
                {mode === "edit" ? "Save" : "Create topic"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Documents Management Dialog */}
      <Dialog open={documentsDialogOpen} onOpenChange={setDocumentsDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Context Documents</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Upload documents to use as AI context when generating content
          </p>
          <DocumentUpload
            categoryId={categoryId}
            documents={documents}
            onDocumentsChange={onDocumentsChange || (() => {})}
            disabled={isLoading}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
