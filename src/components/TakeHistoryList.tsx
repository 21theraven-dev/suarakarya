import { Trash2, Play } from "lucide-react";
import { formatDuration, type SavedTake } from "../ utils/scriptAnalysis";

interface TakeHistoryListProps {
  takes: SavedTake[];
  activeTakeId: string | null;
  onSelectTake: (take: SavedTake) => void;
  onDeleteTake: (takeId: string) => void;
}

export function TakeHistoryList({
  takes,
  activeTakeId,
  onSelectTake,
  onDeleteTake,
}: TakeHistoryListProps) {
  return (
    <section
      aria-labelledby="history-heading"
      className="rounded-xl border border-[#27272A] bg-[#121215] p-5 sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="history-heading" className="font-display text-base font-semibold text-white">
          Riwayat Take
        </h2>
        <span className="font-mono text-xs text-zinc-400 tabular-nums">
          {takes.length} rekaman
        </span>
      </div>

      {takes.length === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-zinc-400">
          Belum ada rekaman tersimpan. Setiap hasil suara yang dibuat akan muncul di sini agar bisa diputar ulang atau diunduh kembali.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#27272A]">
          {takes.map((take, idx) => {
            const isSelected = take.id === activeTakeId;
            return (
              <li key={take.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-zinc-100">
                      Take #{takes.length - idx} · {take.voiceName}
                    </span>
                    <span aria-hidden="true" className="text-zinc-500">·</span>
                    <span className="font-mono text-zinc-400 tabular-nums">
                      {formatDuration(take.durationSeconds)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-400">
                    {take.scriptText}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectTake(take)}
                    aria-label={`Putar take ${takes.length - idx} suara ${take.voiceName}`}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-[#27272A] bg-[#18181B] text-zinc-200 hover:bg-[#222228] hover:text-white"
                    }`}
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>{isSelected ? "Aktif" : "Putar"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTake(take.id)}
                    aria-label={`Hapus take ${takes.length - idx} suara ${take.voiceName}`}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[#27272A] text-zinc-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
