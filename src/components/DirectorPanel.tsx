import {
  STYLE_PRESETS,
  VOICE_OPTIONS,
  type PauseCadence,
  type TtsModel,
  type VoiceName,
} from "../ utils/scriptAnalysis";

interface DirectorPanelProps {
  voiceName: VoiceName;
  onChangeVoice: (voice: VoiceName) => void;
  selectedPresetId: string;
  onSelectPreset: (presetId: string) => void;
  stylePrompt: string;
  onChangeStylePrompt: (next: string) => void;
  cadence: PauseCadence;
  onChangeCadence: (cadence: PauseCadence) => void;
  model: TtsModel;
  onChangeModel: (model: TtsModel) => void;
}

export function DirectorPanel({
  voiceName,
  onChangeVoice,
  selectedPresetId,
  onSelectPreset,
  stylePrompt,
  onChangeStylePrompt,
  cadence,
  onChangeCadence,
  model,
  onChangeModel,
}: DirectorPanelProps) {
  const selectedVoice = VOICE_OPTIONS.find((v) => v.id === voiceName) ?? VOICE_OPTIONS[0];

  return (
    <section
      aria-labelledby="director-heading"
      className="rounded-xl border border-[#27272A] bg-[#121215] p-5 sm:p-6"
    >
      <h2 id="director-heading" className="font-display text-base font-semibold text-white">
        Pengarah Gaya & Intonasi
      </h2>
      <p className="mt-1 text-xs text-zinc-400">
        Atur karakter vokal, ritme jeda tanda baca, dan arahan emosi kreator.
      </p>

      <div className="mt-5 space-y-4">
        {/* Voice selector */}
        <div>
          <label
            htmlFor="voice-select"
            className="block text-xs font-semibold text-zinc-200"
          >
            Karakter Suara
          </label>
          <select
            id="voice-select"
            value={voiceName}
            onChange={(e) => onChangeVoice(e.target.value as VoiceName)}
            className="mt-1.5 w-full min-h-[42px] rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-2 text-sm text-zinc-50 focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} — {v.character}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-zinc-400">
            Cocok untuk: {selectedVoice.recommendedFor}
          </p>
        </div>

        {/* Preset selector */}
        <div>
          <label
            htmlFor="preset-select"
            className="block text-xs font-semibold text-zinc-200"
          >
            Gaya Pembawaan Konten
          </label>
          <select
            id="preset-select"
            value={selectedPresetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            className="mt-1.5 w-full min-h-[42px] rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-2 text-sm text-zinc-50 focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {STYLE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        {/* Pause cadence & Model segmented toggles */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="block text-xs font-semibold text-zinc-200">
              Jeda Titik & Koma
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-[#27272A] bg-[#09090B] p-1">
              <button
                type="button"
                onClick={() => onChangeCadence("natural")}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  cadence === "natural"
                    ? "bg-[#1C1C21] text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Natural
              </button>
              <button
                type="button"
                onClick={() => onChangeCadence("ekspresif")}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  cadence === "ekspresif"
                    ? "bg-[#1C1C21] text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Jeda Ekspresif
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-zinc-200">
              Mesin Suara
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-[#27272A] bg-[#09090B] p-1">
              <button
                type="button"
                onClick={() => onChangeModel("gemini-3.8-flash-tts")}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  model === "gemini-3.8-flash-tts"
                    ? "bg-[#1C1C21] text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Ekspresif
              </button>
              <button
                type="button"
                onClick={() => onChangeModel("gemini-3.8-flash-lite-tts")}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  model === "gemini-3.8-flash-lite-tts"
                    ? "bg-[#1C1C21] text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Cepat (Lite)
              </button>
            </div>
          </div>
        </div>

        {/* Editable delivery direction */}
        <div>
          <label
            htmlFor="style-direction-textarea"
            className="block text-xs font-semibold text-zinc-200"
          >
            Instruksi Intonasi Spesifik
          </label>
          <textarea
            id="style-direction-textarea"
            value={stylePrompt}
            onChange={(e) => onChangeStylePrompt(e.target.value)}
            rows={4}
            className="mt-1.5 w-full resize-y rounded-lg border border-[#27272A] bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-100 transition-colors focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>
    </section>
  );
}
