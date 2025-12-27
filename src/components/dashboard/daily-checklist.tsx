"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

interface DailyChecklistProps {
  likesGoal: number;
  likesDone: number;
  commentsGoal: number;
  commentsDone: number;
  postsGoal: number;
  postsDone: number;
  currentStreak: number;
}

export function DailyChecklist({
  likesGoal,
  likesDone,
  commentsGoal,
  commentsDone,
  postsGoal,
  postsDone,
  currentStreak,
}: DailyChecklistProps) {
  const tasks = [
    {
      label: "Likes/Dislikes",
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
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Today&apos;s Goals</CardTitle>
          {currentStreak > 0 && (
            <div
              className={cn(
                "flex items-center gap-1.5",
                allCompleted ? "text-orange-500" : "text-muted-foreground"
              )}
            >
              <Flame
                className={cn(
                  "h-5 w-5",
                  allCompleted ? "fill-orange-500" : "fill-muted-foreground"
                )}
              />
              <span className="font-bold">
                {allCompleted ? currentStreak : Math.max(0, currentStreak - 1)}
              </span>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 flex w-full gap-4">
        {tasks.map((task) => (
          <div key={task.label} className="space-y-2 flex-1">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                {task.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
                <span
                  className={cn(
                    task.completed && "text-muted-foreground line-through"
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
