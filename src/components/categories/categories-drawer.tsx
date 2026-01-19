"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Search, Trash2 } from "lucide-react";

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
  color: string | null;
  default_tone_of_voice: string | null;
  category_keywords: CategoryKeyword[];
  category_followers: { id: string; twitter_username: string }[];
}

interface CategoriesDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onCategoryClick: (category: Category) => void;
  onAddCategory: () => void;
  onDeleteCategory: (category: Category) => void;
}

export function CategoriesDrawer({
  open,
  onOpenChange,
  categories,
  onCategoryClick,
  onAddCategory,
  onDeleteCategory,
}: CategoriesDrawerProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    const query = searchQuery.toLowerCase();
    return categories.filter((category) =>
      category.name.toLowerCase().includes(query),
    );
  }, [categories, searchQuery]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0">
        <SheetHeader className="p-4 pb-0 pr-12">
          <div className="flex items-center gap-2">
            <SheetTitle>Topics</SheetTitle>
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7"
              onClick={onAddCategory}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </SheetHeader>
        <div className="p-4 pt-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search topics..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
        <ScrollArea className="h-[calc(100vh-140px)] px-4 pb-4">
          <div className="space-y-3">
            {filteredCategories.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery ? "No topics found" : "No topics yet"}
              </div>
            ) : (
              filteredCategories.map((category) => (
                <Card
                  key={category.id}
                  className="cursor-pointer hover:bg-accent/50 transition-colors"
                  onClick={() => onCategoryClick(category)}
                >
                  <CardHeader className="pt-1 px-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{
                            backgroundColor: category.color || "#6b7280",
                          }}
                        />
                        <CardTitle className="text-base">
                          {category.name}
                        </CardTitle>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCategory(category);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {category.description && (
                      <CardDescription className="line-clamp-2 text-sm">
                        {category.description}
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="px-4">
                    <div className="flex flex-wrap gap-1">
                      {category.category_keywords
                        .filter((ck) => ck.keyword)
                        .slice(0, 4)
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
                        .length > 4 && (
                        <Badge variant="outline" className="text-xs">
                          +
                          {category.category_keywords.filter((ck) => ck.keyword)
                            .length - 4}{" "}
                          more
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
