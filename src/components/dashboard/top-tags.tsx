import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface TopTagsProps {
  tags: { name: string; count: number }[];
}

export function TopTags({ tags }: TopTagsProps) {
  const sortedTags = [...tags].sort((a, b) => b.count - a.count).slice(0, 10);

  const getPlaceStyle = (index: number) => {
    switch (index) {
      case 0:
        return "bg-primary text-white";
      case 1:
        return "bg-primary/35 text-black dark:bg-primary/60 dark:text-white";
      case 2:
        return "bg-primary/15 text-black dark:bg-primary/20 dark:text-white";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 text-center">Place</TableHead>
                <TableHead>Tag</TableHead>
                <TableHead className="text-right w-24">Total Likes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedTags.map((tag, index) => (
                <TableRow key={tag.name}>
                  <TableCell className="text-center">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${getPlaceStyle(index)}`}
                    >
                      {index + 1}
                    </span>
                  </TableCell>
                  <TableCell className="text-primary">#{tag.name}</TableCell>
                  <TableCell className="text-right">{tag.count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
