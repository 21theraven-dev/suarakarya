export type VoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
export type TtsModel = "gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts";
export type PauseCadence = "natural" | "ekspresif";

export interface VoiceOption {
  id: VoiceName;
  label: string;
  character: string;
  recommendedFor: string;
}

export interface StylePreset {
  id: string;
  label: string;
  description: string;
  stylePrompt: string;
}

export interface ScriptBeat {
  index: number;
  text: string;
  role: "Pembuka · Hook" | "Edukasi Inti" | "Penutup · Ajakan";
  intonationCue: string;
  commaCount: number;
  endMark: "." | "?" | "!" | "";
  wordCount: number;
  estimatedSeconds: number;
}

export interface ScriptMetrics {
  wordCount: number;
  charCount: number;
  sentenceCount: number;
  commaCount: number;
  estimatedSeconds: number;
}

export interface SavedTake {
  id: string;
  createdAt: string;
  voiceName: VoiceName;
  model: TtsModel;
  presetLabel: string;
  scriptText: string;
  stylePrompt: string;
  audioBase64: string;
  durationSeconds: number;
  peaks: number[];
}

export const DEFAULT_SCRIPT =
  "Sudah tidur 8 jam, tapi masih merasa lelah? Mungkin kamu melakukan kesalahan ini. Tidur bukan cuma soal berapa lama kamu memejamkan mata, tapi juga kualitasnya. Hindari bermain HP sebelum tidur, kurangi kafein pada sore hari, dan usahakan tidur serta bangun di waktu yang sama. Ingat, tubuh membutuhkan istirahat berkualitas untuk memulihkan energi dan menjaga konsentrasi. Jangan tunggu tubuhmu kelelahan baru peduli. Simpan video ini dan mulai perbaiki pola tidurmu malam ini!";

export const DEFAULT_STYLE_INSTRUCTION =
  "Gaya bicara sehari-hari Bahasa Indonesia yang natural, santai, ramah, dan tidak kaku. Gunakan intonasi layaknya seorang kreator konten edukasi kesehatan di TikTok atau Instagram Reels yang sedang mengobrol santai dengan audiensnya. Berikan jeda sejenak di setiap tanda titik atau koma, berikan penekanan nada bertanya yang natural pada kalimat pembuka, dan akhiri dengan nada yang persuasif serta bersemangat pada kalimat terakhir.";

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "Kore",
    label: "Kore",
    character: "Hangat, Jernih & Akrab",
    recommendedFor: "Kreator edukasi kesehatan & lifestyle",
  },
  {
    id: "Zephyr",
    label: "Zephyr",
    character: "Ringan, Ramah & Segar",
    recommendedFor: "Reels santai & tips harian",
  },
  {
    id: "Puck",
    label: "Puck",
    character: "Ekspresif, Lincah & Antusias",
    recommendedFor: "Hook cepat & ajakan CTA kuat",
  },
  {
    id: "Charon",
    label: "Charon",
    character: "Tenang, Dalam & Meyakinkan",
    recommendedFor: "Edukasi medis & penjelasan mendalam",
  },
  {
    id: "Fenrir",
    label: "Fenrir",
    character: "Tegas, Berkarakter & Mantap",
    recommendedFor: "Narasi opini & pengingat kebiasaan",
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "tiktok-edukasi",
    label: "Kreator Edukasi TikTok / Reels",
    description: "Santai, ramah, jeda di koma/titik, hook bertanya, dan penutup persuasif.",
    stylePrompt: DEFAULT_STYLE_INSTRUCTION,
  },
  {
    id: "obrolan-akrab",
    label: "Obrolan Santai & Hangat",
    description: "Seperti bercerita ke teman dekat dengan tempo rileks dan empatik.",
    stylePrompt:
      "Gaya bicara Bahasa Indonesia sehari-hari yang sangat hangat, empatik, dan akrab seperti mengobrol santai bersama sahabat. Beri jeda napas natural pada setiap koma dan titik, serta akhiri dengan ajakan yang tulus dan ramah.",
  },
  {
    id: "hook-energik",
    label: "Cepat, Segar & Persuasif",
    description: "Ritme lebih hidup untuk retensi penonton 3 detik pertama di video pendek.",
    stylePrompt:
      "Intonasi kreator video pendek Indonesia yang dinamis, lincah, ramah, dan artikulasi jelas. Tekankan kalimat tanya pembuka agar memancing rasa ingin tahu, jaga jeda singkat yang rapi di tanda baca, dan tutup dengan energi persuasif yang tinggi.",
  },
  {
    id: "tenang-informatif",
    label: "Tenang & Menenangkan",
    description: "Cocok untuk konten malam hari, kualitas tidur, dan relaksasi.",
    stylePrompt:
      "Suara Bahasa Indonesia yang tenang, lembut, ramah, dan menenangkan namun tetap natural seperti kreator edukasi kesehatan malam hari. Beri jeda yang nyaman di setiap koma dan titik, lalu tutup dengan ajakan positif yang hangat.",
  },
];

export function splitIntoSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?]+(?:[.!?]+|$)/g);
  if (!matches) return [cleaned];
  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

export function analyzeScriptBeats(
  text: string,
  cadence: PauseCadence = "natural"
): ScriptBeat[] {
  const sentences = splitIntoSentences(text);
  const pauseFactor = cadence === "ekspresif" ? 1.18 : 1.0;

  return sentences.map((sentence, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === sentences.length - 1 && sentences.length > 1;
    const commaCount = (sentence.match(/,/g) || []).length;
    const lastChar = sentence.slice(-1);
    const endMark: ScriptBeat["endMark"] =
      lastChar === "?" || lastChar === "!" || lastChar === "." ? lastChar : "";
    const words = sentence.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    let role: ScriptBeat["role"] = "Edukasi Inti";
    let intonationCue = "Nada ngobrol santai, jeda sejenak di setiap koma dan titik";

    if (isFirst) {
      role = "Pembuka · Hook";
      intonationCue =
        endMark === "?"
          ? "Penekanan nada bertanya yang natural, memancing perhatian"
          : "Pembuka akrab & ramah untuk menarik perhatian audiens";
    } else if (isLast) {
      role = "Penutup · Ajakan";
      intonationCue = "Nada persuasif, hangat, dan bersemangat di akhir kalimat";
    } else if (commaCount >= 2) {
      intonationCue = "Ritme bertahap dengan jeda singkat di tiap koma";
    }

    // Average Indonesian conversational creator pace: ~2.35 words/sec + punctuation pauses
    const baseSpeechSec = wordCount / 2.35;
    const pauseSec = (commaCount * 0.25 + (endMark ? 0.42 : 0.2)) * pauseFactor;
    const estimatedSeconds = Math.max(1.2, Number((baseSpeechSec + pauseSec).toFixed(1)));

    return {
      index: idx + 1,
      text: sentence,
      role,
      intonationCue,
      commaCount,
      endMark,
      wordCount,
      estimatedSeconds,
    };
  });
}

export function calculateScriptMetrics(
  text: string,
  cadence: PauseCadence = "natural"
): ScriptMetrics {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      wordCount: 0,
      charCount: 0,
      sentenceCount: 0,
      commaCount: 0,
      estimatedSeconds: 0,
    };
  }
  const beats = analyzeScriptBeats(trimmed, cadence);
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const commaCount = (trimmed.match(/,/g) || []).length;
  const estimatedSeconds = Number(
    beats.reduce((sum, b) => sum + b.estimatedSeconds, 0).toFixed(1)
  );

  return {
    wordCount,
    charCount: trimmed.length,
    sentenceCount: beats.length,
    commaCount,
    estimatedSeconds,
  };
}

export function buildDirectorStylePrompt(
  baseStyle: string,
  cadence: PauseCadence
): string {
  const cleaned = baseStyle.trim();
  if (cadence === "ekspresif") {
    return `${cleaned} Berikan jeda artikulasi yang sedikit lebih terasa pada setiap tanda koma dan titik agar pendengar mudah mencerna setiap poin.`;
  }
  return cleaned;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Computes normalized amplitude peaks [0.08..1] directly from a 16-bit PCM WAV payload.
 */
export function computeWaveformPeaks(wavBase64: string, barCount = 48): number[] {
  if (!wavBase64 || barCount <= 0) return Array.from({ length: Math.max(0, barCount) }, () => 0.15);
  try {
    const bytes = decodeBase64ToBytes(wavBase64);
    const headerSize = bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 ? 44 : 0;
    const pcmByteLength = bytes.length - headerSize;
    const sampleCount = Math.floor(pcmByteLength / 2);
    if (sampleCount < barCount) {
      return Array.from({ length: barCount }, () => 0.2);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset + headerSize, sampleCount * 2);
    const samplesPerBar = Math.floor(sampleCount / barCount);
    const rawPeaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * samplesPerBar;
      const end = i === barCount - 1 ? sampleCount : start + samplesPerBar;
      const step = Math.max(1, Math.floor((end - start) / 64));
      let maxAmp = 0;
      for (let s = start; s < end; s += step) {
        const val = Math.abs(view.getInt16(s * 2, true)) / 32768;
        if (val > maxAmp) maxAmp = val;
      }
      rawPeaks.push(maxAmp);
    }

    const globalMax = Math.max(...rawPeaks, 0.05);
    return rawPeaks.map((p) => Number(Math.max(0.1, Math.min(1, p / globalMax)).toFixed(3)));
  } catch {
    return Array.from({ length: barCount }, () => 0.2);
  }
}

export function estimateWavDurationSeconds(wavBase64: string): number {
  try {
    const bytes = decodeBase64ToBytes(wavBase64);
    if (bytes.length <= 44) return 0;
    // Check RIFF byteRate at offset 28 (uint32 LE) if present, else fallback 24kHz * 2 bytes
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const byteRate = view.getUint32(28, true);
      if (byteRate > 0) {
        return Number(((bytes.length - 44) / byteRate).toFixed(1));
      }
    }
    return Number(((bytes.length - 44) / 48000).toFixed(1));
  } catch {
    return 0;
  }
}
