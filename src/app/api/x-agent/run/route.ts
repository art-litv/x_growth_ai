import { createClient, createServiceClient } from "@/lib/supabase/server";
import { callXAIWithTools } from "@/lib/ai/xai-tools";
import { uploadFileToGemini } from "@/lib/gemini/client";
import { createGeneratedPost } from "@/lib/supabase/queries/posts";
import { VOICE_STYLES } from "@/lib/constants/voice-styles";
import { generateText } from "ai";
import { postGenerationModel } from "@/lib/ai/models";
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
type ResearchMode = "specific" | "excessive";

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

function extractGeminiText(response: {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}): string {
  return (
    response.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim() || ""
  );
}

async function runSpecificGeminiResearch(params: {
  prompt: string;
  files: { uri: string; mimeType: string }[];
  sourceUrls: string[];
}): Promise<{ text: string; analyzedSources: string[] }> {
  const { prompt, files, sourceUrls } = params;

  const parts: Array<
    | { text: string }
    | { fileData: { fileUri: string; mimeType: string } }
  > = [{ text: prompt }];

  for (const file of files) {
    parts.push({
      fileData: {
        fileUri: file.uri,
        mimeType: file.mimeType,
      },
    });
  }

  const body: Record<string, unknown> = {
    contents: [{ parts }],
  };

  if (sourceUrls.length > 0) {
    body.tools = [{ url_context: {} }];
  }

  const res = await fetch(
    `${GEMINI_API_BASE}/models/gemini-2.5-pro:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  if (!res.ok) {
    throw new Error(`Specific research failed: ${(await res.text()).slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      url_context_metadata?: {
        url_metadata?: Array<{
          retrieved_url?: string;
        }>;
      };
    }>;
  };

  const text = extractGeminiText(data);
  const retrievedUrls =
    data.candidates?.[0]?.url_context_metadata?.url_metadata
      ?.map((item) => item.retrieved_url || "")
      .filter(Boolean) || [];

  return {
    text,
    analyzedSources: dedupeResearchSources(
      (retrievedUrls.length > 0 ? retrievedUrls : sourceUrls).map((url) => ({
        url,
        title: url,
      })),
    ).map((source) => source.url),
  };
}

export async function POST(request: Request) {
  const encoder = new TextEncoder();
  // Track whether the client SSE connection is still open.
  // IMPORTANT: This only controls whether we send events to the client.
  // The server-side processing (Gemini consumption, post generation, DB saves)
  // continues regardless — so a page reload never leaves a run stuck as "running".
  const clientGone = { value: false };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (clientGone.value) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          clientGone.value = true;
        }
      };

      const closeStream = () => {
        if (clientGone.value) return;
        clientGone.value = true;
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        clientGone.value = true;
      });

      try {
        // Parse multipart FormData
        const formData = await request.formData();
        const prompt = formData.get("prompt") as string;
        const researchMode =
          (formData.get("researchMode") as ResearchMode) === "excessive"
            ? "excessive"
            : "specific";
        const generalPrompt = (formData.get("generalPrompt") as string) || "";
        const voiceStyleId = (formData.get("voiceStyleId") as string) || null;
        const dataGroupId = (formData.get("dataGroupId") as string) || null;
        const pastedLinksRaw = (formData.get("pastedLinks") as string) || "[]";
        const generatePosts = formData.get("generatePosts") !== "false";
        const files = formData.getAll("files[]") as File[];

        if (!prompt) {
          send({ type: "error", message: "Prompt is required" });
          closeStream();
          return;
        }

        const cronSecret = request.headers.get("x-cron-secret");
        const internalUserId = request.headers.get("x-agent-user-id");
        const isInternalCronRequest =
          cronSecret &&
          internalUserId &&
          process.env.CRON_SECRET &&
          cronSecret === process.env.CRON_SECRET;

        const supabase = isInternalCronRequest
          ? await createServiceClient()
          : await createClient();

        let actingUserId = internalUserId || null;

        if (!isInternalCronRequest) {
          const {
            data: { user },
          } = await supabase.auth.getUser();

          if (!user) {
            send({ type: "error", message: "Unauthorized" });
            closeStream();
            return;
          }

          actingUserId = user.id;
        }

        if (!actingUserId) {
          send({ type: "error", message: "Unauthorized" });
          closeStream();
          return;
        }

        // Parse pasted links
        let pastedLinks: { url: string; platform: string; title?: string }[] =
          [];
        try {
          pastedLinks = JSON.parse(pastedLinksRaw);
        } catch {
          pastedLinks = [];
        }

        // Create agent run row
        const { data: run, error: runError } = await supabase
          .from("agent_runs")
          .insert({
            user_id: actingUserId,
            prompt,
            data_group_id: dataGroupId,
            status: "running",
          })
          .select()
          .single();

        if (runError || !run) {
          send({ type: "error", message: "Failed to create run" });
          closeStream();
          return;
        }

        send({ type: "started", runId: run.id });

        // ---- FILE PREPARATION ----
        const geminiFiles: { uri: string; mimeType: string }[] = [];
        const totalFiles = files.length;
        if (totalFiles > 0) {
          send({
            type: "status",
            message: `Uploading ${totalFiles} attached file(s)...`,
          });
        }

        for (let fi = 0; fi < files.length; fi++) {
          const file = files[fi];
          send({
            type: "status",
            message: `Uploading file: ${file.name} (${fi + 1}/${totalFiles})`,
          });
          try {
            const buffer = await file.arrayBuffer();
            const result = await uploadFileToGemini({
              buffer,
              fileName: file.name,
              mimeType: file.type,
            });
            if (result) geminiFiles.push(result);
          } catch (e) {
            console.warn(
              `[x-agent] Failed to upload file ${file.name} to Gemini:`,
              e,
            );
          }
        }

        // If data group selected, fetch and upload its file sources to Gemini
        if (dataGroupId) {
          send({ type: "status", message: "Loading data group sources..." });

          const { data: sources } = await supabase
            .from("agent_data_sources")
            .select("*")
            .eq("group_id", dataGroupId)
            .eq("type", "file");

          if (sources && sources.length > 0) {
            for (let si = 0; si < sources.length; si++) {
              const source = sources[si];
              if (!source.storage_path) continue;
              send({
                type: "status",
                message: `Uploading data source: ${source.name} (${si + 1}/${sources.length})`,
              });
              try {
                const { data: fileData } = await supabase.storage
                  .from("agent-files")
                  .download(source.storage_path);

                if (fileData) {
                  const buffer = await fileData.arrayBuffer();
                  const result = await uploadFileToGemini({
                    buffer,
                    fileName: source.name,
                    mimeType: source.file_type || "application/octet-stream",
                  });
                  if (result) geminiFiles.push(result);
                }
              } catch (e) {
                console.warn(
                  `[x-agent] Failed to upload data group file ${source.name}:`,
                  e,
                );
              }
            }
          }

          // Also collect link sources from data group
          const { data: linkSources } = await supabase
            .from("agent_data_sources")
            .select("url, name")
            .eq("group_id", dataGroupId)
            .eq("type", "link");

          if (linkSources && linkSources.length > 0) {
            send({
              type: "status",
              message: `Adding ${linkSources.length} link source(s) to context...`,
            });
            for (const ls of linkSources) {
              if (ls.url) {
                pastedLinks.push({
                  url: ls.url,
                  platform: "generic",
                  title: ls.name || ls.url,
                });
              }
            }
          }
        }

        const primaryLinkSources = dedupeResearchSources(
          pastedLinks.map((link) => ({
            url: link.url,
            title: link.title || link.url,
          })),
        );

        // Send input sources to client
        const inputSourceUrls = primaryLinkSources.map((source) => source.url);
        if (inputSourceUrls.length > 0) {
          send({ type: "input_sources", urls: inputSourceUrls });
        }
        for (const source of primaryLinkSources) {
          send({
            type: "research_step_source",
            url: source.url,
            title: source.title,
          });
          send({
            type: "research_source_visited",
            url: source.url,
            title: source.title,
          });
        }

        // ---- RESEARCH PHASE ----
        const linkContext =
          pastedLinks.length > 0
            ? `\n\nReference URLs to analyze:\n${pastedLinks.map((l) => `- ${l.url}`).join("\n")}`
            : "";

        const voiceStyle = voiceStyleId
          ? VOICE_STYLES.find((s) => s.id === voiceStyleId)
          : null;
        const voicePrompt = voiceStyle?.prompt || "";

        const researchPrompt = [
          generalPrompt,
          voicePrompt ? `Tone of voice to maintain: ${voicePrompt}` : "",
          researchMode === "specific"
            ? `Research the following topic using ONLY the explicitly attached files and explicitly provided/configured URLs. Never use web search, never broaden to additional sources, and never reference any source that was not provided in this request. If the provided sources are insufficient, say so clearly instead of expanding beyond them.`
            : `Research the following topic thoroughly using web search. Provide comprehensive, well-organized findings with key insights, trends, data points, and notable discussions. Structure your research clearly with sections.`,
          `Topic: ${prompt}`,
          linkContext,
          geminiFiles.length > 0
            ? `\n${geminiFiles.length} file(s) have been attached as additional context for your research.`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        let researchResult = "";
        const analyzedSources: string[] = primaryLinkSources
          .slice(0, 20)
          .map((source) => source.url);
        const thinkingSteps: string[] = [];
        const stepSourcesAccum: { url: string; title: string }[][] = [];

        // Save stream state to DB so progress survives page reloads.
        const saveStreamState = async (
          steps: string[],
          stepSources: { url: string; title: string }[][],
          interactionId?: string,
          lastEventId?: string,
        ) => {
          const update: Record<string, unknown> = {};
          if (steps.length > 0) {
            update.research_thinking_steps = steps;
            update.research_thinking_step_sources = stepSources;
          }
          if (interactionId) update.gemini_interaction_id = interactionId;
          if (lastEventId) update.gemini_last_event_id = lastEventId;
          if (Object.keys(update).length > 0) {
            await supabase.from("agent_runs").update(update).eq("id", run.id);
          }
        };

        send({
          type: "status",
          message: "Deep Research - In Progress...",
        });

        // Build input (multimodal if files present)
        let input: string | object[];
        if (geminiFiles.length > 0) {
          input = [
            { text: researchPrompt },
            ...geminiFiles.map((f) => ({
              fileData: { fileUri: f.uri, mimeType: f.mimeType },
            })),
          ];
        } else {
          input = researchPrompt;
        }

        if (researchMode === "specific") {
          send({
            type: "status",
            message: "Analyzing only the configured sources...",
          });
          try {
            const specificResult = await runSpecificGeminiResearch({
              prompt: researchPrompt,
              files: geminiFiles,
              sourceUrls: primaryLinkSources.map((source) => source.url),
            });
            researchResult = specificResult.text;
            for (const url of specificResult.analyzedSources) {
              appendUniqueSourceUrl(analyzedSources, url);
            }
          } catch (specificErr) {
            const errMsg = `Specific research failed: ${(specificErr as Error).message}`;
            console.error("[x-agent]", errMsg);
            await supabase
              .from("agent_runs")
              .update({
                status: "failed",
                error_message: errMsg,
                research_thinking_steps: thinkingSteps,
                completed_at: new Date().toISOString(),
              })
              .eq("id", run.id);
            send({ type: "error", message: errMsg });
            closeStream();
            return;
          }
        } else {
          // Create Deep Research interaction with streaming
          const createRes = await fetch(
            `${GEMINI_API_BASE}/interactions?alt=sse&key=${GEMINI_API_KEY}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                input,
                agent: "deep-research-pro-preview-12-2025",
                background: true,
                stream: true,
                agent_config: {
                  type: "deep-research",
                  thinking_summaries: "auto",
                },
              }),
              // @ts-expect-error Node.js-specific: disable body timeout for long SSE streams
              dispatcher: geminiSseDispatcher,
            },
          );

          if (!createRes.ok) {
            // If multimodal failed, retry text-only once
            if (geminiFiles.length > 0) {
              console.warn(
                "[x-agent] Deep Research multimodal failed, retrying text-only",
              );
              const retryRes = await fetch(
                `${GEMINI_API_BASE}/interactions?alt=sse&key=${GEMINI_API_KEY}`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    input: researchPrompt,
                    agent: "deep-research-pro-preview-12-2025",
                    background: true,
                    stream: true,
                    agent_config: {
                      type: "deep-research",
                      thinking_summaries: "auto",
                    },
                  }),
                  // @ts-expect-error Node.js-specific: disable body timeout for long SSE streams
                  dispatcher: geminiSseDispatcher,
                },
              );
              if (!retryRes.ok) {
                const errText = await retryRes.text();
                const errMsg = `Deep Research failed: ${errText.slice(0, 200)}`;
                console.error("[x-agent]", errMsg);
                await supabase
                  .from("agent_runs")
                  .update({
                    status: "failed",
                    error_message: errMsg,
                    research_thinking_steps: thinkingSteps,
                    completed_at: new Date().toISOString(),
                  })
                  .eq("id", run.id);
                send({ type: "error", message: errMsg });
                closeStream();
                return;
              }
              try {
                const retryResult = await consumeGeminiStream(
                  retryRes,
                  send,
                  saveStreamState,
                  primaryLinkSources,
                );
                researchResult = retryResult.text;
                thinkingSteps.push(...retryResult.thinkingSteps);
                stepSourcesAccum.push(...retryResult.stepSourcesAccum);
                for (const s of retryResult.searchSources) {
                  appendUniqueSourceUrl(analyzedSources, s.url);
                }
              } catch (streamErr) {
                const errMsg = `Research stream failed: ${(streamErr as Error).message}`;
                const isTerminated =
                  (streamErr as Error).message === "terminated";
                if (isTerminated) {
                  console.warn(
                    "[x-agent] Stream terminated (route timeout) — Gemini still running, leaving run as running",
                  );
                  send({
                    type: "status",
                    message: "Research is still running in the background...",
                  });
                  closeStream();
                  return;
                }
                console.error("[x-agent]", errMsg);
                await supabase
                  .from("agent_runs")
                  .update({
                    status: "failed",
                    error_message: errMsg,
                    research_thinking_steps: thinkingSteps,
                    completed_at: new Date().toISOString(),
                  })
                  .eq("id", run.id);
                send({ type: "error", message: errMsg });
                closeStream();
                return;
              }
            } else {
              const errText = await createRes.text();
              const errMsg = `Deep Research failed: ${errText.slice(0, 200)}`;
              console.error("[x-agent]", errMsg);
              await supabase
                .from("agent_runs")
                .update({
                  status: "failed",
                  error_message: errMsg,
                  research_thinking_steps: thinkingSteps,
                  completed_at: new Date().toISOString(),
                })
                .eq("id", run.id);
              send({ type: "error", message: errMsg });
              closeStream();
              return;
            }
          } else {
            try {
              const streamResult = await consumeGeminiStream(
                createRes,
                send,
                saveStreamState,
                primaryLinkSources,
              );
              researchResult = streamResult.text;
              thinkingSteps.push(...streamResult.thinkingSteps);
              stepSourcesAccum.push(...streamResult.stepSourcesAccum);
              for (const s of streamResult.searchSources) {
                appendUniqueSourceUrl(analyzedSources, s.url);
              }
            } catch (streamErr) {
              const errMsg = `Research stream failed: ${(streamErr as Error).message}`;
              const isTerminated = (streamErr as Error).message === "terminated";
              if (isTerminated) {
                console.warn(
                  "[x-agent] Stream terminated (route timeout) — Gemini still running, leaving run as running",
                );
                send({
                  type: "status",
                  message: "Research is still running in the background...",
                });
                closeStream();
                return;
              }
              console.error("[x-agent]", errMsg);
              await supabase
                .from("agent_runs")
                .update({
                  status: "failed",
                  error_message: errMsg,
                  research_thinking_steps: thinkingSteps,
                  completed_at: new Date().toISOString(),
                })
                .eq("id", run.id);
              send({ type: "error", message: errMsg });
              closeStream();
              return;
            }
          }
        }

        if (!researchResult) {
          const errMsg = "Deep Research produced no result";
          console.error("[x-agent]", errMsg);
          await supabase
            .from("agent_runs")
            .update({
              status: "failed",
              error_message: errMsg,
              research_thinking_steps: thinkingSteps,
              completed_at: new Date().toISOString(),
            })
            .eq("id", run.id);
          send({ type: "error", message: errMsg });
          closeStream();
          return;
        }

        send({ type: "status", message: "Deep research complete!" });

        // Extract source URLs from the research result text
        const urlRegex = /https?:\/\/[^\s)>\]"']+/g;
        const foundUrls = researchResult.match(urlRegex) || [];
        const rawSources: string[] = [];
        for (const rawUrl of foundUrls) {
          const cleanUrl = rawUrl.replace(/[.,;:!?]+$/, "");
          if (!rawSources.includes(cleanUrl) && rawSources.length < 30) {
            rawSources.push(cleanUrl);
          }
        }

        // Resolve vertexaisearch redirect URLs to actual destinations
        if (rawSources.length > 0) {
          send({ type: "status", message: "Resolving source URLs..." });
          const resolved = await resolveRedirectUrls(rawSources);
          for (const url of resolved) {
            appendUniqueSourceUrl(analyzedSources, url);
          }
        }

        // Guard: don't overwrite a run that was already stopped/failed
        const { data: freshRun } = await supabase
          .from("agent_runs")
          .select("status")
          .eq("id", run.id)
          .single();
        if (freshRun?.status === "failed" || freshRun?.status === "completed") {
          console.log(
            `[x-agent] Skipping finalization — run ${run.id} already ${freshRun.status}`,
          );
          closeStream();
          return;
        }

        send({
          type: "research_complete",
          result: researchResult,
          sources: analyzedSources,
        });

        // Save research result + sources + thinking steps + per-step sources to DB
        await supabase
          .from("agent_runs")
          .update({
            research_result: researchResult,
            research_sources: analyzedSources,
            research_thinking_steps: thinkingSteps,
            research_thinking_step_sources: stepSourcesAccum,
          })
          .eq("id", run.id);

        let postCount = 0;

        if (generatePosts) {
          // ---- POST GENERATION PHASE ----
          send({
            type: "status",
            message: "Generating X posts from research findings...",
          });

          const { data: agentSettings } = await supabase
            .from("agent_settings")
            .select("auto_add_to_content_machine")
            .eq("user_id", actingUserId)
            .single();

          const autoAdd = agentSettings?.auto_add_to_content_machine || false;

          const postSystemPrompt = [
            voicePrompt ? `Tone of voice: ${voicePrompt}` : "",
            `You write viral X (Twitter) posts based on research findings.
- Write like a real human, do not overuse emojis or dots
- Make blank lines between separate logical parts
- No hashtags unless asked
- Be opinionated, specific, and conversational
- Instead of "—", use "-" if you need to create a dash
- Do NOT start a post with 'hot take' or similarly`,
          ]
            .filter(Boolean)
            .join("\n\n");

          const postUserPrompt = `Based on the following research, generate exactly 3 unique X posts. Each should cover a different angle or insight from the research.

Original research topic/request:
${prompt}

Research findings:
${researchResult}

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
              `[x-agent] xAI post gen failed, falling back:`,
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
                "[x-agent] Post gen fallback also failed:",
                fbError,
              );
            }
          }

          if (posts.length === 0) {
            posts = [
              {
                title: "Research Summary",
                content: researchResult.slice(0, 280),
              },
            ];
          }

          // Insert posts and stream them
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
              run_id: run.id,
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
                  user_id: actingUserId,
                  title: post.title,
                  content: post.content,
                  scheduled_date: scheduledDate.toISOString(),
                  from_agent: true,
                });
                insertData.added_to_content_machine = true;
                insertData.generated_post_id = generatedPost.id;
              } catch (e) {
                console.warn(
                  `[x-agent] Failed to auto-add post to content machine:`,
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

        // Update run status to completed
        await supabase
          .from("agent_runs")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
          })
          .eq("id", run.id);

        send({
          type: "completed",
          runId: run.id,
          postCount,
        });

        closeStream();
      } catch (error) {
        const errMsg =
          error instanceof Error ? error.message : "Agent run failed";
        const isTerminated =
          error instanceof Error && error.message === "terminated";

        if (isTerminated) {
          // Route timed out but Gemini continues (background: true).
          // Do NOT mark the run as failed — leave as "running" for reconnect/polling.
          console.warn(
            "[x-agent] Outer catch: stream terminated (route timeout) — leaving run as running",
          );
          closeStream();
          return;
        }

        console.error("[x-agent] Run failed:", errMsg);

        // Try to mark the run as failed in DB (run may not exist yet if error was early)
        try {
          const cronSecret = request.headers.get("x-cron-secret");
          const internalUserId = request.headers.get("x-agent-user-id");
          const isInternalCronRequest =
            cronSecret &&
            internalUserId &&
            process.env.CRON_SECRET &&
            cronSecret === process.env.CRON_SECRET;
          const supabase = isInternalCronRequest
            ? await createServiceClient()
            : await createClient();

          let actingUserId = internalUserId || null;

          if (!isInternalCronRequest) {
            const {
              data: { user },
            } = await supabase.auth.getUser();
            actingUserId = user?.id || null;
          }

          if (actingUserId) {
            // Find latest running run for this user and mark it failed
            await supabase
              .from("agent_runs")
              .update({
                status: "failed",
                error_message: errMsg,
                completed_at: new Date().toISOString(),
              })
              .eq("user_id", actingUserId)
              .eq("status", "running")
              .order("created_at", { ascending: false })
              .limit(1);
          }
        } catch {
          // Best-effort
        }

        send({ type: "error", message: errMsg });
        closeStream();
      }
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
 * Consume the Gemini Deep Research SSE stream.
 * Handles ALL Interactions API event types:
 *   interaction.start, interaction.complete, interaction.status_update
 *   content.start, content.delta, content.stop
 *   error
 * Delta types: text, thought_summary, google_search_call,
 *   google_search_result, url_context_call, url_context_result, thought_signature
 */
async function consumeGeminiStream(
  response: Response,
  send: (data: object) => void,
  onStreamState: (
    steps: string[],
    stepSources: { url: string; title: string }[][],
    interactionId?: string,
    lastEventId?: string,
  ) => Promise<void>,
  initialSources: ResearchSource[] = [],
): Promise<{
  text: string;
  thinkingSteps: string[];
  stepSourcesAccum: { url: string; title: string }[][];
  searchSources: { url: string; title: string }[];
}> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No response body from Gemini");

  const decoder = new TextDecoder();
  let buffer = "";
  let resultText = "";
  const thinkingSteps: string[] = [];
  const stepSourcesAccum: { url: string; title: string }[][] = [];
  const searchSources: { url: string; title: string }[] = [];
  // Sources accumulated between thinking steps — flushed with each thought_summary
  const pendingSources: { url: string; title: string }[] = [...initialSources];
  const deltaTypeCounts: Record<string, number> = {};
  let interactionId = "";
  let lastEventId = "";

  while (true) {
    const { done, value } = await reader.read();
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

        // Track event_id for reconnection
        if (event.event_id) {
          lastEventId = event.event_id;
          onStreamState([], [], undefined, lastEventId).catch(() => {});
        }

        switch (eventType) {
          // ── interaction.start ──
          case "interaction.start": {
            interactionId = event.interaction?.id || "";
            console.log(
              `[gemini-stream] interaction started: ${interactionId}`,
            );
            if (interactionId) {
              onStreamState(
                thinkingSteps,
                stepSourcesAccum,
                interactionId,
                lastEventId,
              ).catch(() => {});
            }
            break;
          }

          // ── interaction.complete ──
          // Per docs: outputs are empty to reduce payload.
          // Result text comes from preceding content.delta text events.
          case "interaction.complete": {
            const status = event.interaction?.status || "completed";
            console.log(
              `[gemini-stream] interaction.complete status=${status}`,
            );
            shouldBreak = true;
            break;
          }

          // ── interaction.status_update ──
          case "interaction.status_update": {
            const status = event.status || event.interaction?.status || "";
            console.log(`[gemini-stream] status_update: ${status}`);
            if (status === "failed" || status === "cancelled") {
              throw new Error(`Gemini interaction ${status}`);
            }
            if (status === "incomplete") {
              console.warn("[gemini-stream] interaction incomplete");
              shouldBreak = true;
            }
            // in_progress, requires_action — continue reading
            break;
          }

          // ── content.start ──
          case "content.start": {
            // Signals the beginning of a content block; no action needed
            break;
          }

          // ── content.delta ──
          case "content.delta": {
            if (!event.delta) break;
            const deltaType = event.delta.type || "";
            deltaTypeCounts[deltaType] = (deltaTypeCounts[deltaType] || 0) + 1;

            switch (deltaType) {
              case "thought_summary": {
                const thought =
                  event.delta.content?.text || event.delta.text || "";
                if (thought) {
                  thinkingSteps.push(thought);
                  if (stepSourcesAccum.length === 0) {
                    // First step gets any pre-step sources
                    console.log(
                      `[gemini-stream] First step: assigning ${pendingSources.length} buffered sources`,
                    );
                    stepSourcesAccum.push([...pendingSources]);
                  } else {
                    // Finalize previous step's sources from pendingSources
                    const prevIdx = stepSourcesAccum.length - 1;
                    for (const s of pendingSources) {
                      if (
                        !stepSourcesAccum[prevIdx].some((x) => x.url === s.url)
                      ) {
                        stepSourcesAccum[prevIdx].push(s);
                      }
                    }
                    stepSourcesAccum.push([]); // new step starts empty
                  }
                  pendingSources.length = 0; // flush
                  // Persist steps + sources to DB so they survive page reloads
                  onStreamState(
                    thinkingSteps,
                    stepSourcesAccum,
                    undefined,
                    lastEventId,
                  ).catch(() => {});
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
                console.log(
                  `[gemini-stream] google_search_result: ${results.length} results, delta keys: ${Object.keys(event.delta || {}).join(",")}`,
                  results.length === 0
                    ? JSON.stringify(event.delta).slice(0, 500)
                    : `first: ${JSON.stringify(results[0]).slice(0, 200)}`,
                );
                for (const r of results) {
                  const url = r.url;
                  const title = r.title || r.url; // fallback title to URL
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
                      // Stream source to the active step in real-time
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
                  send({
                    type: "status",
                    message: `Reading: ${u}`,
                  });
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
                      // Stream source to the active step in real-time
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
                // Internal thought signature — skip
                break;
              default:
                console.log(
                  `[gemini-stream] unhandled delta type=${deltaType}`,
                  JSON.stringify(event).slice(0, 400),
                );
            }
            break;
          }

          // ── content.stop ──
          case "content.stop": {
            // Signals end of a content block; no action needed
            break;
          }

          // ── error ──
          case "error": {
            const errMsg = event.error?.message || "Unknown Gemini error";
            const errCode = event.error?.code || "unknown";
            console.error(
              `[gemini-stream] error event: code=${errCode} msg=${errMsg}`,
            );
            throw new Error(`Gemini error (${errCode}): ${errMsg}`);
          }

          default:
            console.log(
              `[gemini-stream] unhandled event_type=${eventType}`,
              JSON.stringify(event).slice(0, 400),
            );
        }
      } catch (parseErr) {
        // Re-throw intentional errors (from error/status handlers)
        if (
          parseErr instanceof Error &&
          parseErr.message.startsWith("Gemini")
        ) {
          throw parseErr;
        }
        // Skip unparseable lines
      }

      if (shouldBreak) break;
    }
    if (shouldBreak) break;
  }

  console.log(
    `[gemini-stream] Stream finished. Delta types: ${JSON.stringify(deltaTypeCounts)}. Steps: ${thinkingSteps.length}. StepSources: ${stepSourcesAccum.map((s) => s.length)}. SearchSources: ${searchSources.length}. Pending: ${pendingSources.length}`,
  );
  return { text: resultText, thinkingSteps, stepSourcesAccum, searchSources };
}

/**
 * Resolve vertexaisearch.cloud.google.com redirect URLs to their actual destinations.
 */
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
        if (location) return location;
        return url;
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
        return parsed.posts
          .filter(
            (p: { title?: string; content?: string }) => p.title && p.content,
          )
          .slice(0, 3);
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
  if (posts.length > 0) return posts.slice(0, 3);

  const content = text.trim();
  if (content) {
    return [
      {
        title: content
          .slice(0, 40)
          .replace(/[^a-zA-Z0-9 ]/g, "")
          .trim(),
        content,
      },
    ];
  }

  return [];
}
