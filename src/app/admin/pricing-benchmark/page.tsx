"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PLAN_LIMITS, type PlanName } from "@/lib/plans/limits";
import { Play, Trash2, Loader2, CheckCircle2, XCircle, ImageIcon } from "lucide-react";

// --- Types ---

interface BenchmarkResultItem {
  workflow: string;
  label: string;
  status: "success" | "error";
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  durationMs: number;
  api: string;
  model: string;
  error?: string;
  imageCount?: number;
}

interface PriceConfig {
  xaiInputPer1M: number;
  xaiOutputPer1M: number;
  twitterioTweetPer1K: number;
  twitterioProfilePer1K: number;
  geminiImagePerImage: number;
  xV2PostRead: number;
  xV2PostWrite: number;
  xV2UserLookup: number;
}

interface BenchmarkRun {
  timestamp: string;
  results: BenchmarkResultItem[];
}

interface WorkflowPlanMapping {
  limitKey?: string;
  limitKey2?: string;
  multiply?: boolean;
  multiplier?: number;
  fixed?: number;
  gatedBy?: string;
}

// --- Constants ---

// Benchmarked workflows — run via API, cost comes from measured tokens or fixed per-call rate
const WORKFLOW_PLAN_MAPPING: Record<string, WorkflowPlanMapping> = {
  generate_post: { limitKey: "maxPostsPerMonth", multiplier: 1 },
  reply_suggestions: { limitKey: "maxPostsPerMonth", multiplier: 1 },
  ai_edit: { limitKey: "maxPostsPerMonth", limitKey2: "maxPostRegensPerPost", multiply: true },
  generate_image: { limitKey: "maxPostsPerMonth", multiplier: 1, gatedBy: "allowImages" },
  post_analysis: { limitKey: "maxDailyReplyGuyPosts", multiplier: 30 },
  dashboard_insight: { fixed: 30 },
  fetch_author_timeline: { limitKey: "maxAuthors", multiplier: 1 },
  reply_to_reply: { limitKey: "maxDailyReplyGuyPosts", multiplier: 30 },
  // Official X API v2 reads (benchmarked)
  x_v2_tweet_search: { limitKey: "maxPostsPerMonth", multiplier: 1 },
  x_v2_user_lookup: { limitKey: "maxAuthors", multiplier: 1 },
  x_v2_list_tweets: { limitKey: "maxAuthors", multiplier: 1 },
};

// Official X API v2 write operations — NOT benchmarked (side effects), projected only
const STATIC_X_V2_WRITES: {
  id: string;
  label: string;
  priceKey: "xV2PostWrite";
  mapping: WorkflowPlanMapping;
}[] = [
  {
    id: "x_v2_post_tweet",
    label: "Post Tweet (v2 write)",
    priceKey: "xV2PostWrite",
    mapping: { limitKey: "maxPostsPerMonth", multiplier: 1 },
  },
  {
    id: "x_v2_reply_tweet",
    label: "Reply to Tweet (v2 write)",
    priceKey: "xV2PostWrite",
    mapping: { limitKey: "maxDailyReplyGuyPosts", multiplier: 30 },
  },
  {
    id: "x_v2_like_tweet",
    label: "Like Tweet (v2 write)",
    priceKey: "xV2PostWrite",
    mapping: { limitKey: "maxDailyReplyGuyPosts", multiplier: 30 },
  },
];

const PLANS: PlanName[] = ["basic", "pro", "max"];

const DEFAULT_PRICES: PriceConfig = {
  xaiInputPer1M: 3.0,
  xaiOutputPer1M: 15.0,
  twitterioTweetPer1K: 0.15,
  twitterioProfilePer1K: 0.18,
  geminiImagePerImage: 0.04,
  // Official X API v2 pay-per-use (Feb 2026 rates)
  xV2PostRead: 0.005,
  xV2PostWrite: 0.01,
  xV2UserLookup: 0.01,
};

const STORAGE_KEY_PRICES = "benchmark_prices_v2";
const STORAGE_KEY_HISTORY = "benchmark_history";
const STORAGE_KEY_OVERRIDES = "benchmark_plan_overrides_v2";

// --- Helpers ---

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage full or unavailable
  }
}

function calcCostForResult(result: BenchmarkResultItem, prices: PriceConfig): number {
  if (result.status === "error") return 0;

  // Image generation — flat per-image cost
  if (result.workflow === "generate_image") {
    return (result.imageCount || 1) * prices.geminiImagePerImage;
  }

  // twitterapi.io tweet endpoint only (no AI tokens)
  // getUserTimeline() calls /twitter/user/last_tweets — 1 tweet-endpoint call
  if (result.workflow === "fetch_author_timeline") {
    return prices.twitterioTweetPer1K / 1000;
  }

  // Official X API v2 reads — fixed cost per call
  if (result.api === "x-api-v2") {
    if (result.workflow === "x_v2_user_lookup") {
      return prices.xV2UserLookup;
    }
    // tweet search and list tweets are post-read operations
    return prices.xV2PostRead;
  }

  // AI cost (xAI token-based)
  let cost = 0;
  const api = result.api;

  if (api.includes("xai")) {
    cost += (result.inputTokens / 1_000_000) * prices.xaiInputPer1M;
    cost += (result.outputTokens / 1_000_000) * prices.xaiOutputPer1M;
  }

  // post_analysis also fetches 1 tweet via twitterapi.io /twitter/tweets
  if (api === "xai+twitterapi.io") {
    cost += prices.twitterioTweetPer1K / 1000;
  }

  return cost;
}

function getRequestsPerMonth(
  workflow: string,
  planLimits: Record<string, number | boolean>,
  overrides: Record<string, number>,
  mapping?: WorkflowPlanMapping,
): number | null {
  const m = mapping || WORKFLOW_PLAN_MAPPING[workflow];
  if (!m) return null;

  if (m.gatedBy && !planLimits[m.gatedBy]) {
    return null; // N/A for this plan
  }

  if (overrides[workflow] !== undefined && overrides[workflow] !== null) {
    return overrides[workflow];
  }

  if (m.fixed) return m.fixed;

  if (m.limitKey) {
    const val = planLimits[m.limitKey] as number;
    if (m.multiply && m.limitKey2) {
      const val2 = planLimits[m.limitKey2] as number;
      return val * val2;
    }
    return val * (m.multiplier || 1);
  }

  return 0;
}

// --- Component ---

export default function PricingBenchmarkPage() {
  const [prices, setPrices] = useState<PriceConfig>(DEFAULT_PRICES);
  const [results, setResults] = useState<BenchmarkResultItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentWorkflow, setCurrentWorkflow] = useState<string>("");
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [history, setHistory] = useState<BenchmarkRun[]>([]);
  const [planOverrides, setPlanOverrides] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => {
    setPrices(loadFromStorage(STORAGE_KEY_PRICES, DEFAULT_PRICES));
    setHistory(loadFromStorage(STORAGE_KEY_HISTORY, []));
    setPlanOverrides(loadFromStorage(STORAGE_KEY_OVERRIDES, {}));
  }, []);

  const updatePrice = useCallback((key: keyof PriceConfig, value: number) => {
    setPrices((prev) => {
      const next = { ...prev, [key]: value };
      saveToStorage(STORAGE_KEY_PRICES, next);
      return next;
    });
  }, []);

  const updateOverride = useCallback(
    (plan: string, workflow: string, value: number | undefined) => {
      setPlanOverrides((prev) => {
        const next = { ...prev };
        if (!next[plan]) next[plan] = {};
        if (value === undefined) {
          delete next[plan][workflow];
        } else {
          next[plan][workflow] = value;
        }
        saveToStorage(STORAGE_KEY_OVERRIDES, next);
        return next;
      });
    },
    [],
  );

  const runBenchmark = async () => {
    setIsRunning(true);
    setResults([]);
    setProgress({ current: 0, total: 0 });
    setCurrentWorkflow("");

    try {
      const response = await fetch("/api/admin/benchmark", { method: "POST" });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const dataLine = line.trim();
          if (!dataLine.startsWith("data: ")) continue;

          try {
            const data = JSON.parse(dataLine.slice(6));

            if (data.type === "started") {
              setProgress({ current: 0, total: data.total });
            } else if (data.type === "result") {
              setResults((prev) => [...prev, data as BenchmarkResultItem]);
              setProgress({ current: data.current, total: data.total });
              setCurrentWorkflow(data.label || "");
            } else if (data.type === "completed") {
              setCurrentWorkflow("");
            }
          } catch {
            // Skip malformed SSE
          }
        }
      }
    } catch (error) {
      console.error("Benchmark failed:", error);
    } finally {
      setIsRunning(false);
      setResults((finalResults) => {
        if (finalResults.length > 0) {
          const run: BenchmarkRun = {
            timestamp: new Date().toISOString(),
            results: finalResults,
          };
          setHistory((prev) => {
            const next = [...prev, run].slice(-20);
            saveToStorage(STORAGE_KEY_HISTORY, next);
            return next;
          });
        }
        return finalResults;
      });
    }
  };

  const clearHistory = () => {
    setHistory([]);
    saveToStorage(STORAGE_KEY_HISTORY, []);
  };

  const totalCost = results.reduce(
    (sum, r) => sum + calcCostForResult(r, prices),
    0,
  );

  const historyStats = (() => {
    if (history.length === 0) return null;

    const workflowCosts: Record<string, number[]> = {};
    for (const run of history) {
      for (const r of run.results) {
        if (!workflowCosts[r.workflow]) workflowCosts[r.workflow] = [];
        workflowCosts[r.workflow].push(calcCostForResult(r, prices));
      }
    }

    return Object.entries(workflowCosts).map(([workflow, costs]) => ({
      workflow,
      label: history[0].results.find((r) => r.workflow === workflow)?.label || workflow,
      min: Math.min(...costs),
      max: Math.max(...costs),
      avg: costs.reduce((a, b) => a + b, 0) / costs.length,
      runs: costs.length,
    }));
  })();

  return (
    <div className="space-y-6 p-6 max-w-[1400px]">
      <div>
        <h1 className="text-2xl font-bold">Pricing Benchmark</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Run real API calls for each workflow, measure token usage, and project monthly costs per plan.
        </p>
      </div>

      {/* A. Price Configuration */}
      <Card className="p-4">
        <h2 className="text-sm font-semibold mb-3">API Price Configuration</h2>
        <p className="text-xs text-muted-foreground mb-4">
          Saved to localStorage. xAI has no published pricing &mdash; enter estimated rates.
        </p>

        <div className="space-y-5">
          {/* xAI */}
          <div>
            <p className="text-xs font-semibold mb-0.5">xAI / Grok (Responses API)</p>
            <p className="text-[11px] text-muted-foreground mb-2">
              All AI generation: posts, replies, edits, analysis, insights.
              x_search tool usage is billed as tokens within the response &mdash; no separate tool cost published by xAI.
            </p>
            <div className="grid grid-cols-2 gap-4 max-w-sm">
              <div>
                <Label className="text-xs">Input $/1M tokens</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={prices.xaiInputPer1M}
                  onChange={(e) => updatePrice("xaiInputPer1M", parseFloat(e.target.value) || 0)}
                />
              </div>
              <div>
                <Label className="text-xs">Output $/1M tokens</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={prices.xaiOutputPer1M}
                  onChange={(e) => updatePrice("xaiOutputPer1M", parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Official X API v2 */}
          <div>
            <p className="text-xs font-semibold mb-0.5">Official X API v2 (pay-per-use)</p>
            <p className="text-[11px] text-muted-foreground mb-2">
              Credit-based billing. Reads: v2/search, listTweets, userByUsername. Writes: tweet, reply, like, follow.
              Writes are not benchmarked (side effects) but included in projections.
              Rates from Feb 2026 &mdash; check developer.x.com for current prices.
            </p>
            <div className="grid grid-cols-3 gap-4 max-w-lg">
              <div>
                <Label className="text-xs">Post read ($/call)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={prices.xV2PostRead}
                  onChange={(e) => updatePrice("xV2PostRead", parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground mt-1">search, listTweets</p>
              </div>
              <div>
                <Label className="text-xs">Post write ($/call)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={prices.xV2PostWrite}
                  onChange={(e) => updatePrice("xV2PostWrite", parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground mt-1">tweet, reply, like</p>
              </div>
              <div>
                <Label className="text-xs">User lookup ($/call)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={prices.xV2UserLookup}
                  onChange={(e) => updatePrice("xV2UserLookup", parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground mt-1">userByUsername, me()</p>
              </div>
            </div>
          </div>

          {/* twitterapi.io */}
          <div>
            <p className="text-xs font-semibold mb-0.5">twitterapi.io (unofficial API, pay-per-call)</p>
            <p className="text-[11px] text-muted-foreground mb-2">
              All read operations: timelines, tweet search, replies, profiles, community data.
              Priced by credit &mdash; all tweet endpoints share one rate (15 credits), all profile endpoints share another (18 credits).
            </p>
            <div className="grid grid-cols-2 gap-4 max-w-sm">
              <div>
                <Label className="text-xs">Tweet endpoints $/1K calls</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={prices.twitterioTweetPer1K}
                  onChange={(e) => updatePrice("twitterioTweetPer1K", parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  /tweets, /last_tweets, /advanced_search, /replies, /community/tweets
                </p>
              </div>
              <div>
                <Label className="text-xs">Profile endpoints $/1K calls</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={prices.twitterioProfilePer1K}
                  onChange={(e) => updatePrice("twitterioProfilePer1K", parseFloat(e.target.value) || 0)}
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  /user/info, /user/search, /community/info, /list/members
                </p>
              </div>
            </div>
          </div>

          {/* Gemini */}
          <div>
            <p className="text-xs font-semibold mb-0.5">Google Gemini (image generation)</p>
            <p className="text-[11px] text-muted-foreground mb-2">
              Native Google SDK &mdash; no token count in response, cost is per image generated.
            </p>
            <div className="max-w-[180px]">
              <Label className="text-xs">$/image</Label>
              <Input
                type="number"
                step="0.001"
                value={prices.geminiImagePerImage}
                onChange={(e) => updatePrice("geminiImagePerImage", parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* B. Run Benchmark */}
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <Button onClick={runBenchmark} disabled={isRunning}>
            {isRunning ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Play className="h-4 w-4 mr-2" />
            )}
            {isRunning ? "Running..." : "Run Benchmark"}
          </Button>
          {isRunning && (
            <div className="flex-1 flex items-center gap-3">
              <Progress value={(progress.current / (progress.total || 1)) * 100} className="flex-1" />
              <span className="text-sm text-muted-foreground whitespace-nowrap">
                {progress.current}/{progress.total} - {currentWorkflow}
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* C. Results Table */}
      {results.length > 0 && (
        <Card className="p-4">
          <h2 className="text-sm font-semibold mb-3">Benchmark Results</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workflow</TableHead>
                <TableHead>API</TableHead>
                <TableHead>Model</TableHead>
                <TableHead className="text-right">Input Tokens</TableHead>
                <TableHead className="text-right">Output Tokens</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="text-right">Cost ($)</TableHead>
                <TableHead className="text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((r) => {
                const cost = calcCostForResult(r, prices);
                const isFixedCost = r.api === "x-api-v2" || r.api === "twitterapi.io";
                return (
                  <TableRow key={r.workflow}>
                    <TableCell className="font-medium">{r.label}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {r.api}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.model}</TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {r.workflow === "generate_image" ? (
                        <span className="flex items-center justify-end gap-1">
                          <ImageIcon className="h-3 w-3" />
                          {r.imageCount || 1}
                        </span>
                      ) : isFixedCost ? (
                        <span className="text-muted-foreground text-xs">fixed</span>
                      ) : (
                        r.inputTokens?.toLocaleString() || "-"
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {r.workflow === "generate_image" || isFixedCost
                        ? "-"
                        : r.outputTokens?.toLocaleString() || "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {r.durationMs ? `${(r.durationMs / 1000).toFixed(1)}s` : "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm font-semibold">
                      ${cost.toFixed(6)}
                    </TableCell>
                    <TableCell className="text-center">
                      {r.status === "success" ? (
                        <CheckCircle2 className="h-4 w-4 text-green-500 mx-auto" />
                      ) : (
                        <span title={r.error}>
                          <XCircle className="h-4 w-4 text-red-500 mx-auto" />
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="font-bold border-t-2">
                <TableCell colSpan={6} className="text-right">
                  Total (1 run of each workflow)
                </TableCell>
                <TableCell className="text-right font-mono">${totalCost.toFixed(6)}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      )}

      {/* D. Plan Projection Table */}
      {results.length > 0 && (
        <Card className="p-4">
          <h2 className="text-sm font-semibold mb-3">Monthly Cost Projections by Plan</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Includes benchmarked workflows + X API v2 write operations (projected from configured rates, not benchmarked).
            Edit request counts to override defaults.
          </p>

          {PLANS.map((planName) => {
            const limits = PLAN_LIMITS[planName];
            const overrides = planOverrides[planName] || {};

            let planTotal = 0;

            // Benchmarked workflows
            const benchmarkedRows = results.map((r) => {
              const unitCost = calcCostForResult(r, prices);
              const reqPerMonth = getRequestsPerMonth(
                r.workflow,
                limits as unknown as Record<string, number | boolean>,
                overrides,
              );
              const monthlyCost = reqPerMonth !== null ? unitCost * reqPerMonth : null;
              if (monthlyCost !== null) planTotal += monthlyCost;

              return { id: r.workflow, label: r.label, api: r.api, unitCost, reqPerMonth, monthlyCost };
            });

            // Static X API v2 write operations (not benchmarked)
            const writeRows = STATIC_X_V2_WRITES.map((w) => {
              const unitCost = prices[w.priceKey];
              const reqPerMonth = getRequestsPerMonth(
                w.id,
                limits as unknown as Record<string, number | boolean>,
                overrides,
                w.mapping,
              );
              const monthlyCost = reqPerMonth !== null ? unitCost * reqPerMonth : null;
              if (monthlyCost !== null) planTotal += monthlyCost;

              return { id: w.id, label: w.label, api: "x-api-v2", unitCost, reqPerMonth, monthlyCost };
            });

            const allRows = [...benchmarkedRows, ...writeRows];

            return (
              <div key={planName} className="mb-6">
                <h3 className="text-sm font-semibold capitalize mb-2 flex items-center gap-2">
                  <Badge>{planName}</Badge>
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Workflow</TableHead>
                      <TableHead>API</TableHead>
                      <TableHead className="text-right">Unit Cost ($)</TableHead>
                      <TableHead className="text-right w-32">Requests/mo</TableHead>
                      <TableHead className="text-right">Cost/mo</TableHead>
                      <TableHead className="text-right">x100 users</TableHead>
                      <TableHead className="text-right">x1000 users</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allRows.map((row) => {
                      const defaultReq = getRequestsPerMonth(
                        row.id,
                        limits as unknown as Record<string, number | boolean>,
                        {},
                        STATIC_X_V2_WRITES.find((w) => w.id === row.id)?.mapping,
                      );

                      return (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium text-sm">{row.label}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">{row.api}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            ${row.unitCost.toFixed(6)}
                          </TableCell>
                          <TableCell className="text-right">
                            {row.reqPerMonth !== null ? (
                              <Input
                                type="number"
                                className="w-24 h-7 text-right text-sm ml-auto"
                                placeholder={defaultReq?.toString() || "0"}
                                value={overrides[row.id] ?? ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateOverride(
                                    planName,
                                    row.id,
                                    val ? parseInt(val) : undefined,
                                  );
                                }}
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">N/A</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {row.monthlyCost !== null ? `$${row.monthlyCost.toFixed(2)}` : "N/A"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {row.monthlyCost !== null
                              ? `$${(row.monthlyCost * 100).toFixed(2)}`
                              : "N/A"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {row.monthlyCost !== null
                              ? `$${(row.monthlyCost * 1000).toFixed(2)}`
                              : "N/A"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="font-bold border-t-2">
                      <TableCell colSpan={4} className="text-right">
                        Total ({planName})
                      </TableCell>
                      <TableCell className="text-right font-mono">${planTotal.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">
                        ${(planTotal * 100).toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        ${(planTotal * 1000).toFixed(2)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            );
          })}
        </Card>
      )}

      {/* E. History Panel */}
      {historyStats && historyStats.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">
              History ({history.length} run{history.length !== 1 ? "s" : ""})
            </h2>
            <Button variant="ghost" size="sm" onClick={clearHistory}>
              <Trash2 className="h-3 w-3 mr-1" />
              Clear
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workflow</TableHead>
                <TableHead className="text-right">Min ($)</TableHead>
                <TableHead className="text-right">Max ($)</TableHead>
                <TableHead className="text-right">Avg ($)</TableHead>
                <TableHead className="text-right">Runs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {historyStats.map((s) => (
                <TableRow key={s.workflow}>
                  <TableCell className="font-medium">{s.label}</TableCell>
                  <TableCell className="text-right font-mono text-sm">${s.min.toFixed(6)}</TableCell>
                  <TableCell className="text-right font-mono text-sm">${s.max.toFixed(6)}</TableCell>
                  <TableCell className="text-right font-mono text-sm">${s.avg.toFixed(6)}</TableCell>
                  <TableCell className="text-right text-sm">{s.runs}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
