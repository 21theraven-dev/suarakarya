// ============================================================================
// api/tts.ts — Vercel Serverless Function
// ----------------------------------------------------------------------------
// Menghasilkan audio MP3 Bahasa Indonesia yang NATURAL (bukan robotik) via:
//   1. PRIMER : Microsoft Edge Neural TTS  (WebSocket)
//               - id-ID-GadisNeural  → suara wanita lembut
//               - id-ID-ArdiNeural   → suara pria berwibawa
//   2. FALLBACK: Google Translate TTS (HTTP) → tl=id
//
// REQUIRED DEPENDENCY:
//   npm install ws
//   npm install --save-dev @types/ws
//
// Tanpa dependency tersebut, fungsi ini tetap BEKERJA — otomatis fallback
// ke Google TTS (bagus untuk meminimalkan build risk di Vercel).
// ============================================================================

import crypto from "crypto";

// ---- Konstanta protokol Edge Neural TTS (publik, bukan API key berbayar) ----
const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const EDGE_HOST = "speech.platform.bing.com";
const EDGE_PATH = "/consumer/speech/synthesize/readaloud/edge/v1";
const EDGE_VERSION = "130.0.2849.68"; // Edge browser version string

// ---- Pemetaan voice dari aplikasi → nama voice neural Edge ----
const VOICE_MAP: Record<string, string> = {
  Kore: "id-ID-GadisNeural",    // wanita lembut & hangat
  Zephyr: "id-ID-GadisNeural",  // wanita ringan & segar
  Puck: "id-ID-GadisNeural",    // wanita ekspresif & lincah
  Charon: "id-ID-ArdiNeural",   // pria tenang & berwibawa
  Fenrir: "id-ID-ArdiNeural",   // pria tegas & berkarakter
};

// ---- Penyesuaian nada (pitch) per karakter suara ----
const PITCH_MAP: Record<string, string> = {
  Kore: "+0Hz",
  Zephyr: "+2Hz",
  Puck: "+3Hz",
  Charon: "-4Hz",
  Fenrir: "-3Hz",
};

// ---- Util: generate Sec-MS-GEC token untuk autentikasi Edge TTS ----
function generateSecMsGec(): string {
  // Windows file time: 100-nanosecond intervals sejak 0001-01-01 UTC
  const ticks = BigInt(Date.now()) * 10000n + 621355968000000000n;
  // Pembulatan ke bawah ke kelipatan 5 menit (3 miliar ticks)
  const rounded = ticks - (ticks % 3000000000n);
  const str = rounded.toString() + TRUSTED_CLIENT_TOKEN;
  return crypto.createHash("sha256").update(str).digest("hex").toUpperCase();
}

// ---- Util: escape XML untuk SSML ----
function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ---- Edge Neural TTS via WebSocket ----
interface EdgeOpts {
  text: string;
  voice: string;
  rate: string;
  pitch: string;
}

async function edgeTts(opts: EdgeOpts): Promise<Buffer> {
  // Dynamic require + @ts-ignore agar build Vercel tidak gagal bila `ws`
  // belum terinstal. Jika belum terinstal, kita lempar error → fallback Google.
  let WebSocket: any = null;
  try {
    // @ts-ignore
    WebSocket = require("ws");
  } catch {
    throw new Error("ws package not installed (fallback to Google TTS)");
  }

  const secMsGec = generateSecMsGec();
  const connId = crypto.randomUUID().replace(/-/g, "");
  const requestId = crypto.randomUUID().replace(/-/g, "");
  const wsUrl =
    `wss://${EDGE_HOST}${EDGE_PATH}` +
    `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
    `&Sec-MS-GEC=${secMsGec}` +
    `&Sec-MS-GEC-Version=1-${EDGE_VERSION}` +
    `&ConnectionId=${connId}`;

  return new Promise<Buffer>((resolve, reject) => {
    const ws = new WebSocket(wsUrl, {
      headers: {
        Pragma: "no-cache",
        "Cache-Control": "no-cache",
        Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
          "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0",
        "Accept-Encoding": "gzip, deflate, br",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const audioChunks: Buffer[] = [];
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {
        /* noop */
      }
      if (err) reject(err);
      else if (audioChunks.length === 0) reject(new Error("No audio received"));
      else resolve(Buffer.concat(audioChunks));
    };

    const timeout = setTimeout(
      () => finish(new Error("Edge TTS timeout")),
      20000
    );

    ws.on("open", () => {
      const timestamp = new Date().toISOString();

      // 1) Kirim konfigurasi audio (MP3 24kHz mono)
      const config = JSON.stringify({
        context: {
          synthesis: {
            audio: {
              metadataoptions: {
                sentenceBoundaryEnabled: "false",
                wordBoundaryEnabled: "false",
              },
              outputFormat: "audio-24khz-48kbitrate-mono-mp3",
            },
          },
        },
      });
      ws.send(
        `X-Timestamp:${timestamp}\r\n` +
          `Content-Type:application/json; charset=utf-8\r\n` +
          `Path:speech.config\r\n\r\n${config}`
      );

      // 2) Kirim SSML
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='id-ID'>` +
        `<voice name='${opts.voice}'>` +
        `<prosody pitch='${opts.pitch}' rate='${opts.rate}' volume='+0%'>` +
        escapeXml(opts.text) +
        `</prosody></voice></speak>`;
      ws.send(
        `X-RequestId:${requestId}\r\n` +
          `Content-Type:application/ssml+xml\r\n` +
          `X-Timestamp:${timestamp}\r\n` +
          `Path:ssml\r\n\r\n${ssml}`
      );
    });

    ws.on("message", (data: any, isBinary: boolean) => {
      if (isBinary) {
        // Frame biner: 2 byte header length (BE) + header + audio MP3
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        if (buf.length > 2) {
          const headerLen = buf.readUInt16BE(0);
          if (buf.length > 2 + headerLen) {
            const audio = buf.slice(2 + headerLen);
            if (audio.length > 0) audioChunks.push(audio);
          }
        }
      } else {
        const msg = data.toString();
        if (msg.includes("Path:turn.end")) {
          clearTimeout(timeout);
          finish();
        }
      }
    });

    ws.on("error", (err: Error) => {
      clearTimeout(timeout);
      finish(err);
    });

    ws.on("close", () => {
      clearTimeout(timeout);
      if (!settled) {
        if (audioChunks.length > 0) finish();
        else finish(new Error("WebSocket closed without audio"));
      }
    });
  });
}

// ---- Google Translate TTS (fallback HTTP) ----
async function googleTts(text: string, rate: number): Promise<Buffer> {
  // Google TTS mendukung ttsspeed 0.24 .. 1.0 (di luar itu diabaikan)
  const speed = rate >= 1.1 ? 1.0 : rate <= 0.9 ? 0.9 : 1.0;
  const maxLen = 190;
  const parts: string[] = [];
  let remaining = text.trim();

  // Pecah teks panjang jadi potongan < 190 karakter (batas Google TTS)
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      parts.push(remaining);
      break;
    }
    let cut = -1;
    for (const sep of [". ", "? ", "! ", ", ", " "]) {
      const idx = remaining.lastIndexOf(sep, maxLen);
      if (idx > 0) {
        cut = idx + sep.length;
        break;
      }
    }
    if (cut === -1) cut = maxLen;
    parts.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }

  const chunks: Buffer[] = [];
  for (const part of parts) {
    const url =
      `https://translate.google.com/translate_tts?ie=UTF-8` +
      `&q=${encodeURIComponent(part)}` +
      `&tl=id&client=tw-ob&ttsspeed=${speed}`;
    const resp = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
          "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
        Referer: "https://translate.google.com/",
        Accept: "*/*",
      },
    });
    if (!resp.ok) {
      throw new Error(`Google TTS HTTP ${resp.status}`);
    }
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > 0) chunks.push(Buffer.from(ab));
  }

  if (chunks.length === 0) throw new Error("Google TTS returned empty audio");
  return Buffer.concat(chunks);
}

// ---- Handler utama Vercel ----
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  try {
    // Vercel kadang mengirim body sebagai string → normalisasi
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    body = body || {};

    const text: string = typeof body.text === "string" ? body.text.trim() : "";
    const voiceName: string = typeof body.voice === "string" ? body.voice : "Kore";
    const rateNum: number = typeof body.rate === "number" ? body.rate : 1.0;

    if (!text) {
      res.status(400).json({ error: "Field 'text' is required." });
      return;
    }

    const edgeVoice = VOICE_MAP[voiceName] || "id-ID-GadisNeural";
    const edgePitch = PITCH_MAP[voiceName] || "+0Hz";
    const ratePct = Math.round((rateNum - 1) * 100);
    const rateStr = `${ratePct >= 0 ? "+" : ""}${ratePct}%`;

    let audio: Buffer | null = null;
    let source = "edge";

    // --- Coba Edge Neural TTS dulu ---
    try {
      audio = await edgeTts({
        text,
        voice: edgeVoice,
        rate: rateStr,
        pitch: edgePitch,
      });
      if (!audio || audio.length === 0) {
        throw new Error("Edge TTS returned empty audio");
      }
    } catch (edgeErr: any) {
      console.error("[TTS] Edge TTS gagal:", edgeErr?.message || edgeErr);
      // --- Fallback ke Google Translate TTS ---
      audio = await googleTts(text, rateNum);
      source = "google";
    }

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.setHeader("X-TTS-Source", source);
    res.status(200).send(audio);
  } catch (err: any) {
    console.error("[TTS] Handler error:", err?.message || err);
    res.status(500).json({ error: err?.message || "TTS failed" });
  }
}
