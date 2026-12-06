export const IP_OWNER = "Gazi Pollob Hussain";

export const AUTHOR_EMAILS = [
  "aikovenv@gmail.com",
  "ownitbyme@gmail.com",
  "getsetgo2me@gmail.com",
] as const;

export const AUTHOR_PHONES = ["+8801974309970", "+8801751505904"] as const;

export const PROTOCOL_SIGNATURE = "H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP";
export const ASCII_PROTOCOL_HEADER = "H_gph(theta)::UNIFIED-ALL-IN-ONE-CGP";

export const MAX_BASE64_LENGTH = 10_500_000;

export const ALLOWED_EMBEDDING_MEDIA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
]);

export const ALLOWED_LANGUAGES = new Set([
  "English",
  "Bengali",
  "Spanish",
  "French",
  "German",
  "Japanese",
  "Arabic",
]);

export const ALLOWED_EQUATION_MODES = new Set([
  "linear_differential_cgp",
  "non_linear_differential_cgp",
]);

export function normalizeLanguageName(raw: unknown): string {
  if (typeof raw !== "string") return "English";
  const trimmed = raw.trim();
  return ALLOWED_LANGUAGES.has(trimmed) ? trimmed : "English";
}

export function normalizeEquationMode(raw: unknown): string {
  if (typeof raw !== "string") return "linear_differential_cgp";
  const trimmed = raw.trim();
  return ALLOWED_EQUATION_MODES.has(trimmed)
    ? trimmed
    : "linear_differential_cgp";
}
