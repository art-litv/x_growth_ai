import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface TopTagsProps {
  tags: { name: string; count: number }[];
}

export function TopTags({ tags }: TopTagsProps) {
  const sortedTags = [...tags].sort((a, b) => b.count - a.count).slice(0, 10);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Most Liked Tags</CardTitle>
      </CardHeader>
      <CardContent>
        {sortedTags.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tags yet. Start engaging with posts!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sortedTags.map((tag) => (
              <Badge key={tag.name} variant="secondary" className="gap-1">
                {tag.name}
                <span className="text-muted-foreground">({tag.count})</span>
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
