import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeScriptBeats,
  formatDuration,
  type SavedTake,
  type ScriptBeat,
} from "../ utils/scriptAnalysis";

interface AudioStudioPlayerProps {
  activeTake: SavedTake | null;
  isGenerating: boolean;
  /** Nilai yang di-increment tiap kali take baru dibuat; memicu autoplay. */
  autoPlayTrigger?: number;
}

const SPEED_OPTIONS = [0.9, 1.0, 1.1] as const;

// Durasi jeda (ms) antar kalimat berdasarkan tanda baca penutup.
// Memberi kesan napas & ritme natural — bukan robotik.
const PAUSE_MS: Record<string, number> = {
  "?": 520,
  "!": 420,
  ".": 380,
  ",": 180,
  "": 120,
};

interface ChunkInfo {
  text: string;
  beatIndex: number;
  startTime: number;
  estimatedDuration: number;
  endMark: ScriptBeat["endMark"];
  audioDuration: number | null;
  blobUrl: string | null;
}

export function AudioStudioPlayer({
  activeTake,
  isGenerating,
  autoPlayTrigger,
}: AudioStudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunksRef = useRef<ChunkInfo[]>([]);
  const currentChunkRef = useRef<number>(0);
  const playbackRateRef = useRef<number>(1.0);
  const pauseTimeoutRef = useRef<number | null>(null);
  const pendingNextChunkRef = useRef<number | null>(null);
  const lastAutoPlayRef = useRef<number | undefined>(undefined);

  // ---- Analisis naskah jadi kalimat-kalimat pendek ----
  const beats = useMemo<ScriptBeat[]>(
    () =>
      activeTake ? analyzeScriptBeats(activeTake.scriptText, "natural") : [],
    [activeTake?.scriptText]
  );

  // ---- Sinkronisasi ref playbackRate ----
  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // ---- Bangun daftar chunk ketika take berubah ----
  useEffect(() => {
    if (!activeTake) {
      chunksRef.current = [];
      return;
    }

    // Bersihkan state sebelumnya
    chunksRef.current.forEach((c) => {
      if (c.blobUrl) URL.revokeObjectURL(c.blobUrl);
    });
    if (pauseTimeoutRef.current) {
      clearTimeout(pauseTimeoutRef.current);
      pauseTimeoutRef.current = null;
    }
    pendingNextChunkRef.current = null;

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      try {
        audio.load();
      } catch {
        /* noop */
      }
    }

    // Susun chunk dengan timeline estimasi
    let cum = 0;
    const chunks: ChunkInfo[] = beats.map((b) => {
      const chunk: ChunkInfo = {
        text: b.text,
        beatIndex: b.index - 1,
        startTime: cum,
        estimatedDuration: b.estimatedSeconds,
        endMark: b.endMark,
        audioDuration: null,
        blobUrl: null,
      };
      cum += b.estimatedSeconds;
      return chunk;
    });

    chunksRef.current = chunks;
    currentChunkRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);

    return () => {
      chunksRef.current.forEach((c) => {
        if (c.blobUrl) URL.revokeObjectURL(c.blobUrl);
      });
      if (pauseTimeoutRef.current) {
        clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
    };
  }, [activeTake?.id, beats]);

  // ---- Fetch audio MP3 untuk sebuah chunk (cached per-chunk) ----
  const fetchChunkAudio = async (
    chunkIndex: number
  ): Promise<string | null> => {
    const chunk = chunksRef.current[chunkIndex];
    if (!chunk || !activeTake) return null;
    if (chunk.blobUrl) return chunk.blobUrl;

    try {
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: chunk.text,
          voice: activeTake.voiceName,
          // Rate dasar 1.0 → kita kontrol kecepatan di audio.playbackRate
          rate: 1.0,
        }),
      });

      if (!resp.ok) {
        throw new Error(`TTS HTTP ${resp.status}`);
      }

      const ct = resp.headers.get("Content-Type") || "";
      if (!ct.startsWith("audio/")) {
        throw new Error(`Invalid content-type: ${ct}`);
      }

      const blob = await resp.blob();
      if (blob.size < 64) {
        throw new Error("TTS returned tiny audio");
      }
      const url = URL.createObjectURL(blob);
      chunk.blobUrl = url;
      return url;
    } catch (err) {
      console.error(`[Player] Gagal fetch chunk ${chunkIndex}:`, err);
      return null;
    }
  };

  // ---- Putar chunk pada offset tertentu ----
  const playChunk = async (
    chunkIndex: number,
    offsetSeconds: number = 0
  ): Promise<void> => {
    const chunk = chunksRef.current[chunkIndex];
    if (!chunk) return;
    const audio = audioRef.current;
    if (!audio) return;

    setIsLoading(true);
    const url = await fetchChunkAudio(chunkIndex);
    setIsLoading(false);

    if (!url) {
      setIsPlaying(false);
      return;
    }

    currentChunkRef.current = chunkIndex;
    audio.src = url;
    audio.defaultPlaybackRate = playbackRateRef.current;
    audio.playbackRate = playbackRateRef.current;

    try {
      if (offsetSeconds > 0) {
        // Terapkan seek setelah metadata siap (aman di semua browser)
        const applySeek = () => {
          try {
            audio.currentTime = offsetSeconds;
          } catch {
            /* noop */
          }
        };
        if (audio.readyState >= 1) {
          applySeek();
        } else {
          audio.addEventListener("loadedmetadata", applySeek, { once: true });
        }
      }
      await audio.play();
      // Re-apply rate setelah play (beberapa browser reset saat load)
      audio.playbackRate = playbackRateRef.current;
      setIsPlaying(true);
    } catch (err) {
      console.error("[Player] Play error:", err);
      setIsPlaying(false);
    }
  };

  // ---- Event wiring audio element ----
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      const chunk = chunksRef.current[currentChunkRef.current];
      if (!chunk) return;
      setCurrentTime(chunk.startTime + audio.currentTime);
    };

    const onEnded = () => {
      const chunkIdx = currentChunkRef.current;
      const chunk = chunksRef.current[chunkIdx];
      if (!chunk) {
        setIsPlaying(false);
        return;
      }

      // Snap ke akhir chunk pada timeline estimasi (konsisten untuk UI)
      setCurrentTime(chunk.startTime + chunk.estimatedDuration);

      const nextIdx = chunkIdx + 1;
      if (nextIdx >= chunksRef.current.length) {
        setIsPlaying(false);
        return;
      }

      const pauseMs = PAUSE_MS[chunk.endMark] ?? PAUSE_MS[""];
      pendingNextChunkRef.current = nextIdx;
      pauseTimeoutRef.current = window.setTimeout(() => {
        pendingNextChunkRef.current = null;
        pauseTimeoutRef.current = null;
        playChunk(nextIdx, 0);
      }, pauseMs);
    };

    const onLoadedMetadata = () => {
      const chunk = chunksRef.current[currentChunkRef.current];
      if (chunk && Number.isFinite(audio.duration) && audio.duration > 0) {
        chunk.audioDuration = audio.duration;
      }
      // Pastikan playbackRate tetap sinkron setelah metadata dimuat
      audio.playbackRate = playbackRateRef.current;
    };

    const onError = () => {
      console.error("[Player] Audio element error");
      setIsPlaying(false);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("error", onError);
    };
  }, []);

  // ---- Autoplay saat take baru dibuat ----
  useEffect(() => {
    if (!activeTake) return;
    if (autoPlayTrigger === undefined) return;
    if (autoPlayTrigger === lastAutoPlayRef.current) return;

    lastAutoPlayRef.current = autoPlayTrigger;
    // Delay singkat → pastikan chunk sudah terbangun
    const t = window.setTimeout(() => {
      playChunk(0, 0);
    }, 60);
    return () => window.clearTimeout(t);
  }, [autoPlayTrigger, activeTake?.id]);

  // ---- Util: cari chunk + offset berdasarkan waktu global ----
  const findChunkAtTime = (
    time: number
  ): { chunkIdx: number; offset: number } => {
    const chunks = chunksRef.current;
    if (chunks.length === 0) return { chunkIdx: 0, offset: 0 };
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      // Gunakan durasi aktual bila sudah diketahui untuk presisi lebih baik
      const dur = c.audioDuration ?? c.estimatedDuration;
      if (time < c.startTime + dur) {
        return { chunkIdx: i, offset: Math.max(0, time - c.startTime) };
      }
    }
    const last = chunks[chunks.length - 1];
    return {
      chunkIdx: chunks.length - 1,
      offset: last.audioDuration ?? last.estimatedDuration,
    };
  };

  // ---- Toggle play / pause ----
  const togglePlay = async () => {
    if (!activeTake) return;
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      if (pauseTimeoutRef.current) {
        clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
      return;
    }

    // Resume dari jeda antar-chunk
    if (pendingNextChunkRef.current !== null) {
      const nextIdx = pendingNextChunkRef.current;
      pendingNextChunkRef.current = null;
      await playChunk(nextIdx, 0);
      return;
    }

    // Resume audio yang sedang ada (src valid, belum ended)
    if (audio.src && audio.readyState > 0 && !audio.ended) {
      try {
        audio.playbackRate = playbackRateRef.current;
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
      return;
    }

    // Mulai baru dari currentTime (mis. setelah pause di tengah chunk lalu pindah)
    const { chunkIdx, offset } = findChunkAtTime(currentTime);
    await playChunk(chunkIdx, offset);
  };

  // ---- Seek: klik bar waveform / tombol panah ----
  const handleSeek = (ratio: number) => {
    if (!activeTake) return;
    const total = activeTake.durationSeconds || 0;
    if (total <= 0) return;
    const target = Math.max(0, Math.min(total, ratio * total));

    if (pauseTimeoutRef.current) {
      clearTimeout(pauseTimeoutRef.current);
      pauseTimeoutRef.current = null;
    }
    pendingNextChunkRef.current = null;

    const { chunkIdx, offset } = findChunkAtTime(target);
    playChunk(chunkIdx, offset);
  };

  // ---- Replay: mulai dari awal ----
  const handleReplay = () => {
    if (!activeTake) return;
    if (pauseTimeoutRef.current) {
      clearTimeout(pauseTimeoutRef.current);
      pauseTimeoutRef.current = null;
    }
    pendingNextChunkRef.current = null;
    setCurrentTime(0);
    playChunk(0, 0);
  };

  const displayDuration = activeTake?.durationSeconds ?? 0;
  const progressRatio =
    displayDuration > 0 ? Math.min(1, currentTime / displayDuration) : 0;
  const peaks =
    activeTake?.peaks && activeTake.peaks.length > 0
      ? activeTake.peaks
      : Array.from(
          { length: 44 },
          (_, i) => 0.18 + ((i * 7) % 5) * 0.08
        );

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
                MP3 Neural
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

      {/* Audio element — MP3 neural dari /api/tts */}
      <audio ref={audioRef} preload="auto" />

      {/* Waveform container */}
      <div
        className={`rounded-lg border border-[#27272A] p-4 transition-colors ${
          isGenerating || isLoading
            ? "bg-[#09090B] animate-pulse"
            : "bg-[#09090B]/90"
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
