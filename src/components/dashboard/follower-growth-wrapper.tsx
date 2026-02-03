"use client";

import { useState, useCallback } from "react";
import { FollowerGrowthChart } from "./follower-growth-chart";

type RangeOption = "7d" | "30d" | "all";

interface FollowerGrowthData {
  date: string;
  followers: number;
}

interface FollowerGrowthWrapperProps {
  initialData: {
    "7d": FollowerGrowthData[];
    "30d": FollowerGrowthData[];
    all: FollowerGrowthData[];
  };
  netChanges: {
    "7d": number;
    "30d": number;
    all: number;
  };
}

export function FollowerGrowthWrapper({
  initialData,
  netChanges,
}: FollowerGrowthWrapperProps) {
  const [selectedRange, setSelectedRange] = useState<RangeOption>("7d");

  const handleRangeChange = useCallback((range: RangeOption) => {
    setSelectedRange(range);
  }, []);

  return (
    <FollowerGrowthChart
      initialData={initialData[selectedRange]}
      netChange={netChanges[selectedRange]}
      onRangeChange={handleRangeChange}
    />
  );
}
