import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeScriptBeats,
  formatDuration,
  type SavedTake,
  type ScriptBeat,
  type VoiceName,
} from "../ utils/scriptAnalysis";

interface AudioStudioPlayerProps {
  activeTake: SavedTake | null;
  isGenerating: boolean;
  /** Nilai yang di-increment tiap kali take baru dibuat; memicu pemutaran otomatis. */
  autoPlayTrigger?: number;
}

const SPEED_OPTIONS = [0.9, 1.0, 1.1] as const;

/**
 * Pemetaan pitch (nada) berdasarkan karakter suara yang dipilih.
 * Kore: hangat & jernih, Zephyr: ringan & segar, Puck: ekspresif & lincah,
 * Charon/Fenrir: tenang & berwibawa (sedikit lebih rendah).
 */
const VOICE_PITCH: Record<VoiceName, number> = {
  Kore: 1.06,
  Zephyr: 0.94,
  Puck: 1.1,
  Charon: 0.85,
  Fenrir: 0.85,
};

/**
 * Cari suara bahasa Indonesia terbaik yang tersedia di browser.
 * Prioritas:
 *  1. Google Bahasa Indonesia (id-ID + nama mengandung "google")
 *  2. Suara dengan lang persis "id-ID"
 *  3. Suara dengan lang diawali "id"
 */
function pickIndonesianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exactGoogle = voices.find(
    (v) => v.lang === "id-ID" && /google/i.test(v.name)
  );
  if (exactGoogle) return exactGoogle;

  const exactLang = voices.find((v) => v.lang === "id-ID");
  if (exactLang) return exactLang;

  const startsWithId = voices.find(
    (v) => v.lang.toLowerCase().startsWith("id")
  );
  if (startsWithId) return startsWithId;

  return null;
}

export function AudioStudioPlayer({
  activeTake,
  isGenerating,
  autoPlayTrigger,
}: AudioStudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(() => {
    const d = activeTake?.durationSeconds;
    return Number.isFinite(d) && d! > 0 ? d! : 0;
  });
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);

  // Refs untuk sinkronisasi waktu bicara
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const playStartPositionRef = useRef<number>(0);
  const currentSentenceRef = useRef<number>(0);
  const prevAutoPlayTriggerRef = useRef<number | undefined>(autoPlayTrigger);
  const prevRateRef = useRef<number>(playbackRate);

  // Beats (kalimat) dari naskah aktif — untuk seek dan pembagian utterance
  const beats = useMemo<ScriptBeat[]>(
    () => (activeTake ? analyzeScriptBeats(activeTake.scriptText, "natural") : []),
    [activeTake?.scriptText]
  );

  // Total durasi yang ditampilkan (pakai durasi take bila tersedia)
  const displayDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : activeTake?.durationSeconds ?? 0;

  // ---- Efek: saat activeTake berubah, reset semua state & hentikan bicara ----
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setCurrentTime(0);
    const d = activeTake?.durationSeconds ?? 0;
    setDuration(Number.isFinite(d) && d > 0 ? d : 0);
    currentSentenceRef.current = 0;
    playStartPositionRef.current = 0;
    playStartTimeRef.current = performance.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTake?.id]);

  // ---- Efek: sinkronisasi currentTime via setInterval saat sedang bicara ----
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - playStartTimeRef.current) / 1000;
      const pos = playStartPositionRef.current + elapsedSec * playbackRate;
      if (pos >= displayDuration && displayDuration > 0) {
        setCurrentTime(displayDuration);
      } else {
        setCurrentTime(pos);
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [isPlaying, displayDuration, playbackRate]);

  // ---- Efek: saat playbackRate berubah di tengah pemutaran, restart dari kalimat terkini ----
  useEffect(() => {
    if (prevRateRef.current !== playbackRate && isPlaying && activeTake) {
      speakFromSentence(currentSentenceRef.current, beats);
    }
    prevRateRef.current = playbackRate;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackRate]);

  // ---- Efek: picu autoplay saat take baru dibuat ----
  useEffect(() => {
    if (
      autoPlayTrigger !== undefined &&
      autoPlayTrigger !== prevAutoPlayTriggerRef.current &&
      activeTake
    ) {
      speakFromSentence(0, beats);
    }
    prevAutoPlayTriggerRef.current = autoPlayTrigger;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayTrigger]);

  // ---- Efek: muat daftar suara (onvoiceschanged) ----
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const trigger = () => {
      // Panggil getVoices untuk memastikan daftar suara termuat.
      window.speechSynthesis.getVoices();
    };
    trigger();
    window.speechSynthesis.addEventListener("voiceschanged", trigger);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", trigger);
    };
  }, []);

  // ---- Fungsi inti: bicara mulai dari kalimat ke-N ----
  const speakFromSentence = (startSentenceIndex: number, beatsList: ScriptBeat[]) => {
    if (!activeTake || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const synth = window.speechSynthesis;

    const remainingBeats = beatsList.slice(startSentenceIndex);
    const remainingText = remainingBeats.map((b) => b.text).join(" ").trim();
    if (!remainingText) return;

    // Hitung posisi waktu (detik) mulai dari kalimat tersebut
    const startPos = beatsList
      .slice(0, startSentenceIndex)
      .reduce((sum, b) => sum + b.estimatedSeconds, 0);

    const utterance = new SpeechSynthesisUtterance(remainingText);
    utterance.lang = "id-ID";
    utterance.rate = playbackRate;
    utterance.pitch = VOICE_PITCH[activeTake.voiceName] ?? 1.0;

    const voice = pickIndonesianVoice();
    if (voice) utterance.voice = voice;

    // Set utterance ke ref sebelum cancel, agar handler lama tidak mengganggu state
    utteranceRef.current = utterance;

    utterance.onstart = () => {
      if (utteranceRef.current !== utterance) return;
      playStartTimeRef.current = performance.now();
      playStartPositionRef.current = startPos;
      currentSentenceRef.current = startSentenceIndex;
      setCurrentTime(startPos);
      setIsPlaying(true);
    };

    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      setIsPlaying(false);
      setCurrentTime(activeTake.durationSeconds || displayDuration);
    };

    utterance.onerror = (e) => {
      if (utteranceRef.current !== utterance) return;
      // "interrupted" / "canceled" adalah kondisi wajar saat kita restart bicara
      if (e.error && e.error !== "interrupted" && e.error !== "canceled") {
        console.error("Web Speech API error:", e.error);
      }
      setIsPlaying(false);
    };

    // Hentikan seluruh queue yang sedang berjalan lalu mulai utterance baru
    synth.cancel();
    synth.speak(utterance);
  };

  // ---- Toggle play / pause ----
  const togglePlay = async () => {
    if (!activeTake) return;
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }
    // Mulai dari kalimat yang sesuai dengan currentTime
    let cum = 0;
    let startIdx = 0;
    for (let i = 0; i < beats.length; i++) {
      cum += beats[i].estimatedSeconds;
      if (cum >= currentTime) {
        startIdx = i;
        break;
      }
    }
    speakFromSentence(startIdx, beats);
  };

  // ---- Seek: klik bar waveform untuk melompat ke titik kalimat ----
  const handleSeek = (ratio: number) => {
    if (!activeTake) return;
    const dur = activeTake.durationSeconds || displayDuration;
    const target = Math.max(0, Math.min(dur, ratio * dur));

    let cum = 0;
    let startIdx = 0;
    for (let i = 0; i < beats.length; i++) {
      cum += beats[i].estimatedSeconds;
      if (cum >= target) {
        startIdx = i;
        break;
      }
    }
    speakFromSentence(startIdx, beats);
  };

  // ---- Ulangi: mulai dari awal ----
  const handleReplay = () => {
    if (!activeTake) return;
    speakFromSentence(0, beats);
  };

  const progressRatio = displayDuration > 0 ? Math.min(1, currentTime / displayDuration) : 0;
  const peaks =
    activeTake?.peaks && activeTake.peaks.length > 0
      ? activeTake.peaks
      : Array.from({ length: 44 }, (_, i) => 0.18 + ((i * 7) % 5) * 0.08);

  return (
    <section
      aria-labelledby="audio-player-heading"
      className="rounded-xl border border-[#27272A] bg-[#121215] p-5 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="audio-player-heading"
            className="font-display text-base font-semibold text-white"
          >
            Pemutar & Ekspor Audio
          </h2>
          {activeTake ? (
            <p className="mt-0.5 text-xs text-zinc-400 truncate">
              <span>Suara {activeTake.voiceName}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span>{activeTake.presetLabel}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                Web Speech
              </span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-zinc-400">
              Tekan tombol Bacakan Teks untuk membuat audio suara natural.
            </p>
          )}
        </div>

        {activeTake && (
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Ulangi pemutaran dari awal"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-zinc-100 transition-colors hover:bg-[#222228] hover:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ulangi</span>
          </button>
        )}
      </div>

      {/* Waveform container */}
      <div
        className={`rounded-lg border border-[#27272A] p-4 transition-colors ${
          isGenerating ? "bg-[#09090B] animate-pulse" : "bg-[#09090B]/90"
        }`}
      >
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!activeTake || isGenerating}
            aria-label={
              isPlaying ? "Jeda pemutaran audio" : "Putar audio hasil suara"
            }
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-400/25 bg-gradient-to-br from-emerald-600 to-indigo-600 text-white shadow-[0_0_20px_-3px_rgba(16,185,129,0.45)] transition-all hover:from-emerald-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-zinc-800 disabled:bg-none disabled:text-zinc-500 disabled:shadow-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
          >
            {isPlaying ? (
              <Pause className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Play className="h-5 w-5 translate-x-0.5" aria-hidden="true" />
            )}
          </button>

          {/* Interactive waveform bars */}
          <div className="flex-1 min-w-0">
            <div
              role="slider"
              tabIndex={activeTake ? 0 : -1}
              aria-label="Posisi pemutaran audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(displayDuration || 100)}
              aria-valuenow={Math.round(currentTime)}
              onClick={(e) => {
                if (!activeTake) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = (e.clientX - rect.left) / rect.width;
                handleSeek(ratio);
              }}
              onKeyDown={(e) => {
                if (!activeTake || !displayDuration) return;
                if (e.key === "ArrowRight")
                  handleSeek((currentTime + 2) / displayDuration);
                if (e.key === "ArrowLeft")
                  handleSeek(Math.max(0, currentTime - 2) / displayDuration);
              }}
              className="flex h-12 items-center gap-[3px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
            >
              {peaks.map((peak, idx) => {
                const barRatio = (idx + 0.5) / peaks.length;
                const isPlayed = activeTake && barRatio <= progressRatio;
                const heightPct = Math.round(peak * 100);
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`flex-1 rounded-full transition-colors duration-150 ${
                      !activeTake
                        ? "bg-zinc-800"
                        : isPlayed
                          ? "bg-gradient-to-t from-emerald-500 to-indigo-400 shadow-[0_0_10px_rgba(52,211,153,0.4)]"
                          : "bg-zinc-700 hover:bg-indigo-400/60"
                    }`}
                  />
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-zinc-400 tabular-nums">
                {formatDuration(currentTime)} / {formatDuration(displayDuration)}
              </span>

              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Kecepatan putar"
              >
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    disabled={!activeTake}
                    onClick={() => setPlaybackRate(rate)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      playbackRate === rate
                        ? "border border-indigo-400/40 bg-indigo-500/20 text-indigo-200"
                        : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    }`}
                  >
                    {rate.toFixed(1)}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {!activeTake && !isGenerating && (
          <div className="mt-3 flex items-center gap-2 border-t border-[#27272A] pt-3 text-xs text-zinc-400">
            <Volume2
              className="h-3.5 w-3.5 shrink-0 text-emerald-400/80"
              aria-hidden="true"
            />
            <span>
              Siap membacakan naskah kualitas tidur dengan intonasi kreator TikTok / Reels.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
