import { Loader2, Volume2 } from "lucide-react";

export type StudioSection = "editor" | "intonasi" | "riwayat";

interface TopBarProps {
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  canGenerate: boolean;
}

export function TopBar({
  activeSection,
  onSelectSection,
  onGenerate,
  isGenerating,
  canGenerate,
}: TopBarProps) {
  const navItems: { id: StudioSection; label: string }[] = [
    { id: "editor", label: "Editor Naskah" },
    { id: "intonasi", label: "Panduan Intonasi" },
    { id: "riwayat", label: "Riwayat Take" },
  ];

  return (
    <header className="sticky top-0 z-20 border-b border-[#27272A] bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection("editor");
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-sm"
        >
          SuaraKarya
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Navigasi studio"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-sm ${
                  isActive
                    ? "text-white font-semibold"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-gradient-to-r from-emerald-400 to-indigo-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !canGenerate}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/20 bg-gradient-to-r from-emerald-700 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-[0_0_22px_-4px_rgba(99,102,241,0.45)] transition-all hover:from-emerald-600 hover:to-indigo-500 hover:shadow-[0_0_26px_-3px_rgba(16,185,129,0.5)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Membuat Suara...</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Bacakan Teks</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
