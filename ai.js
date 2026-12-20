import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAI, UserError } from "./src/ai-core.js";
export { describeError, schemas } from "./src/ai-core.js";

export function aiConfigured() {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return true;
  const dir = process.platform === "win32" && process.env.APPDATA
    ? path.join(process.env.APPDATA, "Anthropic")
    : path.join(os.homedir(), ".config", "anthropic");
  return existsSync(path.join(dir, "credentials", "default.json"));
}

let ai;
function api() {
  if (!aiConfigured()) throw new UserError(503, "Yapay zekâ henüz ayarlanmadı. .env dosyasına API anahtarı ekleyin.", "ai_off");
  return (ai ??= createAI(new Anthropic({ timeout: 120_000 }), process.env.AI_MODEL || "claude-opus-5-5"));
}
export const analyzeMeal = (input) => api().analyzeMeal(input);
export const suggestMeals = (input) => api().suggestMeals(input);
export const coachStream = (input) => api().coachStream(input);
