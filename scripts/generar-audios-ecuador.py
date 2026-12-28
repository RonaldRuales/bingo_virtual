"""
Genera los 90 audios MP3 del Diccionario Jocoso con voz neuronal real de Ecuador (es-EC).
Uso con uv (sin instalar nada global):
  uv run --with edge-tts python scripts/generar-audios-ecuador.py
  uv run --with edge-tts python scripts/generar-audios-ecuador.py --voice es-EC-LuisNeural
"""
import argparse
import asyncio
import os
import re
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
CALLS_JS = ROOT / "data" / "ecuador-calls.js"
OUT_DIR = ROOT / "assets" / "audio" / "balls"


def load_phrases():
    text = CALLS_JS.read_text(encoding="utf-8")
    matches = re.findall(r"\[(\d+),\s*'((?:\\'|[^'])*)'\]", text)
    items = [(int(n), p.replace("\\'", "'")) for n, p in matches]
    return sorted(items, key=lambda x: x[0])


def ball_letter_75(num: int) -> str:
    if 1 <= num <= 15:
        return "B"
    if 16 <= num <= 30:
        return "I"
    if 31 <= num <= 45:
        return "N"
    if 46 <= num <= 60:
        return "G"
    if 61 <= num <= 75:
        return "O"
    return ""


def build_text(num: int, phrase: str) -> str:
    letter = ball_letter_75(num)
    prefix = f"{letter}, {num}..." if letter else f"Número {num}..."
    return f"{prefix} {phrase}"


async def generate_one(sem, num: int, phrase: str, voice: str, rate: str, pitch: str):
    async with sem:
        out_path = OUT_DIR / f"{num:02d}.mp3"
        spoken = build_text(num, phrase)
        comm = edge_tts.Communicate(spoken, voice=voice, rate=rate, pitch=pitch)
        await comm.save(str(out_path))
        return out_path.name


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default="es-EC-AndreaNeural", help="es-EC-AndreaNeural o es-EC-LuisNeural")
    parser.add_argument("--out-dir", default="", help="Subcarpeta destino opcional (ej. assets/audio/balls/andrea)")
    parser.add_argument("--rate", default="+6%", help="Velocidad ej. +6%%")
    parser.add_argument("--pitch", default="+4Hz", help="Tono alegre ej. +4Hz")
    args = parser.parse_args()

    global OUT_DIR
    if args.out_dir:
        OUT_DIR = Path(args.out_dir).resolve()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    items = load_phrases()
    if len(items) == 0:
        raise SystemExit("No se encontraron frases en data/ecuador-calls.js")

    print(f"Generando {len(items)} audios con {args.voice} (rate={args.rate}, pitch={args.pitch})...")
    sem = asyncio.Semaphore(6)
    results = await asyncio.gather(*(generate_one(sem, n, p, args.voice, args.rate, args.pitch) for n, p in items))
    total_bytes = sum((OUT_DIR / r).stat().st_size for r in results)
    print(f"OK: {len(results)} MP3 creados en {OUT_DIR} ({total_bytes / (1024 * 1024):.2f} MB total)")


if __name__ == "__main__":
    asyncio.run(main())
