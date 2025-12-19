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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, Calendar, FolderOpen } from "lucide-react";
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
    try {
      const response = await fetch("/api/posts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: selectedCategory,
          count: postCount,
        }),
      });

      if (!response.ok) throw new Error("Failed to start generation");

      const newGeneration = await response.json();
      setGenerations([newGeneration, ...generations]);
      setDialogOpen(false);
      toast.success("Generation started!");

      // Poll for updates
      pollGenerationStatus(newGeneration.id);
    } catch (error) {
      toast.error("Failed to start generation");
      console.error(error);
    } finally {
      setIsGenerating(false);
    }
  };

  const pollGenerationStatus = async (generationId: string) => {
    const poll = async () => {
      const response = await fetch(`/api/posts/generation/${generationId}`);
      if (!response.ok) return;

      const updated = await response.json();
      setGenerations((prev) =>
        prev.map((g) => (g.id === generationId ? { ...g, ...updated } : g))
      );

      if (updated.status !== "completed" && updated.status !== "failed") {
        setTimeout(poll, 2000);
      }
    };
    poll();
  };

  const handleRowClick = (generation: Generation) => {
    if (generation.status !== "completed") return;
    router.push(`/content/${generation.id}`);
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
                        {format(
                          new Date(generation.created_at),
                          "MMM d, yyyy HH:mm"
                        )}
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
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
