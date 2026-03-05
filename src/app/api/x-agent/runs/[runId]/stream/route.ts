import { createClient } from "@/lib/supabase/server";
import { Agent } from "undici";

const GEMINI_API_KEY = process.env.GOOGLE_AI_API_KEY || "";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

// Disable body timeout for Gemini SSE streams — Deep Research can go
// silent for minutes between thinking steps; the default 300s kills the connection.
const geminiSseDispatcher = new Agent({
  bodyTimeout: 0,
  headersTimeout: 300_000,
});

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
      "id, status, gemini_interaction_id, gemini_last_event_id, research_thinking_steps",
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
      const searchSources: { url: string; title: string }[] = [];
      // Sources accumulated between thinking steps — flushed with each thought_summary
      const pendingSources: { url: string; title: string }[] = [];

      // Replay existing thinking steps from DB so the client renders them immediately
      for (const step of thinkingSteps) {
        send({ type: "research_thinking", summary: step });
      }

      try {
        // Reconnect to Gemini's SSE stream
        const reconnectUrl = new URL(
          `${GEMINI_API_BASE}/interactions/${run.gemini_interaction_id}`,
        );
        reconnectUrl.searchParams.set("alt", "sse");
        reconnectUrl.searchParams.set("stream", "true");
        reconnectUrl.searchParams.set("key", GEMINI_API_KEY);
        if (run.gemini_last_event_id) {
          reconnectUrl.searchParams.set(
            "last_event_id",
            run.gemini_last_event_id,
          );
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
            const msg =
              readErr instanceof Error ? readErr.message : String(readErr);
            console.warn(`[x-agent/stream] Gemini reader error (${msg})`);
            // Try REST API as fallback
            await tryCompleteViaRestApi(
              run.gemini_interaction_id,
              runId,
              supabase,
              send,
            );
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
                        const stepSources =
                          pendingSources.length > 0
                            ? [...pendingSources]
                            : undefined;
                        pendingSources.length = 0;
                        thinkingSteps.push(thought);
                        // Persist steps to DB so they survive page reloads
                        supabase
                          .from("agent_runs")
                          .update({ research_thinking_steps: thinkingSteps })
                          .eq("id", runId)
                          .then(() => {});
                        send({
                          type: "research_thinking",
                          summary: thought,
                          ...(stepSources && { sources: stepSources }),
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
                        if (r.url && r.title) {
                          searchSources.push({ url: r.url, title: r.title });
                          if (!pendingSources.some((s) => s.url === r.url)) {
                            pendingSources.push({ url: r.url, title: r.title });
                          }
                          send({
                            type: "research_source_visited",
                            url: r.url,
                            title: r.title,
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
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn("[x-agent/stream] Reconnect error:", msg);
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
        await finalizeRun(runId, resultText, [], [], supabase, send);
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
) {
  // Start with google_search_result sources (higher quality)
  const sources: string[] = [];
  for (const s of searchSources) {
    if (!sources.includes(s.url) && sources.length < 20) {
      sources.push(s.url);
    }
  }
  // Supplement with regex-extracted URLs from result text
  const urlRegex = /https?:\/\/[^\s)>\]"']+/g;
  const foundUrls = resultText.match(urlRegex) || [];
  for (const rawUrl of foundUrls) {
    const cleanUrl = rawUrl.replace(/[.,;:!?]+$/, "");
    if (!sources.includes(cleanUrl) && sources.length < 20) {
      sources.push(cleanUrl);
    }
  }

  // Save to DB
  await supabase
    .from("agent_runs")
    .update({
      status: "completed",
      research_result: resultText,
      research_sources: sources,
      research_thinking_steps: thinkingSteps,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId);

  // Send events to client
  send({
    type: "research_complete",
    result: resultText,
    sources,
  });
  send({ type: "completed", runId, postCount: 0 });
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
