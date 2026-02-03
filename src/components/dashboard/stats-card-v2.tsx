"use client";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Line, LineChart, ResponsiveContainer } from "recharts";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface StatsCardV2Props {
  title: string;
  value: string | number;
  change: number;
  changePercent: number;
  sparklineData: number[];
  suffix?: string;
  className?: string;
}

export function StatsCardV2({
  title,
  value,
  change,
  changePercent,
  sparklineData,
  suffix = "",
  className,
}: StatsCardV2Props) {
  const isPositive = change >= 0;
  const chartData = sparklineData.map((v, i) => ({ value: v, index: i }));
  const hasChartData = sparklineData.length > 1;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent>
        <div className="flex items-start justify-between">
          <p className="text-sm text-muted-foreground">{title}</p>
          <TooltipProvider>
            <Tooltip delayDuration={100}>
              <TooltipTrigger asChild>
                <div
                  className={cn(
                    "flex items-center gap-0.5 text-xs font-medium px-1.5 py-0.5 rounded cursor-help",
                    isPositive
                      ? "bg-green-500/10 text-green-500"
                      : "bg-red-500/10 text-red-500",
                  )}
                >
                  {isPositive ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  <span>
                    {isPositive ? "+" : ""}
                    {changePercent}%
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="text-xs">Change compared to the week before</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <div className="flex items-end justify-between mt-2">
          <span className="text-2xl font-bold">
            {typeof value === "number" ? value.toLocaleString() : value}
            {suffix}
          </span>
          {hasChartData && (
            <div className="h-10 w-16">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={isPositive ? "#22c55e" : "#ef4444"}
                    strokeWidth={1.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
