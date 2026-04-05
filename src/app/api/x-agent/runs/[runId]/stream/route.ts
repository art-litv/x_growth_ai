import { createClient } from "@/lib/supabase/server";
import { callXAIWithTools } from "@/lib/ai/xai-tools";
import { createGeneratedPost } from "@/lib/supabase/queries/posts";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import { generateText } from "ai";
import { postGenerationModel } from "@/lib/ai/models";
import { sanitizeGeneratedPosts } from "@/lib/ai/post-format";
import { Agent } from "undici";

const GEMINI_API_KEY = process.env.GOOGLE_AI_API_KEY || "";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

// Disable body timeout for Gemini SSE streams — Deep Research can go
// silent for minutes between thinking steps; the default 300s kills the connection.
const geminiSseDispatcher = new Agent({
  bodyTimeout: 0,
  headersTimeout: 300_000,
});

type ResearchSource = { url: string; title: string };

function dedupeResearchSources(sources: ResearchSource[]): ResearchSource[] {
  const deduped: ResearchSource[] = [];
  for (const source of sources) {
    if (!source.url) continue;
    if (!deduped.some((item) => item.url === source.url)) {
      deduped.push(source);
    }
  }
  return deduped;
}

function appendUniqueSourceUrl(target: string[], url: string, limit = 20) {
  if (!url || target.includes(url) || target.length >= limit) {
    return;
  }
  target.push(url);
}

async function getPrimaryLinkSources(
  supabase: Awaited<ReturnType<typeof createClient>>,
  dataGroupId: string | null | undefined,
): Promise<ResearchSource[]> {
  if (!dataGroupId) {
    return [];
  }

  const { data: linkSources } = await supabase
    .from("agent_data_sources")
    .select("url, name")
    .eq("group_id", dataGroupId)
    .eq("type", "link");

  return dedupeResearchSources(
    (linkSources || [])
      .filter((source) => !!source.url)
      .map((source) => ({
        url: source.url as string,
        title: source.name || source.url,
      })),
  );
}

/**
 * Reconnect to a running Gemini Deep Research interaction via SSE.
 * Handles ALL Interactions API event types, full completion,
 * and saves result + steps to DB.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { data: run } = await supabase
    .from("agent_runs")
    .select(
      "id, status, prompt, data_group_id, gemini_interaction_id, gemini_last_event_id, research_thinking_steps, research_thinking_step_sources",
    )
    .eq("id", runId)
    .eq("user_id", user.id)
    .single();

  if (!run) {
    return new Response("Run not found", { status: 404 });
  }

  // If run is already done, return current state as a single SSE burst
  if (run.status !== "running") {
    return singleEventResponse({ type: "run_state", status: run.status });
  }

  // If no interaction_id saved yet, signal client to wait
  if (!run.gemini_interaction_id) {
    return singleEventResponse({
      type: "run_state",
      status: "running",
      message: "Interaction not started yet",
    });
  }

  const primaryLinkSources = await getPrimaryLinkSources(
    supabase,
    run.data_group_id,
  );

  // Reconnect to Gemini's stream
  const encoder = new TextEncoder();
  let clientGone = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (clientGone) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          clientGone = true;
        }
      };

      request.signal.addEventListener("abort", () => {
        clientGone = true;
      });

      // Accumulate result text + thinking steps from the Gemini stream.
      // Seed thinkingSteps from DB so we don't lose steps received before reconnect.
      let resultText = "";
      const thinkingSteps: string[] = [
        ...((run.research_thinking_steps as string[]) || []),
      ];
      const stepSourcesAccum: { url: string; title: string }[][] = [
        ...((run.research_thinking_step_sources as {
          url: string;
          title: string;
        }[][]) || []),
      ];
      const searchSources: { url: string; title: string }[] = [
        ...primaryLinkSources,
      ];
      // Sources accumulated between thinking steps — flushed with each thought_summary
      const pendingSources: { url: string; title: string }[] =
        stepSourcesAccum.length === 0 ? [...primaryLinkSources] : [];
      let lastEventId = run.gemini_last_event_id || "";

      // Note: we do NOT replay existing thinking steps here.
      // The client already has them from the run object loaded via loadRun().
      // Replaying would cause duplicates due to React state batching.

      try {
        // Reconnect to Gemini's SSE stream
        const reconnectUrl = new URL(
          `${GEMINI_API_BASE}/interactions/${run.gemini_interaction_id}`,
        );
        reconnectUrl.searchParams.set("alt", "sse");
        reconnectUrl.searchParams.set("stream", "true");
        reconnectUrl.searchParams.set("key", GEMINI_API_KEY);
        if (lastEventId) {
          reconnectUrl.searchParams.set("last_event_id", lastEventId);
        }

        const geminiRes = await fetch(reconnectUrl.toString(), {
          // @ts-expect-error Node.js-specific: disable body timeout for long SSE streams
          dispatcher: geminiSseDispatcher,
        });

        if (!geminiRes.ok) {
          const errText = await geminiRes.text();
          console.warn(
            `[x-agent/stream] Gemini SSE reconnect failed (${geminiRes.status}):`,
            errText.slice(0, 300),
          );
          // SSE reconnect failed — try REST API to check if interaction already completed
          await tryCompleteViaRestApi(
            run.gemini_interaction_id,
            runId,
            supabase,
            send,
            primaryLinkSources,
            run.prompt,
            user.id,
          );
          closeController(controller, clientGone);
          return;
        }

        const reader = geminiRes.body?.getReader();
        if (!reader) {
          send({
            type: "run_state",
            status: "running",
            message: "No stream body",
          });
          closeController(controller, clientGone);
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let interactionCompleted = false;
        let interactionFailed = false;

        while (true) {
          if (clientGone) {
            reader.cancel();
            break;
          }

          let done: boolean;
          let value: Uint8Array | undefined;
          try {
            ({ done, value } = await reader.read());
          } catch (readErr) {
            // BodyTimeoutError / terminated — Gemini stream idle too long.
            // Leave run as "running" — Gemini may still be processing.
            // The client will reconnect automatically.
            const msg =
              readErr instanceof Error ? readErr.message : String(readErr);
            console.warn(
              `[x-agent/stream] Gemini reader error (${msg}) — leaving run as running`,
            );
            send({
              type: "status",
              message: "Research is still running in the background...",
            });
            break;
          }
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          let shouldBreak = false;

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr || jsonStr === "[DONE]") continue;

            try {
              const event = JSON.parse(jsonStr);
              const eventType = event.event_type || "unknown";

              if (typeof event.event_id === "string" && event.event_id) {
                lastEventId = event.event_id;
                supabase
                  .from("agent_runs")
                  .update({ gemini_last_event_id: lastEventId })
                  .eq("id", runId)
                  .then(() => {});
              }

              switch (eventType) {
                // ── interaction.start ──
                case "interaction.start":
                  break;

                // ── interaction.complete ──
                // Per docs: outputs are empty. Result from content.delta text events.
                case "interaction.complete":
                  interactionCompleted = true;
                  shouldBreak = true;
                  break;

                // ── interaction.status_update ──
                case "interaction.status_update": {
                  const status =
                    event.status || event.interaction?.status || "";
                  if (status === "failed" || status === "cancelled") {
                    interactionFailed = true;
                    await supabase
                      .from("agent_runs")
                      .update({
                        status: "failed",
                        error_message: `Gemini interaction ${status}`,
                        research_thinking_steps: thinkingSteps,
                        completed_at: new Date().toISOString(),
                      })
                      .eq("id", runId);
                    send({ type: "error", message: `Research ${status}` });
                    shouldBreak = true;
                  }
                  if (status === "incomplete") {
                    interactionFailed = true;
                    await supabase
                      .from("agent_runs")
                      .update({
                        status: "failed",
                        error_message: "Gemini interaction incomplete",
                        research_thinking_steps: thinkingSteps,
                        completed_at: new Date().toISOString(),
                      })
                      .eq("id", runId);
                    send({ type: "error", message: "Research incomplete" });
                    shouldBreak = true;
                  }
                  break;
                }

                // ── content.start / content.stop ──
                case "content.start":
                case "content.stop":
                  break;

                // ── content.delta ──
                case "content.delta": {
                  if (!event.delta) break;
                  const deltaType = event.delta.type || "";

                  switch (deltaType) {
                    case "thought_summary": {
                      const thought =
                        event.delta.content?.text || event.delta.text || "";
                      if (thought) {
                        if (thinkingSteps.includes(thought)) {
                          pendingSources.length = 0;
                          break;
                        }
                        thinkingSteps.push(thought);
                        if (stepSourcesAccum.length === 0) {
                          // First step gets any pre-step sources
                          stepSourcesAccum.push([...pendingSources]);
                        } else {
                          // Finalize previous step's sources from pendingSources
                          const prevIdx = stepSourcesAccum.length - 1;
                          for (const s of pendingSources) {
                            if (
                              !stepSourcesAccum[prevIdx].some(
                                (x) => x.url === s.url,
                              )
                            ) {
                              stepSourcesAccum[prevIdx].push(s);
                            }
                          }
                          stepSourcesAccum.push([]); // new step starts empty
                        }
                        pendingSources.length = 0;
                        // Persist steps + sources to DB so they survive page reloads
                        supabase
                          .from("agent_runs")
                          .update({
                            research_thinking_steps: thinkingSteps,
                            research_thinking_step_sources: stepSourcesAccum,
                          })
                          .eq("id", runId)
                          .then(() => {});
                        send({
                          type: "research_thinking",
                          summary: thought,
                        });
                      }
                      break;
                    }
                    case "text": {
                      const chunk = event.delta.text || "";
                      resultText += chunk;
                      break;
                    }
                    case "google_search_call": {
                      const queries = event.delta.arguments?.queries || [];
                      if (queries.length > 0) {
                        send({
                          type: "status",
                          message: `Searching: ${queries.join(", ")}`,
                        });
                      }
                      break;
                    }
                    case "google_search_result": {
                      const results = event.delta.result || [];
                      for (const r of results) {
                        const url = r.url;
                        const title = r.title || r.url;
                        if (url) {
                          searchSources.push({ url, title });
                          if (!pendingSources.some((s) => s.url === url)) {
                            pendingSources.push({ url, title });
                            // Also track on active step for DB persistence
                            if (stepSourcesAccum.length > 0) {
                              const cur =
                                stepSourcesAccum[stepSourcesAccum.length - 1];
                              if (!cur.some((x) => x.url === url)) {
                                cur.push({ url, title });
                              }
                            }
                            send({
                              type: "research_step_source",
                              url,
                              title,
                            });
                          }
                          send({
                            type: "research_source_visited",
                            url,
                            title,
                          });
                        }
                      }
                      break;
                    }
                    case "url_context_call": {
                      const urls = event.delta.arguments?.urls || [];
                      for (const u of urls) {
                        send({ type: "status", message: `Reading: ${u}` });
                      }
                      break;
                    }
                    case "url_context_result": {
                      const urlResults = event.delta.result || [];
                      for (const r of urlResults) {
                        if (r.url) {
                          if (!pendingSources.some((s) => s.url === r.url)) {
                            pendingSources.push({ url: r.url, title: r.url });
                            // Also track on active step for DB persistence
                            if (stepSourcesAccum.length > 0) {
                              const cur =
                                stepSourcesAccum[stepSourcesAccum.length - 1];
                              if (!cur.some((x) => x.url === r.url)) {
                                cur.push({ url: r.url, title: r.url });
                              }
                            }
                            send({
                              type: "research_step_source",
                              url: r.url,
                              title: r.url,
                            });
                          }
                          send({
                            type: "research_source_visited",
                            url: r.url,
                            title: r.url,
                          });
                        }
                      }
                      break;
                    }
                    case "thought_signature":
                      break;
                    default:
                      break;
                  }
                  break;
                }

                // ── error ──
                case "error": {
                  const errMsg = event.error?.message || "Unknown Gemini error";
                  const errCode = event.error?.code || "unknown";
                  if (String(errCode).toLowerCase() === "conflict") {
                    console.warn(
                      `[x-agent/stream] transient conflict error during reconnect: ${errMsg}`,
                    );
                    send({
                      type: "run_state",
                      status: "running",
                      message:
                        "Research is still running in another active stream",
                    });
                    shouldBreak = true;
                    break;
                  }
                  console.error(
                    `[x-agent/stream] error event: code=${errCode} msg=${errMsg}`,
                  );
                  interactionFailed = true;
                  await supabase
                    .from("agent_runs")
                    .update({
                      status: "failed",
                      error_message: `Gemini error (${errCode}): ${errMsg}`,
                      research_thinking_steps: thinkingSteps,
                      completed_at: new Date().toISOString(),
                    })
                    .eq("id", runId);
                  send({ type: "error", message: `Gemini error: ${errMsg}` });
                  shouldBreak = true;
                  break;
                }

                default:
                  break;
              }
            } catch {
              // Skip unparseable
            }

            if (shouldBreak) break;
          }
          if (shouldBreak) break;
        }

        // If Gemini interaction completed, finalize the run
        if (interactionCompleted && !interactionFailed && resultText) {
          await finalizeRun(
            runId,
            resultText,
            thinkingSteps,
            searchSources,
            supabase,
            send,
            primaryLinkSources,
            run.prompt,
            user.id,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn("[x-agent/stream] Reconnect error:", msg);
        await tryCompleteViaRestApi(
          run.gemini_interaction_id,
          runId,
          supabase,
          send,
          primaryLinkSources,
          run.prompt,
          user.id,
        );
        send({
          type: "run_state",
          status: "running",
          message: "Reconnect error",
        });
      }

      closeController(controller, clientGone);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * Try to fetch the interaction result via Gemini REST API (non-streaming).
 * If the interaction is complete, finalize the run.
 */
async function tryCompleteViaRestApi(
  interactionId: string,
  runId: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
  send: (data: object) => void,
  primaryLinkSources: ResearchSource[] = [],
  runPrompt: string,
  userId: string,
) {
  try {
    const restUrl = `${GEMINI_API_BASE}/interactions/${interactionId}?key=${GEMINI_API_KEY}`;
    const restRes = await fetch(restUrl);
    if (!restRes.ok) {
      console.warn(
        `[x-agent/stream] REST API check failed (${restRes.status})`,
      );
      send({
        type: "run_state",
        status: "running",
        message: "Waiting for research to complete",
      });
      return;
    }
    const interaction = await restRes.json();
    const status = interaction.status || interaction.interaction?.status;

    if (status === "completed" || status === "COMPLETED") {
      let resultText = "";
      const outputs =
        interaction.outputs || interaction.interaction?.outputs || [];
      if (outputs.length > 0) {
        const lastOutput = outputs[outputs.length - 1];
        if (lastOutput?.text) resultText = lastOutput.text;
      }
      if (resultText) {
        await finalizeRun(
          runId,
          resultText,
          [],
          [],
          supabase,
          send,
          primaryLinkSources,
          runPrompt,
          userId,
        );
        return;
      }
    }

    if (
      status === "failed" ||
      status === "FAILED" ||
      status === "cancelled" ||
      status === "CANCELLED"
    ) {
      await supabase
        .from("agent_runs")
        .update({
          status: "failed",
          error_message: `Gemini interaction ${status}`,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      send({ type: "error", message: `Research ${status}` });
      return;
    }

    // Still running
    send({
      type: "run_state",
      status: "running",
      message: "Research still in progress",
    });
  } catch (err) {
    console.warn("[x-agent/stream] REST API fallback error:", err);
    send({
      type: "run_state",
      status: "running",
      message: "Waiting for research",
    });
  }
}

/**
 * Save research result to DB, extract sources, mark run as completed,
 * and send completion events to client.
 */
async function finalizeRun(
  runId: string,
  resultText: string,
  thinkingSteps: string[],
  searchSources: { url: string; title: string }[],
  supabase: Awaited<ReturnType<typeof createClient>>,
  send: (data: object) => void,
  primaryLinkSources: ResearchSource[] = [],
  runPrompt: string,
  userId: string,
) {
  const sources: string[] = [];
  for (const s of primaryLinkSources) {
    appendUniqueSourceUrl(sources, s.url);
  }
  for (const s of searchSources) {
    appendUniqueSourceUrl(sources, s.url);
  }
  const urlRegex = /https?:\/\/[^\s)>\]"']+/g;
  const foundUrls = resultText.match(urlRegex) || [];
  const rawSources: string[] = [];
  for (const rawUrl of foundUrls) {
    const cleanUrl = rawUrl.replace(/[.,;:!?]+$/, "");
    if (!rawSources.includes(cleanUrl) && rawSources.length < 30) {
      rawSources.push(cleanUrl);
    }
  }
  if (rawSources.length > 0) {
    const resolved = await resolveRedirectUrls(rawSources);
    for (const url of resolved) {
      appendUniqueSourceUrl(sources, url);
    }
  }

  const { data: currentRun } = await supabase
    .from("agent_runs")
    .select("status")
    .eq("id", runId)
    .single();
  if (currentRun?.status === "failed" || currentRun?.status === "completed") {
    console.log(
      `[x-agent/stream] finalizeRun skipped — run ${runId} already ${currentRun.status}`,
    );
    return;
  }

  const { count: existingPostCount } = await supabase
    .from("agent_run_posts")
    .select("id", { count: "exact", head: true })
    .eq("run_id", runId);

  let postCount = existingPostCount || 0;

  if (postCount === 0) {
    send({
      type: "status",
      message: "Generating X posts from research findings...",
    });

    const { data: agentSettings } = await supabase
      .from("agent_settings")
      .select("auto_add_to_content_machine, voice_style_id")
      .eq("user_id", userId)
      .single();

    const autoAdd = agentSettings?.auto_add_to_content_machine || false;
    const voicePrompt =
      VOICE_STYLES.find((style) => style.id === agentSettings?.voice_style_id)
        ?.prompt || "";

    const postSystemPrompt = [
      voicePrompt ? `Tone of voice: ${voicePrompt}` : "",
      `You write viral X (Twitter) posts based on research findings.
- Write like a real human, do not overuse emojis or dots
- Make blank lines between separate logical parts
- No hashtags unless asked
- Be opinionated, specific, and conversational
- CRITICAL: Never use em dashes, en dashes, minus signs, or other unicode dash characters
- Use only the plain ASCII hyphen "-" for any dash
- Before finalizing, scan the entire output and replace every "—" or "–" with "-"
- Do NOT start a post with 'hot take' or similarly`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const postUserPrompt = `Based on the following research, generate exactly 3 unique X posts. Each should cover a different angle or insight from the research.

Original research topic/request:
${runPrompt}

Research findings:
${resultText}

Final punctuation rule: output must not contain "—" or "–" anywhere. Use "-" only.

Respond with ONLY valid JSON in this exact format:
{ "posts": [{ "title": "3-5 word summary", "content": "the post text" }, { "title": "...", "content": "..." }, { "title": "...", "content": "..." }] }`;

    let posts: { title: string; content: string }[] = [];

    try {
      const { content } = await callXAIWithTools({
        model: "grok-4-1-fast-reasoning",
        system: postSystemPrompt,
        prompt: postUserPrompt,
        temperature: 0.9,
      });
      posts = parsePostsResponse(content);
    } catch (error) {
      console.warn(
        `[x-agent/stream] xAI post gen failed, falling back:`,
        (error as Error).message,
      );
      try {
        const { text } = await generateText({
          model: postGenerationModel,
          system: postSystemPrompt,
          prompt: postUserPrompt,
        });
        posts = parsePostsResponse(text);
      } catch (fbError) {
        console.error(
          "[x-agent/stream] Post gen fallback also failed:",
          fbError,
        );
      }
    }

    if (posts.length === 0) {
      posts = [
        {
          title: "Research Summary",
          content: resultText.slice(0, 280),
        },
      ];
    }

    posts = sanitizeGeneratedPosts(posts);

    const autoAddStart = new Date();
    autoAddStart.setMinutes(0, 0, 0);
    autoAddStart.setHours(autoAddStart.getHours() + 1);

    for (let i = 0; i < posts.length; i++) {
      const post = posts[i];
      send({
        type: "status",
        message: `Saving post ${i + 1} of ${posts.length}...`,
      });

      const insertData: {
        run_id: string;
        post_content: string;
        post_title: string;
        added_to_content_machine: boolean;
        generated_post_id?: string;
      } = {
        run_id: runId,
        post_content: post.content,
        post_title: post.title,
        added_to_content_machine: false,
      };

      if (autoAdd) {
        try {
          const scheduledDate = new Date(autoAddStart);
          scheduledDate.setTime(
            autoAddStart.getTime() + i * 60 * 60 * 1000,
          );
          const generatedPost = await createGeneratedPost(supabase, {
            user_id: userId,
            title: post.title,
            content: post.content,
            scheduled_date: scheduledDate.toISOString(),
            from_agent: true,
          });
          insertData.added_to_content_machine = true;
          insertData.generated_post_id = generatedPost.id;
        } catch (e) {
          console.warn(
            `[x-agent/stream] Failed to auto-add post to content machine:`,
            e,
          );
        }
      }

      const { data: insertedPost } = await supabase
        .from("agent_run_posts")
        .insert(insertData)
        .select("id")
        .single();

      send({
        type: "post_generated",
        index: i,
        postId: insertedPost?.id || null,
        post: {
          title: post.title,
          content: post.content,
          added_to_content_machine: insertData.added_to_content_machine,
        },
      });
    }

    postCount = posts.length;
  }

  const update: Record<string, unknown> = {
    status: "completed",
    research_result: resultText,
    research_sources: sources,
    completed_at: new Date().toISOString(),
  };
  if (thinkingSteps.length > 0) {
    update.research_thinking_steps = thinkingSteps;
  }

  await supabase.from("agent_runs").update(update).eq("id", runId);

  send({
    type: "research_complete",
    result: resultText,
    sources,
  });
  send({ type: "completed", runId, postCount });
}

async function resolveRedirectUrls(urls: string[]): Promise<string[]> {
  const resolved = await Promise.all(
    urls.map(async (url) => {
      try {
        const hostname = new URL(url).hostname;
        if (!hostname.includes("vertexaisearch.cloud.google.com")) {
          return url;
        }
        const res = await fetch(url, {
          method: "HEAD",
          redirect: "manual",
        });
        const location = res.headers.get("location");
        return location || url;
      } catch {
        return url;
      }
    }),
  );
  return resolved;
}

function parsePostsResponse(
  text: string,
): { title: string; content: string }[] {
  const jsonMatch = text.match(/\{[\s\S]*"posts"[\s\S]*\[[\s\S]*\][\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.posts)) {
        return sanitizeGeneratedPosts(
          parsed.posts
            .filter(
              (p: { title?: string; content?: string }) =>
                p.title && p.content,
            )
            .slice(0, 3),
        );
      }
    } catch {}
  }

  const postMatches = text.matchAll(
    /\{[^{}]*"title"\s*:\s*"[^"]*"[^{}]*"content"\s*:\s*"[^"]*"[^{}]*\}/g,
  );
  const posts: { title: string; content: string }[] = [];
  for (const match of postMatches) {
    try {
      posts.push(JSON.parse(match[0]));
    } catch {}
  }
  if (posts.length > 0) return sanitizeGeneratedPosts(posts.slice(0, 3));

  const content = text.trim();
  if (content) {
    return sanitizeGeneratedPosts([
      {
        title: content
          .slice(0, 40)
          .replace(/[^a-zA-Z0-9 ]/g, "")
          .trim(),
        content,
      },
    ]);
  }

  return [];
}

function closeController(
  controller: ReadableStreamDefaultController,
  clientGone: boolean,
) {
  if (!clientGone) {
    try {
      controller.close();
    } catch {}
  }
}

function singleEventResponse(data: object) {
  const encoder = new TextEncoder();
  const body = encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
