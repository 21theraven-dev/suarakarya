import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCRIPT,
  DEFAULT_STYLE_INSTRUCTION,
  analyzeScriptBeats,
  buildDirectorStylePrompt,
  calculateScriptMetrics,
  computeWaveformPeaks,
  estimateWavDurationSeconds,
  formatDuration,
  splitIntoSentences,
} from "./scriptAnalysis";

test("splitIntoSentences preserves all 7 sentences of the sleep-health creator script", () => {
  const sentences = splitIntoSentences(DEFAULT_SCRIPT);
  assert.equal(sentences.length, 7);
  assert.equal(sentences[0], "Sudah tidur 8 jam, tapi masih merasa lelah?");
  assert.equal(
    sentences[6],
    "Simpan video ini dan mulai perbaiki pola tidurmu malam ini!"
  );
});

test("analyzeScriptBeats tags opening question as Hook and closing CTA as Penutup", () => {
  const beats = analyzeScriptBeats(DEFAULT_SCRIPT, "natural");
  assert.equal(beats.length, 7);
  assert.equal(beats[0].role, "Pembuka · Hook");
  assert.equal(beats[0].endMark, "?");
  assert.equal(beats[0].commaCount, 1);
  assert.match(beats[0].intonationCue, /bertanya/i);

  assert.equal(beats[3].role, "Edukasi Inti");
  assert.equal(beats[3].commaCount, 2);

  assert.equal(beats[6].role, "Penutup · Ajakan");
  assert.equal(beats[6].endMark, "!");
  assert.match(beats[6].intonationCue, /persuasif/i);
});

test("calculateScriptMetrics computes accurate counts and higher duration for ekspresif cadence", () => {
  const naturalMetrics = calculateScriptMetrics(DEFAULT_SCRIPT, "natural");
  const ekspresifMetrics = calculateScriptMetrics(DEFAULT_SCRIPT, "ekspresif");

  assert.equal(naturalMetrics.sentenceCount, 7);
  assert.ok(naturalMetrics.wordCount > 60);
  assert.ok(naturalMetrics.commaCount >= 4);
  assert.ok(naturalMetrics.estimatedSeconds > 20);
  assert.ok(ekspresifMetrics.estimatedSeconds > naturalMetrics.estimatedSeconds);

  const empty = calculateScriptMetrics("   ", "natural");
  assert.equal(empty.wordCount, 0);
  assert.equal(empty.estimatedSeconds, 0);
});

test("formatDuration formats seconds as MM:SS", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(9.4), "00:09");
  assert.equal(formatDuration(29.8), "00:30");
  assert.equal(formatDuration(75), "01:15");
});

test("buildDirectorStylePrompt appends articulation pause guidance when ekspresif", () => {
  const naturalPrompt = buildDirectorStylePrompt(DEFAULT_STYLE_INSTRUCTION, "natural");
  const ekspresifPrompt = buildDirectorStylePrompt(DEFAULT_STYLE_INSTRUCTION, "ekspresif");

  assert.equal(naturalPrompt, DEFAULT_STYLE_INSTRUCTION);
  assert.ok(ekspresifPrompt.length > naturalPrompt.length);
  assert.match(ekspresifPrompt, /jeda artikulasi/i);
});

test("computeWaveformPeaks and estimateWavDurationSeconds inspect synthetic WAV buffer", () => {
  // Build a minimal valid 44-byte RIFF WAV header + 24000 bytes (0.5s at 24kHz 16-bit mono)
  const sampleRate = 24000;
  const numSamples = 12000;
  const dataBytes = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i++) {
    const amp = i < numSamples / 2 ? 16000 : 4000;
    buffer.writeInt16LE(i % 2 === 0 ? amp : -amp, 44 + i * 2);
  }

  const base64 = buffer.toString("base64");
  const peaks = computeWaveformPeaks(base64, 12);
  assert.equal(peaks.length, 12);
  assert.ok(peaks[0] > peaks[11]);
  assert.equal(estimateWavDurationSeconds(base64), 0.5);
});
