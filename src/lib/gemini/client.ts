import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY || "" });

export async function generateImageWithGemini(
  prompt: string,
  postContent?: string
): Promise<string> {
  const imagePrompt = postContent
    ? `Create an engaging social media image for this post: "${postContent}". Style: ${
        prompt || "Modern, clean, professional"
      }`
    : prompt;

  const interaction = await ai.interactions.create({
    model: "gemini-3-pro-image-preview",
    input: imagePrompt,
    response_modalities: ["image"],
  });

  for (const output of interaction.outputs || []) {
    if (output.type === "image" && output.data) {
      return `data:${output.mime_type || "image/png"};base64,${output.data}`;
    }
  }

  return "";
}
