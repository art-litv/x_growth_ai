"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, Calendar, FolderOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface Category {
  id: string;
  name: string;
}

interface Generation {
  id: string;
  category_id: string;
  category: Category | null;
  total_count: number;
  generated_count: number;
  status: string;
  created_at: string | null;
}

interface ContentPageClientProps {
  initialGenerations: Generation[];
  categories: Category[];
}

export function ContentPageClient({
  initialGenerations,
  categories,
}: ContentPageClientProps) {
  const [generations, setGenerations] = useState(initialGenerations);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [postCount, setPostCount] = useState(15);
  const [isGenerating, setIsGenerating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [generationToDelete, setGenerationToDelete] =
    useState<Generation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [generateImages, setGenerateImages] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("");
  const router = useRouter();

  const filteredGenerations = generations.filter(
    (g) => filterCategory === "all" || g.category_id === filterCategory
  );

  const handleGenerate = async () => {
    if (!selectedCategory) {
      toast.error("Please select a category");
      return;
    }

    setIsGenerating(true);
    setDialogOpen(false);

    try {
      const response = await fetch("/api/posts/generate/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: selectedCategory,
          count: postCount,
          customPrompt: customPrompt || undefined,
          generateImages,
          imagePrompt: generateImages
            ? imagePrompt || customPrompt || undefined
            : undefined,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Failed to start generation");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let currentGenerationId: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.error) {
                toast.error(data.error);
                setIsGenerating(false);
                return;
              }

              if (data.type === "started") {
                currentGenerationId = data.generation.id;
                const category = categories.find(
                  (c) => c.id === selectedCategory
                );
                setGenerations((prev) => [
                  {
                    ...data.generation,
                    category: category || null,
                    status: "generating",
                  },
                  ...prev,
                ]);
                toast.success("Generation started!");
              }

              if (data.type === "progress" && currentGenerationId) {
                setGenerations((prev) =>
                  prev.map((g) =>
                    g.id === currentGenerationId
                      ? { ...g, generated_count: data.generated_count }
                      : g
                  )
                );
              }

              if (data.type === "completed" && currentGenerationId) {
                setGenerations((prev) =>
                  prev.map((g) =>
                    g.id === currentGenerationId
                      ? { ...g, status: "completed" }
                      : g
                  )
                );
                toast.success("Generation completed!");
              }
            } catch {
              // Ignore parsing errors for incomplete chunks
            }
          }
        }
      }
    } catch (error) {
      toast.error("Failed to start generation");
      console.error(error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRowClick = (generation: Generation) => {
    if (generation.status !== "completed") return;
    router.push(`/content/${generation.id}`);
  };

  const handleDeleteClick = (e: React.MouseEvent, generation: Generation) => {
    e.stopPropagation();
    setGenerationToDelete(generation);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!generationToDelete) return;

    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/posts/generation/${generationToDelete.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) throw new Error("Failed to delete");

      setGenerations((prev) =>
        prev.filter((g) => g.id !== generationToDelete.id)
      );
      toast.success("Generation deleted");
    } catch (error) {
      toast.error("Failed to delete generation");
      console.error(error);
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setGenerationToDelete(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Content</h1>
          <p className="text-muted-foreground">
            Generate and manage your posts
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Generate Posts
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate New Posts</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={selectedCategory}
                  onValueChange={setSelectedCategory}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Number of Posts</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={postCount}
                  onChange={(e) => setPostCount(parseInt(e.target.value) || 15)}
                />
              </div>
              <div className="space-y-2">
                <Label>Custom Prompt (optional)</Label>
                <Textarea
                  placeholder="Add specific instructions for this generation... e.g., 'Focus on beginner tips' or 'Use a provocative tone'"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="generateImages"
                    checked={generateImages}
                    onCheckedChange={(checked) =>
                      setGenerateImages(checked === true)
                    }
                  />
                  <Label htmlFor="generateImages" className="cursor-pointer">
                    Generate images for posts
                  </Label>
                </div>
                {generateImages && (
                  <div className="space-y-2 pl-6">
                    <Label className="text-sm text-muted-foreground">
                      Image Prompt (optional - uses custom prompt if empty)
                    </Label>
                    <Textarea
                      placeholder="Describe the style of images... e.g., 'Minimalist tech illustrations with blue accents'"
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      rows={2}
                    />
                  </div>
                )}
              </div>
              <Button
                onClick={handleGenerate}
                disabled={isGenerating || !selectedCategory}
                className="w-full"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Starting...
                  </>
                ) : (
                  "Generate"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex gap-4">
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter by category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {filteredGenerations.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">
                No generations yet. Click &quot;Generate Posts&quot; to get
                started!
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredGenerations.map((generation) => (
            <Card
              key={generation.id}
              className={`cursor-pointer transition-colors ${
                generation.status === "completed"
                  ? "hover:bg-accent"
                  : "opacity-75 cursor-not-allowed"
              }`}
              onClick={() => handleRowClick(generation)}
            >
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <FolderOpen className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">
                        {generation.category?.name || "Unknown"}
                      </p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {generation.created_at
                          ? format(
                              new Date(generation.created_at),
                              "MMM d, yyyy HH:mm"
                            )
                          : "Unknown date"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {generation.status === "completed" ? (
                      <Badge variant="secondary">
                        {generation.total_count} posts
                      </Badge>
                    ) : generation.status === "failed" ? (
                      <Badge variant="destructive">Failed</Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Generating {generation.generated_count}/
                        {generation.total_count}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={(e) => handleDeleteClick(e, generation)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Generation</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this generation? This will
              permanently delete all {generationToDelete?.total_count || 0}{" "}
              posts in this folder. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
