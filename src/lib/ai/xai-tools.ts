/**
 * Direct xAI Responses API client with built-in tool support (x_search).
 * Tools are only supported via /v1/responses (not chat/completions).
 * This replicates the Grok widget workflow: reason → search X → generate.
 */

const XAI_BASE_URL = "https://api.x.ai";
const XAI_RESPONSES_URL = `${XAI_BASE_URL}/v1/responses`;
const XAI_FILES_URL = `${XAI_BASE_URL}/v1/files`;

interface XAIToolConfig {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResponsesInput = any;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface ResponsesAPIResponse {
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  output: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  usage?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

/**
 * Upload a file to xAI's Files API for use with attachment_search.
 * Returns the file ID that can be referenced in Responses API input.
 */
export async function uploadFileToXAI(
  buffer: ArrayBuffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("XAI_API_KEY not set");

  const formData = new FormData();
  const blob = new Blob([buffer], { type: mimeType });
  formData.append("file", blob, filename);
  formData.append("purpose", "assistants");

  console.log(
    `[xai-files] Uploading ${filename} (${mimeType}, ${buffer.byteLength} bytes)`,
  );

  const response = await fetch(XAI_FILES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[xai-files] Upload error ${response.status}:`, errorText);
    throw new Error(`xAI file upload error: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  console.log(`[xai-files] Uploaded ${filename}, file_id: ${data.id}`);
  return data.id;
}

/**
 * Delete a file from xAI's Files API.
 */
export async function deleteFileFromXAI(fileId: string): Promise<void> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return;

  try {
    await fetch(`${XAI_FILES_URL}/${fileId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    console.log(`[xai-files] Deleted file ${fileId}`);
  } catch (e) {
    console.warn(`[xai-files] Failed to delete file ${fileId}:`, e);
  }
}

export async function callXAIWithTools({
  model = "grok-4-1-fast-reasoning",
  system,
  prompt,
  tools = [],
  temperature = 0.9,
  fileIds = [],
}: {
  model?: string;
  system?: string;
  prompt: string;
  tools?: XAIToolConfig[];
  temperature?: number;
  fileIds?: string[];
}): Promise<{ content: string; reasoning?: string; usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } }> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("XAI_API_KEY not set");

  // Responses API uses "input" (string or array of messages)
  const input: ResponsesInput[] = [];
  if (system) {
    input.push({ role: "system", content: system });
  }

  // If file IDs are provided, use content array format with input_file entries
  if (fileIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contentParts: any[] = [
      { type: "input_text", text: prompt },
      ...fileIds.map((id) => ({ type: "input_file", file_id: id })),
    ];
    input.push({ role: "user", content: contentParts });
    console.log(`[xai-tools] Attaching ${fileIds.length} files to request`);
  } else {
    input.push({ role: "user", content: prompt });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: Record<string, any> = {
    model,
    input,
    temperature,
  };

  if (tools.length > 0) {
    body.tools = tools;
  }

  console.log(
    `[xai-tools] calling ${model} via Responses API with ${tools.length} tools`,
  );
  console.log(`[xai-tools] tools payload:`, JSON.stringify(body.tools));

  const response = await fetch(XAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[xai-tools] API error ${response.status}:`, errorText);
    throw new Error(`xAI API error: ${response.status} ${errorText}`);
  }

  const data = (await response.json()) as ResponsesAPIResponse;

  if (data.usage) {
    console.log(`[xai-tools] usage:`, JSON.stringify(data.usage));
  }

  // Extract text content and reasoning from the output array
  let content = "";
  let reasoning = "";

  for (const item of data.output || []) {
    if (item.type === "message" && item.content) {
      for (const part of item.content) {
        if (part.type === "output_text" || part.type === "text") {
          content += part.text || "";
        }
      }
    }
    if (item.type === "reasoning") {
      reasoning += item.content || item.text || "";
    }
  }

  if (!content) {
    // Fallback: try to get content from any text field
    console.log(
      `[xai-tools] raw output:`,
      JSON.stringify(data.output?.slice(0, 2)),
    );
  }

  // Strip Grok citation/render artifacts like <grok:render type="...">...</grok:render>
  content = content.replace(/<grok:[^>]*>[\s\S]*?<\/grok:[^>]*>/g, "").trim();

  return { content, reasoning, usage: data.usage };
}

// Built-in tool configs for Responses API
export const xSearchTool = (
  options: {
    allowed_x_handles?: string[];
    excluded_x_handles?: string[];
    from_date?: string;
    to_date?: string;
  } = {},
): XAIToolConfig => ({
  type: "x_search",
  ...options,
});

export const liveSearchTool = (): XAIToolConfig[] => [
  { type: "x_search" },
];
