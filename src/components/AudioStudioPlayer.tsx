import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDuration, type SavedTake } from "../ utils/scriptAnalysis";

interface AudioStudioPlayerProps {
  activeTake: SavedTake | null;
  isGenerating: boolean;
  autoPlayTrigger?: number;
}

const SPEED_OPTIONS = [0.9, 1.0, 1.1] as const;

function splitTextChunks(text: string, maxLen = 180): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  for (const s of sentences) {
    if (s.length <= maxLen) {
      if (s) chunks.push(s);
    } else {
      const words = s.split(" ");
      let current = "";
      for (const w of words) {
        if ((current + " " + w).trim().length <= maxLen) {
          current = (current + " " + w).trim();
        } else {
          if (current) chunks.push(current);
          current = w;
        }
      }
      if (current) chunks.push(current);
    }
  }
  return chunks;
}

export function AudioStudioPlayer({
  activeTake,
  isGenerating,
  autoPlayTrigger,
}: AudioStudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(activeTake?.durationSeconds ?? 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunkIndexRef = useRef<number>(0);
  const chunksRef = useRef<string[]>([]);
  const playStartTimeRef = useRef<number>(0);
  const playStartPosRef = useRef<number>(0);
  const prevAutoPlayTriggerRef = useRef<number | undefined>(autoPlayTrigger);

  const displayDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : activeTake?.durationSeconds ?? 0;

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    stopAudio();
    setCurrentTime(0);
    setDuration(activeTake?.durationSeconds ?? 0);
    chunkIndexRef.current = 0;
    chunksRef.current = activeTake ? splitTextChunks(activeTake.scriptText) : [];
  }, [activeTake?.id]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const elapsed = (performance.now() - playStartTimeRef.current) / 1000;
      const pos = playStartPosRef.current + elapsed * playbackRate;
      setCurrentTime(displayDuration > 0 ? Math.min(displayDuration, pos) : pos);
    }, 100);
    return () => window.clearInterval(interval);
  }, [isPlaying, displayDuration, playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (
      autoPlayTrigger !== undefined &&
      autoPlayTrigger !== prevAutoPlayTriggerRef.current &&
      activeTake
    ) {
      playFromChunk(0);
    }
    prevAutoPlayTriggerRef.current = autoPlayTrigger;
  }, [autoPlayTrigger]);
  const playFromChunk = (index: number) => {
    if (!activeTake) return;
    const chunks = chunksRef.current;
    if (index >= chunks.length) {
      setIsPlaying(false);
      setCurrentTime(displayDuration);
      chunkIndexRef.current = 0;
      return;
    }

    stopAudio();
    chunkIndexRef.current = index;

    const startPos =
      chunks.length > 0 ? (index / chunks.length) * displayDuration : 0;
    playStartPosRef.current = startPos;
    playStartTimeRef.current = performance.now();
    setCurrentTime(startPos);

    const encoded = encodeURIComponent(chunks[index]);
        const host = "https://translate." + "googleapis.com";

    const path = "/translate_tts?ie=UTF-8&client=tw-ob&tl=id&q=";
    const url = host + path + encoded;


    const audio = new Audio(url);
    audio.playbackRate = playbackRate;
    audioRef.current = audio;

    audio.onplay = () => setIsPlaying(true);
    audio.onended = () => playFromChunk(index + 1);
    audio.onerror = () => setIsPlaying(false);
    audio.play().catch(() => setIsPlaying(false));
  };

  const togglePlay = () => {
    if (!activeTake) return;
    if (isPlaying) {
      stopAudio();
    } else {
      const startIdx =
        currentTime >= displayDuration - 0.5 ? 0 : chunkIndexRef.current;
      playFromChunk(startIdx);
    }
  };

  const handleSeek = (ratio: number) => {
    if (!activeTake || chunksRef.current.length === 0) return;
    const clamped = Math.max(0, Math.min(0.99, ratio));
    const targetIdx = Math.floor(clamped * chunksRef.current.length);
    playFromChunk(targetIdx);
  };

  const handleReplay = () => {
    if (!activeTake) return;
    playFromChunk(0);
  };

  const progressRatio =
    displayDuration > 0 ? Math.min(1, currentTime / displayDuration) : 0;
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
          <h2 id="audio-player-heading" className="font-display text-base font-semibold text-white">
            Pemutar & Ekspor Audio
          </h2>
          {activeTake ? (
            <p className="mt-0.5 text-xs text-zinc-400 truncate">
              <span>Suara {activeTake.voiceName}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{activeTake.presetLabel}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">ID-TTS</span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-zinc-400">
              Tekan tombol Bacakan Teks untuk membuat audio suara Bahasa Indonesia.
            </p>
          )}
        </div>

        {activeTake && (
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Ulangi pemutaran dari awal"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-zinc-100 transition-colors hover:bg-[#222228] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ulangi</span>
          </button>
        )}
      </div>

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
            aria-label={isPlaying ? "Jeda pemutaran audio" : "Putar audio hasil suara"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-400/25 bg-gradient-to-br from-emerald-600 to-indigo-600 text-white shadow-[0_0_20px_-3px_rgba(16,185,129,0.45)] transition-all hover:from-emerald-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-zinc-800 disabled:bg-none disabled:text-zinc-500 disabled:shadow-none cursor-pointer"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
          </button>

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
                handleSeek((e.clientX - rect.left) / rect.width);
              }}
              className="flex h-12 items-center gap-[3px] cursor-pointer rounded"
            >
              {peaks.map((peak, idx) => {
                const barRatio = (idx + 0.5) / peaks.length;
                const isPlayed = activeTake && barRatio <= progressRatio;
                return (
                  <span
                    key={idx}
                    style={{ height: `${Math.round(peak * 100)}%` }}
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

              <div className="flex items-center gap-1" role="group" aria-label="Kecepatan putar">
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
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
            <span>Siap membacakan naskah kualitas tidur dalam Bahasa Indonesia jernih.</span>
          </div>
        )}
      </div>
    </section>
  );
}
