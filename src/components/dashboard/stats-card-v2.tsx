"use client";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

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
          <div
            className={cn(
              "flex items-center gap-0.5 text-xs font-medium px-1.5 py-0.5 rounded",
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
        </div>
        <div className="flex items-end justify-between mt-2">
          <span className="text-2xl font-bold">
            {typeof value === "number" ? value.toLocaleString() : value}
            {suffix}
          </span>
          {hasChartData && (
            <div className="h-10 w-16">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient
                      id={`gradient-${title}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={isPositive ? "#22c55e" : "#ef4444"}
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="100%"
                        stopColor={isPositive ? "#22c55e" : "#ef4444"}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={isPositive ? "#22c55e" : "#ef4444"}
                    strokeWidth={1.5}
                    fill={`url(#gradient-${title})`}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
