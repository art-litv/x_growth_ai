"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  TopicDialog,
  TopicFormData,
  TopicDocument,
} from "@/components/topics/topic-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

interface CategoryKeyword {
  id: string;
  keyword: { id: string; keyword: string } | null;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  author_username: string | null;
  category_keywords: CategoryKeyword[];
  category_followers: { id: string; twitter_username: string }[];
}

interface Keyword {
  id: string;
  keyword: string;
}

interface TopicsTabProps {
  categories: Category[];
  keywords: Keyword[];
  defaultToneOfVoice: string;
  onCategoriesChange: (categories: Category[]) => void;
}

export function TopicsTab({
  categories,
  keywords,
  defaultToneOfVoice,
  onCategoriesChange,
}: TopicsTabProps) {
  const advancedOnboarding = useAdvancedOnboarding();
  const addTopicTarget = useAdvancedOnboardingTarget("topics-add-topic");
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [documents, setDocuments] = useState<TopicDocument[]>([]);
  const [hasTopicsSource, setHasTopicsSource] = useState(false);
  const [allowBusinessDocs, setAllowBusinessDocs] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    fetch("/api/content-sources/priorities")
      .then((r) => r.json())
      .then((data) => {
        const hasTopics = (data.priorities || []).some(
          (p: { source_type: string }) => p.source_type === "topics",
        );
        setHasTopicsSource(hasTopics);
      })
      .catch(() => {});

    fetch("/api/plans/check")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.limits?.allowBusinessDocs === "boolean") {
          setAllowBusinessDocs(data.limits.allowBusinessDocs);
        }
      })
      .catch(() => {});
  }, []);

  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const openCreateDialog = () => {
    setDialogMode("create");
    setEditingCategory(null);
    setDialogOpen(true);
  };

  const openEditDialog = async (category: Category) => {
    setDialogMode("edit");
    setEditingCategory(category);

    // Fetch documents for this category
    const { data: docs } = await supabase
      .from("category_documents")
      .select("id, file_name, file_type, file_size")
      .eq("category_id", category.id);
    setDocuments(docs || []);

    setDialogOpen(true);
  };

  const handleSubmit = async (data: TopicFormData) => {
    setIsLoading(true);
    try {
      if (dialogMode === "create") {
        // Create via API (enforces backend limit)
        const res = await fetch("/api/content-sources/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: data.name,
            description: data.description || null,
            color: data.color,
            default_tone_of_voice: data.defaultToneOfVoice,
            author_username: data.authorUsername,
            keyword_ids: data.selectedKeywordIds,
          }),
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.error || "Failed to create topic");

        const newCategory = result.category;
        const categoryWithRelations: Category = {
          ...newCategory,
          category_keywords: data.selectedKeywordIds.map((id) => ({
            id: crypto.randomUUID(),
            keyword: keywords.find((k) => k.id === id) || null,
          })),
          category_followers: [],
          author_username: data.authorUsername,
        };

        onCategoriesChange([...categories, categoryWithRelations]);

        if (data.autoIncludeInSources && newCategory.id) {
          fetch("/api/content-sources/priorities", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              source_type: "topics",
              item_id: newCategory.id,
            }),
          }).catch(console.error);
        }

        toast.success("Topic created");
      } else if (editingCategory) {
        // Update via API
        const res = await fetch("/api/content-sources/categories", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category_id: editingCategory.id,
            name: data.name,
            description: data.description || null,
            color: data.color,
            default_tone_of_voice: data.defaultToneOfVoice,
            author_username: data.authorUsername,
            keyword_ids: data.selectedKeywordIds,
          }),
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.error || "Failed to update topic");

        const updatedCategory: Category = {
          ...editingCategory,
          name: data.name,
          description: data.description || null,
          color: data.color,
          default_tone_of_voice: data.defaultToneOfVoice,
          author_username: data.authorUsername,
          category_keywords: data.selectedKeywordIds.map((id) => ({
            id: crypto.randomUUID(),
            keyword: keywords.find((k) => k.id === id) || null,
          })),
        };

        onCategoriesChange(
          categories.map((c) =>
            c.id === editingCategory.id ? updatedCategory : c,
          ),
        );
        toast.success("Topic updated");
      }

      setDialogOpen(false);
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error && error.message
          ? error.message
          : dialogMode === "create"
            ? "Failed to create topic"
            : "Failed to update topic";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const confirmDelete = (category: Category) => {
    setCategoryToDelete(category);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;

    try {
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", categoryToDelete.id);

      if (error) throw error;

      onCategoriesChange(
        categories.filter((c) => c.id !== categoryToDelete.id),
      );
      toast.success("Topic deleted");
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete topic");
    } finally {
      setDeleteDialogOpen(false);
      setCategoryToDelete(null);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex gap-2">
          {categories.length > 0 && (
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          )}
          <Button
            ref={addTopicTarget.ref}
            onClick={() => {
              addTopicTarget.onClick();
              openCreateDialog();
            }}
            className={cn(addTopicTarget.isActive && "relative z-[70]")}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Topic
          </Button>
        </div>

        <div className="space-y-4">
          {filteredCategories.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {categories.length === 0
                ? "No topics created yet. Click 'Add Topic' to get started."
                : "No topics match your search."}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredCategories.map((category) => (
                <TopicCard
                  key={category.id}
                  category={category}
                  onEdit={() => openEditDialog(category)}
                  onDelete={() => confirmDelete(category)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <TopicDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setDocuments([]);
        }}
        mode={dialogMode}
        initialData={
          editingCategory
            ? {
                name: editingCategory.name,
                description: editingCategory.description || "",
                color: editingCategory.color || "#3b82f6",
                defaultToneOfVoice: editingCategory.default_tone_of_voice,
                authorUsername: editingCategory.author_username,
                selectedKeywordIds: editingCategory.category_keywords
                  .filter((ck) => ck.keyword)
                  .map((ck) => ck.keyword!.id),
              }
            : undefined
        }
        categoryId={editingCategory?.id}
        documents={documents}
        onDocumentsChange={setDocuments}
        defaultTone={defaultToneOfVoice}
        keywords={keywords}
        isLoading={isLoading}
        onSubmit={handleSubmit}
        hasTopicsSource={hasTopicsSource}
        allowBusinessDocs={allowBusinessDocs}
        onboardingTargetId="topics-dialog"
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Topic</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{categoryToDelete?.name}
              &quot;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TopicCard({
  category,
  onEdit,
  onDelete,
}: {
  category: Category;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const keywordNames = category.category_keywords
    .filter((ck) => ck.keyword)
    .map((ck) => ck.keyword!.keyword);

  return (
    <div
      className={cn(
        "relative rounded-xl border p-4 transition-all",
        "border-border hover:border-primary/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="h-3 w-3 rounded-full shrink-0"
            style={{ backgroundColor: category.color || "#3b82f6" }}
          />
          <h4 className="font-medium text-sm line-clamp-1">{category.name}</h4>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onEdit}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {category.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
          {category.description}
        </p>
      )}

      {keywordNames.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-3">
          {keywordNames.slice(0, 3).map((keyword) => (
            <Badge key={keyword} variant="secondary" className="text-xs">
              {keyword}
            </Badge>
          ))}
          {keywordNames.length > 3 && (
            <Badge variant="outline" className="text-xs">
              +{keywordNames.length - 3}
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
