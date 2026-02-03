"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  TopicDialog,
  type TopicFormData,
  type Keyword,
} from "@/components/topics/topic-dialog";
import { TopicCard } from "@/components/topics/topic-card";

interface CategoriesStepProps {
  onNext: () => void;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  author_username: string | null;
  keywords: { id: string; keyword: string }[];
}

export function CategoriesStep({ onNext }: CategoriesStepProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [isLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const supabase = createClient();

  const loadData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [keywordsRes, categoriesRes] = await Promise.all([
      supabase.from("keywords").select("*").eq("user_id", user.id),
      supabase
        .from("categories")
        .select(
          `
        *,
        category_keywords (
          keyword:keywords (id, keyword)
        )
      `,
        )
        .eq("user_id", user.id),
    ]);

    if (keywordsRes.data) setKeywords(keywordsRes.data);
    if (categoriesRes.data) {
      const mapped = categoriesRes.data.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        color: c.color,
        default_tone_of_voice: c.default_tone_of_voice,
        author_username: c.author_username,
        keywords: (c.category_keywords
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ?.map((ck: any) => ck.keyword)
          .filter((k: Keyword | null): k is Keyword => k !== null) || []) as {
          id: string;
          keyword: string;
        }[],
      }));
      setCategories(mapped);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateTopic = async (data: TopicFormData) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: newCategory, error } = await supabase
      .from("categories")
      .insert({
        user_id: user.id,
        name: data.name,
        description: data.description || null,
        color: data.color,
        default_tone_of_voice: data.defaultToneOfVoice,
        author_username: data.authorUsername,
      })
      .select()
      .single();

    if (error) {
      toast.error("Failed to create topic");
      throw error;
    }

    // Add keywords
    for (const keywordId of data.selectedKeywordIds) {
      await supabase
        .from("category_keywords")
        .insert({ category_id: newCategory.id, keyword_id: keywordId });
    }

    toast.success("Topic created");
    await loadData();
  };

  const handleEditTopic = async (data: TopicFormData) => {
    if (!editingCategory) return;

    const { error } = await supabase
      .from("categories")
      .update({
        name: data.name,
        description: data.description || null,
        color: data.color,
        default_tone_of_voice: data.defaultToneOfVoice,
        author_username: data.authorUsername,
      })
      .eq("id", editingCategory.id);

    if (error) {
      toast.error("Failed to update topic");
      throw error;
    }

    // Update keywords
    const existingKeywordIds = editingCategory.keywords.map((k) => k.id);
    const toRemove = existingKeywordIds.filter(
      (id) => !data.selectedKeywordIds.includes(id),
    );
    const toAdd = data.selectedKeywordIds.filter(
      (id) => !existingKeywordIds.includes(id),
    );

    for (const keywordId of toRemove) {
      await supabase
        .from("category_keywords")
        .delete()
        .eq("category_id", editingCategory.id)
        .eq("keyword_id", keywordId);
    }

    for (const keywordId of toAdd) {
      await supabase
        .from("category_keywords")
        .insert({ category_id: editingCategory.id, keyword_id: keywordId });
    }

    toast.success("Topic updated");
    setEditingCategory(null);
    await loadData();
  };

  const handleDeleteTopic = async (topic: Category) => {
    await supabase.from("categories").delete().eq("id", topic.id);
    setCategories(categories.filter((c) => c.id !== topic.id));
    toast.success("Topic deleted");
  };

  const openCreateDialog = () => {
    setEditingCategory(null);
    setDialogOpen(true);
  };

  const openEditDialog = (category: Category) => {
    setEditingCategory(category);
    setDialogOpen(true);
  };

  const saveAndContinue = () => {
    if (categories.length === 0) {
      toast.error("Please create at least one topic");
      return;
    }

    const hasKeywords = categories.every((c) => c.keywords.length > 0);
    if (!hasKeywords) {
      toast.error("Each topic needs at least one tag");
      return;
    }

    onNext();
  };

  // Expose save function for parent
  useEffect(() => {
    (window as unknown as { categoriesSave?: () => void }).categoriesSave =
      saveAndContinue;
    return () => {
      delete (window as unknown as { categoriesSave?: () => void })
        .categoriesSave;
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-sm text-muted-foreground">
          Create topics to organize your content generation.
        </p>
        <Button onClick={openCreateDialog}>
          <Plus className="h-4 w-4 mr-2" />
          Add Topic
        </Button>
      </div>

      <ScrollArea className="h-[320px]">
        <div className="space-y-3">
          {categories.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>No topics yet. Create your first topic to get started.</p>
            </div>
          ) : (
            categories.map((category) => (
              <TopicCard
                key={category.id}
                topic={{
                  id: category.id,
                  name: category.name,
                  description: category.description,
                  color: category.color,
                  keywords: category.keywords,
                }}
                onEdit={() => openEditDialog(category)}
                onDelete={() => handleDeleteTopic(category)}
              />
            ))
          )}
        </div>
      </ScrollArea>

      <TopicDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={editingCategory ? "edit" : "create"}
        initialData={
          editingCategory
            ? {
                name: editingCategory.name,
                description: editingCategory.description || "",
                color: editingCategory.color || "#3b82f6",
                defaultToneOfVoice: editingCategory.default_tone_of_voice,
                authorUsername: editingCategory.author_username,
                selectedKeywordIds: editingCategory.keywords.map((k) => k.id),
              }
            : undefined
        }
        keywords={keywords}
        onSubmit={editingCategory ? handleEditTopic : handleCreateTopic}
      />
    </div>
  );
}
