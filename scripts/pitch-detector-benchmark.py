#!/usr/bin/env python3
"""Звірити детектори висоти Natural Tuner із незалежними еталонами.

НАВІЩО. У репозиторії два детектори — YIN і MPM — і MPM уживається саме як
незалежна перевірка YIN. Але обидва написані тут-таки, тож спільна помилка
лишалася б непоміченою: якщо обидва однаково неправильно беруть октаву,
вони «погодяться» один з одним.

Цей скрипт додає ТРЕТІЙ бік — реалізації, написані не тут:
`librosa.pyin` (Mauch & Dixon, 2014) і `librosa.yin`.

ЩО РАХУЄТЬСЯ. Для кожного сигналу з відомою основною частотою — відхилення
кожного детектора від істини в центах (1200 · log2(f/t)). Менше — краще.

ВІДТВОРЕННЯ:

    pip install librosa
    npm install
    python3 scripts/pitch-detector-benchmark.py

Скрипт сам генерує сигнали, сам викликає TS-детектори через Node і сам
друкує таблицю. Записи з репозиторію не потрібні.

КОД ВИХОДУ:
    0 — детектори репозиторію в межах 1 цента на всіх сигналах
    1 — є сигнал із більшим відхиленням
"""
from __future__ import annotations

import json
import math
import pathlib
import subprocess
import sys
import wave

import numpy as np

SAMPLE_RATE = 48000
DURATION_S = 1.0
WORK = pathlib.Path(__file__).resolve().parent.parent / ".bench-pitch"

DEFAULT_HARMONICS = (1.0, 0.42, 0.21, 0.10, 0.05)

# (ім'я, частота, harmonics, noise, масштаб, опис)
Case = tuple[str, float, tuple[float, ...], float, float, str]

CLEAN: list[Case] = [
    ("f0_177.5", 177.5, DEFAULT_HARMONICS, 0.002, 1.0, "виміряна f0 інструмента"),
    ("d3_146.83", 146.83, DEFAULT_HARMONICS, 0.002, 1.0, "D3"),
    ("a3_220.0", 220.0, DEFAULT_HARMONICS, 0.002, 1.0, "A3"),
    ("a4_440.0", 440.0, DEFAULT_HARMONICS, 0.002, 1.0, "A4"),
    ("e5_659.26", 659.26, DEFAULT_HARMONICS, 0.002, 1.0, "E5"),
]

# Саме тут детектори зазвичай розходяться — тому кожен випадок МУСИТЬ
# відрізнятися параметрами, інакше таблиця показує той самий сигнал чотири рази.
EDGE: list[Case] = [
    ("strong2nd_177.5", 177.5, (0.6, 1.0, 0.15, 0.05, 0.02), 0.002, 1.0,
     "друга гармоніка голосніша за основну"),
    ("weak_fund_177.5", 177.5, (0.15, 1.0, 0.4, 0.2, 0.1), 0.002, 1.0,
     "основна слабка (0.15 від другої)"),
    ("noisy_177.5", 177.5, DEFAULT_HARMONICS, 0.06, 1.0, "шум 0.06 RMS"),
    ("quiet_177.5", 177.5, DEFAULT_HARMONICS, 0.002, 0.15, "тихий сигнал"),
    ("low_98.0", 98.0, DEFAULT_HARMONICS, 0.002, 1.0, "низька нота"),
    ("high_880.0", 880.0, DEFAULT_HARMONICS, 0.002, 1.0, "висока нота"),
]


def flute_like(f0: float, harmonics: tuple[float, ...], noise: float, scale: float, seed: int = 7) -> np.ndarray:
    """Тон, схожий на бансурі: основна й гармоніки зі спадом плюс легкий шум."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(SAMPLE_RATE * DURATION_S)) / SAMPLE_RATE
    signal = np.zeros_like(t)
    for index, amplitude in enumerate(harmonics, start=1):
        signal += amplitude * np.sin(2 * np.pi * f0 * index * t + index * 0.3)
    signal += noise * rng.standard_normal(t.size)
    envelope = np.minimum(1.0, np.minimum(t / 0.05, (DURATION_S - t) / 0.05))
    return (signal * envelope * 0.25 * scale).astype(np.float32)


def write_wav(path: pathlib.Path, samples: np.ndarray) -> None:
    pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(pcm.tobytes())


def read_wav(path: pathlib.Path) -> np.ndarray:
    with wave.open(str(path), "rb") as handle:
        frames = handle.readframes(handle.getnframes())
    return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


NODE_RUNNER = r"""
const { readFileSync, readdirSync } = require("node:fs");
const { detectPitchYin } = require(process.argv[2] + "/yin.js");
const { detectPitchMpm } = require(process.argv[2] + "/mpm.js");
const SR = 48000;
function readWav(path) {
  const buf = readFileSync(path);
  let pos = 12;
  while (pos < buf.length - 8) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === "data") {
      const count = Math.floor(size / 2);
      const out = new Float32Array(count);
      for (let i = 0; i < count; i += 1) out[i] = buf.readInt16LE(pos + 8 + i * 2) / 32768;
      return out;
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error("no data chunk");
}
const dir = process.argv[3];
const rows = {};
for (const name of readdirSync(dir).sort()) {
  if (!name.endsWith(".wav")) continue;
  const samples = readWav(dir + "/" + name);
  const mid = Math.floor(samples.length / 2);
  const frame = samples.subarray(mid - 1024, mid + 1024);
  const yin = detectPitchYin(frame, SR);
  const mpm = detectPitchMpm(frame, SR);
  rows[name] = [yin ? yin.frequencyHz : null, mpm ? mpm.frequencyHz : null];
}
console.log(JSON.stringify(rows));
"""


def cents(measured: float, truth: float) -> float:
    return 1200.0 * math.log2(measured / truth)


def main() -> int:
    try:
        import librosa
    except ImportError:
        print("потрібен librosa: pip install librosa", file=sys.stderr)
        return 2

    repo_root = pathlib.Path(__file__).resolve().parent.parent
    compiled = WORK / "js"
    compiled.mkdir(parents=True, exist_ok=True)

    tsc = repo_root / "node_modules" / ".bin" / "tsc"
    if not tsc.exists():
        print("потрібні залежності: npm install", file=sys.stderr)
        return 2

    subprocess.run(
        [str(tsc), "src/audio/yin.ts", "src/audio/mpm.ts", "--outDir", str(compiled),
         "--module", "commonjs", "--target", "es2020", "--skipLibCheck"],
        cwd=repo_root, check=True,
    )

    # Корінь пакета оголошений як ESM ("type": "module"), тому скомпільовані
    # CommonJS-файли треба позначити явно — інакше Node читає їх як модулі
    # й падає на `exports is not defined`.
    (compiled / "package.json").write_text('{"type":"commonjs"}\n', encoding="utf-8")

    runner = WORK / "runner.cjs"
    runner.write_text(NODE_RUNNER, encoding="utf-8")

    failures = 0
    for title, cases, directory in (
        ("ТОЧНІ ТОНИ", CLEAN, WORK / "clean"),
        ("КРАЙОВІ ВИПАДКИ", EDGE, WORK / "edge"),
    ):
        directory.mkdir(parents=True, exist_ok=True)
        for name, frequency, harmonics, noise, scale, _description in cases:
            write_wav(directory / f"{name}.wav", flute_like(frequency, harmonics, noise, scale))

        result = subprocess.run(
            ["node", str(runner), str(compiled), str(directory)],
            capture_output=True, text=True, check=True,
        )
        repo_values = json.loads(result.stdout)

        print(f"\n{title}")
        print(f"{'сигнал':20}{'еталон':>9}{'YIN репо':>10}{'MPM репо':>10}{'pYIN':>9}{'YIN lib':>9}   (центи)")

        for name, frequency, _harmonics, _noise, _scale, _description in cases:
            samples = read_wav(directory / f"{name}.wav")
            pyin, _, _ = librosa.pyin(samples, fmin=65, fmax=1200, sr=SAMPLE_RATE,
                                      frame_length=2048, hop_length=512)
            yin_ref = librosa.yin(samples, fmin=65, fmax=1200, sr=SAMPLE_RATE,
                                  frame_length=2048, hop_length=512)
            pyin_value = float(np.nanmedian(pyin)) if np.any(~np.isnan(pyin)) else None
            yin_value = float(np.nanmedian(yin_ref)) if np.any(~np.isnan(yin_ref)) else None

            yin_repo, mpm_repo = repo_values[f"{name}.wav"]
            cells = []
            for value in (yin_repo, mpm_repo, pyin_value, yin_value):
                cells.append("      —  " if value is None else f"{cents(value, frequency):+9.2f}")
            worst_repo = max(abs(cents(v, frequency)) for v in (yin_repo, mpm_repo) if v)
            if worst_repo > 1.0:
                failures += 1
            print(f"{name:20}{frequency:9.2f}{cells[0]:>10}{cells[1]:>10}{cells[2]:>9}{cells[3]:>9}")

    print()
    if failures:
        print(f"ПРОВАЛЕНО: {failures} сигнал(ів) із відхиленням понад 1 цент", file=sys.stderr)
        return 1
    print("усі сигнали: детектори репозиторію в межах 1 цента від істини")
    return 0


if __name__ == "__main__":
    sys.exit(main())
