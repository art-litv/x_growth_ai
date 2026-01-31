"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Eye } from "lucide-react";

interface Post {
  id: string;
  title: string;
  content: string;
  views_count: number;
  twitter_post_id: string | null;
  published_at: string | null;
  image_url: string | null;
}

interface BestPerformingPostsProps {
  posts: Post[];
}

export function BestPerformingPosts({ posts }: BestPerformingPostsProps) {
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const sortedPosts = [...posts]
    .sort((a, b) => b.views_count - a.views_count)
    .slice(0, 10);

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

  const handlePostClick = (post: Post) => {
    setSelectedPost(post);
    setDialogOpen(true);
  };

  const formatViews = (count: number) => {
    if (count >= 1000000) {
      return `${(count / 1000000).toFixed(1)}M`;
    }
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return count.toString();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Best Performing Posts</CardTitle>
          <p className="text-sm text-muted-foreground">
            View counts update daily at 07:00
          </p>
        </CardHeader>
        <CardContent>
          {sortedPosts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No published posts yet. Start posting to see your best performers!
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-center">Place</TableHead>
                  <TableHead>Post Title</TableHead>
                  <TableHead className="text-right w-24">Views</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedPosts.map((post, index) => (
                  <TableRow key={post.id}>
                    <TableCell className="text-center">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${getPlaceStyle(index)}`}
                      >
                        {index + 1}
                      </span>
                    </TableCell>
                    <TableCell>
                      <button
                        onClick={() => handlePostClick(post)}
                        className="text-primary hover:underline text-left truncate max-w-[300px] block"
                      >
                        {post.title || "Untitled Post"}
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3 text-muted-foreground" />
                        {formatViews(post.views_count)}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Post Details</DialogTitle>
          </DialogHeader>
          {selectedPost && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="post-title">Title</Label>
                <Input
                  id="post-title"
                  value={selectedPost.title || "Untitled Post"}
                  disabled
                  className="bg-muted"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="post-content">Content</Label>
                <Textarea
                  id="post-content"
                  value={selectedPost.content}
                  disabled
                  rows={6}
                  className="bg-muted resize-none"
                />
              </div>
              {selectedPost.image_url && (
                <div className="space-y-2">
                  <Label>Image</Label>
                  <img
                    src={selectedPost.image_url}
                    alt="Post image"
                    className="rounded-md max-h-48 object-cover"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Views</Label>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Eye className="h-4 w-4" />
                    {selectedPost.views_count.toLocaleString()}
                  </div>
                </div>
                {selectedPost.published_at && (
                  <div className="space-y-2">
                    <Label>Published</Label>
                    <p className="text-sm text-muted-foreground">
                      {new Date(selectedPost.published_at).toLocaleDateString()}
                    </p>
                  </div>
                )}
              </div>
              {selectedPost.twitter_post_id && (
                <div className="pt-2">
                  <a
                    href={`https://x.com/i/status/${selectedPost.twitter_post_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline"
                  >
                    View on X →
                  </a>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
