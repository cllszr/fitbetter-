// Sunucusuz yayında yapay zekâ: istekler kullanıcının kendi anahtarıyla doğrudan cihazından gider.
// Anahtar yalnızca o cihazda durur; bu dosyaya veya depoya asla anahtar yazılmaz.
import "./csp.js";
import Anthropic from "@anthropic-ai/sdk";
import { createAI, describeError, UserError } from "./ai-core.js";

export function connect({ key, model }) {
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 120_000 });
  const ai = createAI(client, model);
  const guard = async (signal, fn) => {
    try {
      return await fn();
    } catch (e) {
      if (signal?.aborted) throw new DOMException("İptal edildi", "AbortError");
      throw new Error(describeError(e).message);
    }
  };
  return {
    /** Ücretsiz bir istekle anahtarı ve modeli doğrular. */
    test: () => guard(null, () => client.models.retrieve(model)),
    analyze: (input, signal) => guard(signal, () => ai.analyzeMeal(input, signal)),
    suggest: (input, signal) => guard(signal, () => ai.suggestMeals(input, signal)),
    coach: (input, signal, onText) =>
      guard(signal, async () => {
        const stream = ai.coachStream(input, signal);
        stream.on("text", onText);
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") throw new UserError(422, "Koç bu konuda yardımcı olamıyor.");
      }),
  };
}
