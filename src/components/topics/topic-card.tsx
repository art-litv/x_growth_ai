"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2 } from "lucide-react";

export interface TopicCardData {
  id: string;
  name: string;
  description?: string | null;
  color?: string | null;
  keywords?: { id: string; keyword: string }[];
}

export interface TopicCardProps {
  topic: TopicCardData;
  onEdit?: (topic: TopicCardData) => void;
  onDelete?: (topic: TopicCardData) => void;
  onClick?: (topic: TopicCardData) => void;
  showActions?: boolean;
}

export function TopicCard({
  topic,
  onEdit,
  onDelete,
  onClick,
  showActions = true,
}: TopicCardProps) {
  return (
    <Card
      className={`group transition-colors ${onClick ? "cursor-pointer hover:bg-accent/50" : ""}`}
      onClick={() => onClick?.(topic)}
    >
      <CardContent className="px-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div
              className="w-3 h-3 rounded-full mt-1.5 shrink-0"
              style={{ backgroundColor: topic.color || "#3b82f6" }}
            />
            <div className="flex-1 min-w-0">
              <h3 className="font-medium truncate">{topic.name}</h3>
              {topic.description && (
                <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                  {topic.description}
                </p>
              )}
              {topic.keywords && topic.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {topic.keywords.slice(0, 5).map((k) => (
                    <Badge key={k.id} variant="secondary" className="text-xs">
                      {k.keyword}
                    </Badge>
                  ))}
                  {topic.keywords.length > 5 && (
                    <Badge variant="outline" className="text-xs">
                      +{topic.keywords.length - 5}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </div>

          {showActions && (onEdit || onDelete) && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {onEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(topic);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(topic);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
