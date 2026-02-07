"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type RangeOption = "7d" | "30d" | "all";

interface FollowerGrowthChartProps {
  initialData: { date: string; followers: number }[];
  netChange: number;
  onRangeChange?: (range: RangeOption) => void;
}

export function FollowerGrowthChart({
  initialData,
  netChange,
  onRangeChange,
}: FollowerGrowthChartProps) {
  const [selectedRange, setSelectedRange] = useState<RangeOption>("7d");

  const handleRangeChange = (range: RangeOption) => {
    setSelectedRange(range);
    onRangeChange?.(range);
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { weekday: "short" });
  };

  const formatTooltipDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  const chartData = initialData.map((d) => ({
    ...d,
    displayDate: formatDate(d.date),
  }));

  return (
    <Card className="h-full justify-start">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">
              Follower Growth
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Net new followers over the last{" "}
              {selectedRange === "all"
                ? "time"
                : selectedRange === "7d"
                  ? "7 days"
                  : "30 days"}
            </p>
          </div>
          <div className="flex gap-1 bg-muted rounded-lg p-1">
            {(["7d", "30d", "all"] as const).map((range) => (
              <Button
                key={range}
                variant="ghost"
                size="sm"
                className={cn(
                  "h-7 px-3 text-xs",
                  selectedRange === range && "bg-background shadow-sm",
                )}
                onClick={() => handleRangeChange(range)}
              >
                {range === "7d"
                  ? "7 Days"
                  : range === "30d"
                    ? "30 Days"
                    : "All Time"}
              </Button>
            ))}
          </div>
        </div>
        <div className="mt-2">
          <span className="text-2xl font-bold">
            {netChange >= 0 ? "+" : ""}
            {netChange.toLocaleString()}
          </span>
          <span className="text-sm text-muted-foreground ml-2">
            this{" "}
            {selectedRange === "7d"
              ? "week"
              : selectedRange === "30d"
                ? "month"
                : "period"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="h-[200px] w-full">
          {chartData.length === 0 || netChange === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <TrendingUp className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">
                No follower data yet
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                Data will appear once our system notices changes in your
                followers
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="followerGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="displayDate"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  width={40}
                  tickFormatter={(value) => {
                    if (value >= 1000) return `${(value / 1000).toFixed(0)}k`;
                    return value;
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-popover text-popover-foreground border rounded-lg shadow-lg p-2">
                          <p className="text-xs text-muted-foreground">
                            {formatTooltipDate(data.date)}
                          </p>
                          <p className="text-sm font-semibold">
                            {data.followers.toLocaleString()} followers
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="followers"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#followerGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
