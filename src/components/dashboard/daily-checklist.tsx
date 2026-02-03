"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import { StreakStatus } from "@/components/streak-status";

interface DailyChecklistProps {
  likesGoal: number;
  likesDone: number;
  commentsGoal: number;
  commentsDone: number;
  postsGoal: number;
  postsDone: number;
}

export function DailyChecklist({
  likesGoal,
  likesDone,
  commentsGoal,
  commentsDone,
  postsGoal,
  postsDone,
}: DailyChecklistProps) {
  const tasks = [
    {
      label: "Likes",
      done: likesDone,
      goal: likesGoal,
      completed: likesDone >= likesGoal,
    },
    {
      label: "Comments",
      done: commentsDone,
      goal: commentsGoal,
      completed: commentsDone >= commentsGoal,
    },
    {
      label: "Posts",
      done: postsDone,
      goal: postsGoal,
      completed: postsDone >= postsGoal,
    },
  ];

  const allCompleted = tasks.every((t) => t.completed);

  return (
    <Card className="flex-1/2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Today&apos;s Goals</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium px-2 py-1 rounded-full bg-muted text-muted-foreground">
              Done {tasks.filter((t) => t.completed).length}/{tasks.length}
            </span>
            <StreakStatus />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {tasks.map((task) => (
          <div key={task.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                {task.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
                <span
                  className={cn(
                    task.completed && "text-muted-foreground line-through",
                  )}
                >
                  {task.label}
                </span>
              </div>
              <span className="text-muted-foreground">
                {task.done}/{task.goal}
              </span>
            </div>
            <Progress value={(task.done / task.goal) * 100} className="h-2" />
          </div>
        ))}

        {allCompleted && (
          <div className="text-center py-2 text-sm text-green-500 font-medium">
            🎉 All goals completed for today!
          </div>
        )}
      </CardContent>
    </Card>
  );
}
