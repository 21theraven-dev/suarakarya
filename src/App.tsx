import { AlertCircle, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AudioStudioPlayer } from "./components/AudioStudioPlayer";
import { DirectorPanel } from "./components/DirectorPanel";
import { ScriptWorkspace, type ScriptTab } from "./components/ScriptWorkspace";
import { TakeHistoryList } from "./components/TakeHistoryList";
import { TopBar, type StudioSection } from "./components/TopBar";
import {
  DEFAULT_SCRIPT,
  DEFAULT_STYLE_INSTRUCTION,
  STYLE_PRESETS,
  analyzeScriptBeats,
  buildDirectorStylePrompt,
  calculateScriptMetrics,
  type PauseCadence,
  type SavedTake,
  type TtsModel,
  type VoiceName,
} from "./ utils/scriptAnalysis";

const STORAGE_KEY = "suarakarya_takes_v1";

function loadSavedTakes(): SavedTake[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistTakes(takes: SavedTake[]) {
  try {
    // Keep at most 4 recent takes in localStorage to respect ~5MB quota
    localStorage.setItem(STORAGE_KEY, JSON.stringify(takes.slice(0, 4)));
  } catch {
    // Ignore quota errors gracefully
  }
}

/**
 * Menghasilkan array tinggi bar gelombang audio (waveform) visual
 * secara deterministik dari teks naskah.
 * Nilai berada pada rentang [0.16 .. 0.95] agar tampilan bar selalu
 * proporsional dan menarik di kartu pemutar audio.
 */
function generateVisualPeaks(text: string, barCount = 44): number[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const len = Math.max(1, cleaned.length);
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const idx1 = (i * 5) % len;
    const idx2 = (i * 11 + 3) % len;
    const idx3 = (i * 17 + 7) % len;

    const c1 = cleaned.charCodeAt(idx1) || 65;
    const c2 = cleaned.charCodeAt(idx2) || 89;
    const c3 = cleaned.charCodeAt(idx3) || 73;

    // Campuran pseudo-random deterministik dari kode karakter
    const mixed = ((c1 * 3 + c2 * 2 + c3) % 100) / 100;

    // Envelope seperti gelombang bicara: lebih tinggi di tengah
    const normalizedPos = barCount > 1 ? i / (barCount - 1) : 0.5;
    const envelope = 0.78 + Math.sin(normalizedPos * Math.PI) * 0.22;

    const raw = mixed * envelope;
    const clamped = Math.max(0.16, Math.min(0.95, raw));
    peaks.push(Number(clamped.toFixed(3)));
  }

  return peaks;
}

export default function App() {
  const [scriptText, setScriptText] = useState(DEFAULT_SCRIPT);
  const [voiceName, setVoiceName] = useState<VoiceName>("Kore");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(STYLE_PRESETS[0].id);
  const [stylePrompt, setStylePrompt] = useState<string>(DEFAULT_STYLE_INSTRUCTION);
  const [cadence, setCadence] = useState<PauseCadence>("natural");
  const [model, setModel] = useState<TtsModel>("gemini-3.8-flash-tts");

  const [scriptTab, setScriptTab] = useState<ScriptTab>("editor");
  const [activeSection, setActiveSection] = useState<StudioSection>("editor");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [takes, setTakes] = useState<SavedTake[]>(() => loadSavedTakes());
  const [activeTakeId, setActiveTakeId] = useState<string | null>(() => {
    const initial = loadSavedTakes();
    return initial[0]?.id ?? null;
  });
  const [autoPlayTrigger, setAutoPlayTrigger] = useState(0);

  const historyRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    persistTakes(takes);
  }, [takes]);

  const metrics = useMemo(
    () => calculateScriptMetrics(scriptText, cadence),
    [scriptText, cadence]
  );

  const beats = useMemo(
    () => analyzeScriptBeats(scriptText, cadence),
    [scriptText, cadence]
  );

  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const handleSelectSection = (section: StudioSection) => {
    setActiveSection(section);
    if (section === "editor" || section === "intonasi") {
      setScriptTab(section);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (section === "riwayat") {
      historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = STYLE_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setStylePrompt(found.stylePrompt);
    }
  };

  /**
   * 100% LOKAL & UNLIMITED — tidak ada panggilan jaringan / API eksternal.
   * Suara akan disintesiskan langsung oleh browser via Web Speech API
   * saat pengguna menekan tombol Play di kartu pemutar audio.
   */
  const handleGenerateSpeech = async () => {
    const trimmed = scriptText.trim();
    if (!trimmed || isGenerating) return;

    setIsGenerating(true);
    setErrorMsg(null);

    const finalStyle = buildDirectorStylePrompt(stylePrompt, cadence);
    const presetObj = STYLE_PRESETS.find((p) => p.id === selectedPresetId);

    // Simulasi singkat fase "memproses" agar pengguna melihat feedback visual
    // (progress indikator pada kartu pemutar audio).
    await new Promise((resolve) => setTimeout(resolve, 350));

    try {
      const durationSeconds = calculateScriptMetrics(trimmed, cadence).estimatedSeconds;
      const peaks = generateVisualPeaks(trimmed, 44);

      const newTake: SavedTake = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        voiceName,
        model,
        presetLabel: presetObj?.label ?? "Kustom",
        scriptText: trimmed,
        stylePrompt: finalStyle,
        // Penanda bahwa take ini akan diputar via Web Speech API (bukan data audio nyata).
        audioBase64: "UNLIMITED_WEB_SPEECH",
        durationSeconds,
        peaks,
      };

      setTakes((prev) => [newTake, ...prev]);
      setActiveTakeId(newTake.id);
      // Picu pemutaran otomatis di kartu pemutar audio.
      setAutoPlayTrigger((n) => n + 1);

      if (window.innerWidth < 1024) {
        setTimeout(() => {
          playerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }, 100);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyiapkan audio.";
      setErrorMsg(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteTake = (takeId: string) => {
    setTakes((prev) => {
      const remaining = prev.filter((t) => t.id !== takeId);
      if (activeTakeId === takeId) {
        setActiveTakeId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  return (
    <div id="top" className="min-h-screen bg-[#09090B] text-zinc-50">
      <TopBar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onGenerate={handleGenerateSpeech}
        isGenerating={isGenerating}
        canGenerate={scriptText.trim().length > 0}
      />

      <main className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
        {/* Studio heading */}
        <div className="mb-7 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-emerald-400">
            Studio Sulih Suara Kreator · Bahasa Indonesia
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            Narasi video edukasi dengan intonasi obrolan santai
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Naskah kualitas tidur Anda sudah siap dibacakan dengan jeda alami di tiap tanda baca, nada bertanya di kalimat pembuka, dan ajakan persuasif di akhir video.
          </p>
        </div>

        {/* Error alert */}
        {errorMsg && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-950/50 px-4 py-3 text-sm text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Tutup pesan kesalahan"
              className="rounded p-1 text-red-300 hover:bg-red-900/50 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Two-column studio workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-7">
            <ScriptWorkspace
              scriptText={scriptText}
              onChangeScript={setScriptText}
              onResetScript={() => setScriptText(DEFAULT_SCRIPT)}
              isDefaultScript={scriptText === DEFAULT_SCRIPT}
              activeTab={scriptTab}
              onChangeTab={(tab) => {
                setScriptTab(tab);
                setActiveSection(tab);
              }}
              metrics={metrics}
              beats={beats}
              cadence={cadence}
            />

            <div ref={historyRef}>
              <TakeHistoryList
                takes={takes}
                activeTakeId={activeTakeId}
                onSelectTake={(take) => setActiveTakeId(take.id)}
                onDeleteTake={handleDeleteTake}
              />
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div ref={playerRef}>
              <AudioStudioPlayer
                activeTake={activeTake}
                isGenerating={isGenerating}
                autoPlayTrigger={autoPlayTrigger}
              />
            </div>

            <DirectorPanel
              voiceName={voiceName}
              onChangeVoice={setVoiceName}
              selectedPresetId={selectedPresetId}
              onSelectPreset={handleSelectPreset}
              stylePrompt={stylePrompt}
              onChangeStylePrompt={setStylePrompt}
              cadence={cadence}
              onChangeCadence={setCadence}
              model={model}
              onChangeModel={setModel}
            />
          </div>
        </div>
      </main>

      <footer className="mt-10 border-t border-[#27272A] bg-[#09090B]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-zinc-400 sm:px-6 lg:px-8">
          <span>SuaraKarya · Studio Sulih Suara Kreator Indonesia</span>
          <span>Suara sintesis langsung di browser · Gratis & tanpa batas</span>
        </div>
      </footer>
    </div>
  );
} 
