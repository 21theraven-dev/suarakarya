import { RotateCcw, Copy, Check } from "lucide-react";
import { useState } from "react";
import {
  formatDuration,
  type PauseCadence,
  type ScriptBeat,
  type ScriptMetrics,
} from "../ utils/scriptAnalysis";

export type ScriptTab = "editor" | "intonasi";

interface ScriptWorkspaceProps {
  scriptText: string;
  onChangeScript: (next: string) => void;
  onResetScript: () => void;
  isDefaultScript: boolean;
  activeTab: ScriptTab;
  onChangeTab: (tab: ScriptTab) => void;
  metrics: ScriptMetrics;
  beats: ScriptBeat[];
  cadence: PauseCadence;
}

export function ScriptWorkspace({
  scriptText,
  onChangeScript,
  onResetScript,
  isDefaultScript,
  activeTab,
  onChangeTab,
  metrics,
  beats,
  cadence,
}: ScriptWorkspaceProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!scriptText.trim()) return;
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <section
      aria-labelledby="script-workspace-heading"
      className="rounded-xl border border-[#27272A] bg-[#121215]"
    >
      {/* Toolbar header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] px-5 py-4 sm:px-6">
        <div
          className="flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#09090B] p-1"
          role="tablist"
          aria-label="Tampilan naskah"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "editor"}
            onClick={() => onChangeTab("editor")}
            className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              activeTab === "editor"
                ? "bg-[#1C1C21] text-white shadow-xs"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Naskah Lengkap
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "intonasi"}
            onClick={() => onChangeTab("intonasi")}
            className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              activeTab === "intonasi"
                ? "bg-[#1C1C21] text-white shadow-xs"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Panduan Intonasi ({beats.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!scriptText.trim()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#222228] hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Salin Naskah</span>
              </>
            )}
          </button>

          {!isDefaultScript && (
            <button
              type="button"
              onClick={onResetScript}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#222228] hover:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Naskah Awal</span>
            </button>
          )}
        </div>
      </div>

      {/* Content area */}
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="script-workspace-heading" className="font-display text-base font-semibold text-white">
            {activeTab === "editor" ? "Teks Narasi Konten" : "Pecahan Kalimat & Arahan Intonasi"}
          </h2>
          <p className="font-mono text-xs text-zinc-400 tabular-nums">
            <span>{metrics.sentenceCount} kalimat</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{metrics.wordCount} kata</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{metrics.commaCount} jeda koma</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>Estimasi {formatDuration(metrics.estimatedSeconds)}</span>
          </p>
        </div>

        {activeTab === "editor" ? (
          <div>
            <label htmlFor="script-textarea" className="sr-only">
              Naskah suara Bahasa Indonesia
            </label>
            <textarea
              id="script-textarea"
              value={scriptText}
              onChange={(e) => onChangeScript(e.target.value)}
              rows={9}
              placeholder="Tulis atau tempel naskah TikTok / Instagram Reels di sini..."
              className="w-full resize-y rounded-lg border border-[#27272A] bg-[#09090B] p-4 text-[16px] leading-[1.7] text-zinc-50 placeholder:text-zinc-500 transition-colors focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                Tanda koma (,) dan titik (.) otomatis mengatur jeda napas saat suara dibacakan.
              </span>
              <span className="font-mono tabular-nums">
                {metrics.charCount} / 4.000 karakter
              </span>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#27272A]">
            {beats.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-zinc-400">
                  Belum ada kalimat. Tulis naskah pada tab Naskah Lengkap untuk melihat panduan intonasi.
                </p>
              </div>
            ) : (
              beats.map((beat) => (
                <div
                  key={beat.index}
                  className="py-4 first:pt-1 last:pb-1"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-zinc-400">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-zinc-100 tabular-nums shrink-0">
                        {String(beat.index).padStart(2, "0")}.
                      </span>
                      <span
                        className={`whitespace-nowrap shrink-0 ${
                          beat.role === "Pembuka · Hook" || beat.role === "Penutup · Ajakan"
                            ? "font-semibold text-emerald-400"
                            : "font-medium text-zinc-300"
                        }`}
                      >
                        {beat.role}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-zinc-400 whitespace-nowrap shrink-0">
                      ~{beat.estimatedSeconds.toFixed(1)} dtk
                      {cadence === "ekspresif" && beat.commaCount > 0 ? ` · ${beat.commaCount} koma` : ""}
                    </span>
                  </div>
                  <p className="text-[15px] leading-relaxed text-zinc-50">
                    {beat.text}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {beat.intonationCue}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
