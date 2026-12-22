import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aiConfigured, analyzeMeal, coachStream, suggestMeals, describeError, schemas } from "./ai.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const HOURLY_LIMIT = Number(process.env.AI_HOURLY_LIMIT) || 60;

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; connect-src 'self' https://api.anthropic.com https://world.openfoodfacts.org https://search.openfoodfacts.org; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});
app.use(express.static(path.join(here, "public")));
app.use("/api", express.json({ limit: "12mb" }));

app.get("/api/status", (_req, res) => res.json({ ai: aiConfigured() }));

// Saatlik istek sınırı: yanlışlıkla yüksek fatura çıkmasını önler.
let recent = [];
function limit(_req, res, next) {
  const now = Date.now();
  recent = recent.filter((t) => now - t < 3_600_000);
  if (recent.length >= HOURLY_LIMIT) {
    return res.status(429).json({ error: "Saatlik yapay zekâ sınırına ulaşıldı. Biraz sonra tekrar deneyin." });
  }
  recent.push(now);
  next();
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Geçersiz istek." });
    req.input = result.data;
    next();
  };
}

app.post("/api/analyze", validate(schemas.analyze), limit, async (req, res) => {
  res.json(await analyzeMeal(req.input));
});

app.post("/api/suggest", validate(schemas.suggest), limit, async (req, res) => {
  res.json(await suggestMeals(req.input));
});

// Yanıt satır satır JSON olarak akar: {"t": "metin"} ... {"done": true} veya {"error": "..."}
app.post("/api/coach", validate(schemas.coach), limit, async (req, res) => {
  const stream = coachStream(req.input);
  res.on("close", () => stream.abort());
  const send = (obj) => {
    if (!res.headersSent) res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" });
    res.write(JSON.stringify(obj) + "\n");
  };
  try {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") send({ t: event.delta.text });
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") send({ error: "Koç bu konuda yardımcı olamıyor." });
    else send({ done: true });
    res.end();
  } catch (err) {
    if (res.destroyed) return;
    if (!res.headersSent) throw err;
    send({ error: describeError(err).message });
    res.end();
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Bulunamadı." }));

app.use((err, _req, res, _next) => {
  if (res.headersSent) return res.end();
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Fotoğraf çok büyük." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Geçersiz istek." });
  const { status, message, code } = describeError(err);
  console.error(`[${status}]`, err.message);
  res.status(status).json({ error: message, code });
});

const server = app.listen(PORT, HOST, (err) => {
  if (err) {
    console.error(err.code === "EADDRINUSE" ? `${PORT} portu kullanımda. .env içinde PORT değerini değiştirin.` : err.message);
    process.exit(1);
  }
  console.log(`FitBetter hazır: http://localhost:${server.address().port}`);
  if (!aiConfigured()) console.log("Yapay zekâ kapalı: .env dosyasına ANTHROPIC_API_KEY ekleyin. Diğer özellikler çalışır.");
});
