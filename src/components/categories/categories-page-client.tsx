"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Plus, Loader2, X, Trash2, Tag } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

interface Keyword {
  id: string;
  keyword: string;
}

interface CategoryKeyword {
  id: string;
  keyword: Keyword | null;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  category_keywords: CategoryKeyword[];
  category_followers: { id: string; twitter_username: string }[];
}

interface CategoriesPageClientProps {
  initialCategories: Category[];
  globalKeywords: Keyword[];
}

export function CategoriesPageClient({
  initialCategories,
  globalKeywords,
}: CategoriesPageClientProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(
    null
  );

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedKeywordIds, setSelectedKeywordIds] = useState<string[]>([]);

  const supabase = createClient();

  const resetForm = () => {
    setName("");
    setDescription("");
    setSelectedKeywordIds([]);
    setEditingCategory(null);
  };

  const openCreateDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (category: Category) => {
    setEditingCategory(category);
    setName(category.name);
    setDescription(category.description || "");
    setSelectedKeywordIds(
      category.category_keywords
        .filter((ck) => ck.keyword)
        .map((ck) => ck.keyword!.id)
    );
    setDialogOpen(true);
  };

  const toggleKeyword = (keywordId: string) => {
    setSelectedKeywordIds((prev) =>
      prev.includes(keywordId)
        ? prev.filter((id) => id !== keywordId)
        : [...prev, keywordId]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }

    setIsCreating(true);
    try {
      if (editingCategory) {
        // Update existing category
        const { error: updateError } = await supabase
          .from("categories")
          .update({
            name: name.trim(),
            description: description.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingCategory.id);

        if (updateError) throw updateError;

        // Update keywords: remove old ones, add new ones
        const existingKeywordIds = editingCategory.category_keywords
          .filter((ck) => ck.keyword)
          .map((ck) => ck.keyword!.id);

        const toRemove = existingKeywordIds.filter(
          (id) => !selectedKeywordIds.includes(id)
        );
        const toAdd = selectedKeywordIds.filter(
          (id) => !existingKeywordIds.includes(id)
        );

        // Remove keywords
        for (const keywordId of toRemove) {
          await supabase
            .from("category_keywords")
            .delete()
            .eq("category_id", editingCategory.id)
            .eq("keyword_id", keywordId);
        }

        // Add keywords
        for (const keywordId of toAdd) {
          await supabase
            .from("category_keywords")
            .insert({ category_id: editingCategory.id, keyword_id: keywordId });
        }

        // Update local state
        setCategories((prev) =>
          prev.map((c) =>
            c.id === editingCategory.id
              ? {
                  ...c,
                  name: name.trim(),
                  description: description.trim() || null,
                  category_keywords: selectedKeywordIds.map((id) => ({
                    id: `temp-${id}`,
                    keyword: globalKeywords.find((k) => k.id === id) || null,
                  })),
                }
              : c
          )
        );

        toast.success("Category updated");
      } else {
        // Create new category
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          toast.error("Not authenticated");
          return;
        }

        const { data: newCategory, error: createError } = await supabase
          .from("categories")
          .insert({
            name: name.trim(),
            description: description.trim() || null,
            user_id: authUser.id,
          })
          .select()
          .single();

        if (createError) throw createError;

        // Add keywords to category
        for (const keywordId of selectedKeywordIds) {
          await supabase
            .from("category_keywords")
            .insert({ category_id: newCategory.id, keyword_id: keywordId });
        }

        // Update local state
        setCategories((prev) => [
          ...prev,
          {
            ...newCategory,
            category_keywords: selectedKeywordIds.map((id) => ({
              id: `temp-${id}`,
              keyword: globalKeywords.find((k) => k.id === id) || null,
            })),
            category_followers: [],
          },
        ]);

        toast.success("Category created");
      }

      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error(
        editingCategory
          ? "Failed to update category"
          : "Failed to create category"
      );
      console.error(error);
    } finally {
      setIsCreating(false);
    }
  };

  const openDeleteDialog = (category: Category) => {
    setCategoryToDelete(category);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!categoryToDelete) return;

    try {
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", categoryToDelete.id);

      if (error) throw error;

      setCategories((prev) => prev.filter((c) => c.id !== categoryToDelete.id));
      toast.success("Category deleted");
    } catch (error) {
      toast.error("Failed to delete category");
      console.error(error);
    } finally {
      setDeleteDialogOpen(false);
      setCategoryToDelete(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Categories</h1>
          <p className="text-muted-foreground">
            Organize your content with categories
          </p>
        </div>
        <Button onClick={openCreateDialog}>
          <Plus className="h-4 w-4 mr-2" />
          Create Category
        </Button>
      </div>

      {categories.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Tag className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium">No categories yet</p>
            <p className="text-muted-foreground mb-4">
              Create your first category to organize content
            </p>
            <Button onClick={openCreateDialog}>
              <Plus className="h-4 w-4 mr-2" />
              Create Category
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <Card
              key={category.id}
              className="cursor-pointer hover:bg-primary/2 transition-colors"
              onClick={() => openEditDialog(category)}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-lg">{category.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteDialog(category);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                {category.description && (
                  <CardDescription className="line-clamp-2">
                    {category.description}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1">
                  {category.category_keywords
                    .filter((ck) => ck.keyword)
                    .slice(0, 5)
                    .map((ck) => (
                      <Badge
                        key={ck.id}
                        variant="secondary"
                        className="text-xs"
                      >
                        {ck.keyword!.keyword}
                      </Badge>
                    ))}
                  {category.category_keywords.filter((ck) => ck.keyword)
                    .length > 5 && (
                    <Badge variant="outline" className="text-xs">
                      +
                      {category.category_keywords.filter((ck) => ck.keyword)
                        .length - 5}{" "}
                      more
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? "Edit Category" : "Create Category"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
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
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this category is about. This will be used in AI prompts for post generation."
                rows={3}
              />
              <p className="text-xs text-muted-foreground">
                This description will be included in AI prompts when generating
                posts.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Tags</Label>
              {globalKeywords.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No tags available. Add tags in Settings first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 border rounded-md">
                  {globalKeywords.map((keyword) => (
                    <Badge
                      key={keyword.id}
                      variant={
                        selectedKeywordIds.includes(keyword.id)
                          ? "default"
                          : "outline"
                      }
                      className="cursor-pointer"
                      onClick={() => toggleKeyword(keyword.id)}
                    >
                      {keyword.keyword}
                      {selectedKeywordIds.includes(keyword.id) && (
                        <X className="h-3 w-3 ml-1" />
                      )}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setDialogOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={isCreating}>
                {isCreating && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                {editingCategory ? "Save Changes" : "Create Category"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Category</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground">
            Are you sure you want to delete &quot;{categoryToDelete?.name}
            &quot;? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialogOpen(false);
                setCategoryToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
