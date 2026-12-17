/**
 * aiAssistModel.ts — runs the AI helper prompt on the model the server is set up for.
 *
 * Amazon Bedrock (Converse API) is used when AI_ASSIST_PROVIDER=bedrock. It signs in with a
 * Bedrock API key, so no extra packages are needed:
 *   AI_ASSIST_PROVIDER=bedrock
 *   BEDROCK_API_KEY=...            (Bedrock console -> API keys)
 *   BEDROCK_REGION=us-east-1       (optional)
 *   BEDROCK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0   (optional; use an inference profile id)
 *
 * Otherwise the OpenAI-compatible setup is used (AI_ASSIST_API_KEY, AI_ASSIST_BASE_URL, AI_ASSIST_MODEL).
 */

type Message = { role: "system" | "user"; content: string };

export function aiAssistProvider(): "bedrock" | "openai" {
  return process.env.AI_ASSIST_PROVIDER?.toLowerCase() === "bedrock" ? "bedrock" : "openai";
}

/** True when the server has what it needs to answer. */
export function isAiAssistConfigured(): boolean {
  return aiAssistProvider() === "bedrock" ? !!process.env.BEDROCK_API_KEY : !!process.env.AI_ASSIST_API_KEY;
}

/** Returns the model's answer, or throws when the model could not answer. */
export async function runAiAssist(messages: Message[], maxTokens = 500): Promise<string> {
  const timeout = AbortSignal.timeout(30_000);

  if (aiAssistProvider() === "bedrock") {
    const region = process.env.BEDROCK_REGION || "us-east-1";
    const modelId = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";
    const system = messages.filter((m) => m.role === "system").map((m) => ({ text: m.content }));
    const turns = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: "user" as const, content: [{ text: m.content }] }));
    const response = await fetch(
      `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.BEDROCK_API_KEY}` },
        body: JSON.stringify({
          system,
          messages: turns,
          inferenceConfig: { maxTokens, temperature: 0.3 },
        }),
        signal: timeout,
      },
    );
    if (!response.ok) throw new Error(`Bedrock error ${response.status}`);
    const data = (await response.json()) as {
      output?: { message?: { content?: Array<{ text?: string }> } };
    };
    return (data.output?.message?.content ?? []).map((part) => part.text ?? "").join("").trim();
  }

  const baseUrl = (process.env.AI_ASSIST_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AI_ASSIST_API_KEY}` },
    body: JSON.stringify({
      model: process.env.AI_ASSIST_MODEL || "gpt-4o-mini",
      messages,
      temperature: 0.3,
      max_tokens: maxTokens,
    }),
    signal: timeout,
  });
  if (!response.ok) throw new Error(`Model error ${response.status}`);
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return String(data?.choices?.[0]?.message?.content ?? "").trim();
}
