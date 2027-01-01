const DEFAULT_TRANSCRIPTION_MODEL = "whisper-1";
const MAX_TRANSCRIPTION_BYTES = 10_000_000;

const extensionForMimeType = (mimeType) => {
  const normalized = String(mimeType || "").toLowerCase();
  if (normalized.includes("mp4") || normalized.includes("m4a")) return "m4a";
  if (normalized.includes("ogg")) return "ogg";
  if (normalized.includes("mpeg") || normalized.includes("mp3")) return "mp3";
  if (normalized.includes("wav")) return "wav";
  return "webm";
};

const providerError = (
  message,
  code = "AI_TRANSCRIPTION_FAILED",
  statusCode = 502,
  retryable = true,
) => Object.assign(new Error(message), { code, statusCode, retryable });

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function createTranscriptionForm(audioBytes, mimeType, model) {
  const form = new FormData();
  form.append("model", model);
  form.append("language", "fa");
  form.append("temperature", "0");
  form.append("response_format", "json");
  form.append(
    "prompt",
    "فروش کفش به فارسی. واژه‌های احتمالی: نوروزی، کد کفش، سایز، درهم، راننده. فقط آنچه در صوت شنیده می‌شود را بنویس و نام یا عدد حدس نزن.",
  );
  form.append(
    "file",
    new Blob([audioBytes], { type: mimeType }),
    `sale-recording.${extensionForMimeType(mimeType)}`,
  );
  return form;
}

export async function transcribeAudio(audioBytes, mimeType = "audio/webm") {
  if (!Buffer.isBuffer(audioBytes) || !audioBytes.length)
    throw providerError(
      "No voice recording was received.",
      "INVALID_AUDIO",
      400,
      false,
    );
  if (audioBytes.length > MAX_TRANSCRIPTION_BYTES)
    throw providerError(
      "The voice recording is too large. Keep it under 45 seconds.",
      "AUDIO_TOO_LARGE",
      413,
      false,
    );
  if (!String(mimeType).toLowerCase().startsWith("audio/"))
    throw providerError(
      "The uploaded file is not a supported voice recording.",
      "INVALID_AUDIO",
      415,
      false,
    );

  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey)
    throw providerError(
      "AI is not configured. Add AI_API_KEY to Accounting_App/.env.",
      "AI_NOT_CONFIGURED",
      503,
      false,
    );

  const model =
    process.env.AI_TRANSCRIPTION_MODEL || DEFAULT_TRANSCRIPTION_MODEL;
  const baseUrl = String(
    process.env.AI_BASE_URL || "https://api.gapgpt.app/v1",
  ).replace(/\/$/, "");
  const timeoutMs = Math.max(
    5_000,
    Number(process.env.AI_TRANSCRIPTION_TIMEOUT_MS || 60_000),
  );
  let response;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await fetch(`${baseUrl}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: createTranscriptionForm(audioBytes, mimeType, model),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok || ![429, 502, 503, 504].includes(response.status)) break;
      if (attempt < 2) {
        await response.arrayBuffer().catch(() => undefined);
        await wait(500 * (attempt + 1));
      }
    } catch (error) {
      if (["TimeoutError", "AbortError"].includes(String(error?.name)))
        throw providerError(
          `Voice transcription did not respond within ${Math.round(timeoutMs / 1000)} seconds. Please try again.`,
          "AI_TRANSCRIPTION_TIMEOUT",
          504,
        );
      if (attempt < 2) await wait(500 * (attempt + 1));
    }
  }

  if (!response)
    throw providerError(
      "Temporary connection to GapGPT failed after 3 attempts. Please try recording again.",
      "AI_TRANSCRIPTION_UNAVAILABLE",
      503,
      true,
    );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok)
    throw providerError(
      payload?.error?.message ||
        `Voice transcription failed with status ${response.status}.`,
    );
  const text = String(payload?.text || "").trim();
  if (!text)
    throw providerError(
      "No speech was detected. Please record the sale again.",
      "NO_SPEECH_DETECTED",
      422,
      false,
    );
  return { text, model };
}
