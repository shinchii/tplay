/**
 * Cloudflare Pages Function: POST /api/voice
 * Transcribes short 16 kHz mono WAV audio from TPlay Auto using Groq Whisper Large v3 Turbo.
 * Secret env var required in Cloudflare Pages: GROQ_API_KEY
 */
const HALLUCINATIONS = [
  "cảm ơn các bạn đã theo dõi",
  "cảm ơn đã xem",
  "hãy subscribe",
  "đăng ký kênh",
  "subtitles by",
  "thank you",
  "thanks for watching",
];

export async function onRequestPost(context) {
  const apiKey = context.env?.GROQ_API_KEY;
  if (!apiKey) {
    return json({ ok: false, error: "not_configured" }, 503);
  }

  let audioBuf;
  try {
    audioBuf = await context.request.arrayBuffer();
  } catch {
    return json({ ok: false, error: "bad_body" }, 400);
  }

  if (!audioBuf || audioBuf.byteLength < 1000 || audioBuf.byteLength > 1_600_000) {
    return json({ ok: false, error: "invalid_audio_size" }, 400);
  }

  const form = new FormData();
  form.append("file", new Blob([audioBuf], { type: "audio/wav" }), "voice.wav");
  form.append("model", "whisper-large-v3-turbo");
  form.append("language", "vi");
  form.append("temperature", "0");
  form.append("response_format", "json");
  form.append(
    "prompt",
    "Mở bài hát, mở video YouTube, chỉ đường đến, dẫn đường tới, gọi điện thoại, tạm dừng, phát tiếp, bài tiếp theo, Vietmap, Google Maps, Zing MP3, Sơn Tùng M-TP, MCK.",
  );

  let groqRes;
  try {
    groqRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
  } catch (e) {
    return json({ ok: false, error: "upstream_network" }, 502);
  }

  if (groqRes.status === 429) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }
  if (!groqRes.ok) {
    return json({ ok: false, error: `upstream_${groqRes.status}` }, 502);
  }

  let data;
  try {
    data = await groqRes.json();
  } catch {
    return json({ ok: false, error: "bad_upstream_json" }, 502);
  }

  let text = (data?.text || "").trim();
  const lower = text.toLowerCase();
  if (!text || HALLUCINATIONS.some((h) => lower.includes(h))) {
    text = "";
  }

  return json({ ok: true, text }, 200);
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
