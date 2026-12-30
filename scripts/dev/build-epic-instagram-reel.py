#!/usr/bin/env python3
"""Assemble Glauka's mobile-first 9:16 Instagram Reel combining Google Flow Pro Veo clips,
zoomed-in REAL Glauka software scenes, Playwright IG safe-zone overlays, and 114 BPM music."""
from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO_ROOT = Path(__file__).resolve().parents[2]
SOURCE_SOFTWARE_MP4 = REPO_ROOT / "apps" / "website" / "media" / "glauka-promo-spot.mp4"
OUT_MP4 = REPO_ROOT / "apps" / "website" / "media" / "glauka-promo-reel-9x16.mp4"
OVERLAY_RENDERER = REPO_ROOT / "scripts" / "dev" / "render-epic-reel-overlays.mjs"

SCRATCH_ROOT = Path(
    r"C:\Users\maxde\.gemini\antigravity\brain\38abd328-bd40-44a2-b035-46248c0083ae\scratch\epic-reel"
)
CLIP1 = SCRATCH_ROOT / "flow_clip1.mp4"
CLIP2 = SCRATCH_ROOT / "flow_clip2.mp4"
CLIP3 = SCRATCH_ROOT / "flow_clip3.mp4"
MUSIC_WAV = SCRATCH_ROOT / "music_fallback.wav"
OVERLAYS_DIR = SCRATCH_ROOT / "overlays"
PARTS_DIR = SCRATCH_ROOT / "parts"


def run(cmd: list[str]) -> None:
    print("+", " ".join(str(c) for c in cmd))
    subprocess.run(cmd, check=True)


def ensure_inputs() -> None:
    for p in (SOURCE_SOFTWARE_MP4, CLIP1, CLIP2, CLIP3, MUSIC_WAV, OVERLAY_RENDERER):
        if not p.exists():
            raise FileNotFoundError(f"Missing required input: {p}")


def build_seg_hook(out_mp4: Path) -> float:
    dur = 6.50
    ov1 = OVERLAYS_DIR / "ov_hook1.png"
    ov2 = OVERLAYS_DIR / "ov_hook2.png"
    fc = (
        "[0:v]trim=start=0.15:duration=6.50,setpts=PTS-STARTPTS,"
        "fps=30,scale=1080:1920:flags=lanczos,setsar=1[v0];"
        "[1:v]format=rgba[o1];"
        "[2:v]format=rgba[o2];"
        "[v0][o1]overlay=0:0:enable='between(t,0,3.25)'[v1];"
        "[v1][o2]overlay=0:0:enable='gte(t,3.25)',format=yuv420p[vout];"
        "[0:a]atrim=start=0.15:duration=6.50,asetpts=PTS-STARTPTS,"
        "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        "volume=5dB,alimiter=limit=0.92[aout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(CLIP1),
        "-loop", "1", "-t", str(dur), "-i", str(ov1),
        "-loop", "1", "-t", str(dur), "-i", str(ov2),
        "-filter_complex", fc,
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
        "-c:a", "pcm_s16le",
        str(out_mp4),
    ])
    return dur


def build_seg_pivot(out_mp4: Path) -> float:
    dur = 3.60
    ov = OVERLAYS_DIR / "ov_pivot.png"
    fc = (
        f"[0:v]trim=start=3.40:duration={dur},setpts=PTS-STARTPTS,"
        "fps=30,scale=1080:1920:flags=lanczos,setsar=1[v0];"
        "[1:v]format=rgba[o1];"
        "[v0][o1]overlay=0:0,format=yuv420p[vout];"
        f"[0:a]atrim=start=3.40:duration={dur},asetpts=PTS-STARTPTS,"
        "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        "volume=5dB,alimiter=limit=0.92,afade=t=out:st=3.20:d=0.40[aout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(CLIP2),
        "-loop", "1", "-t", str(dur), "-i", str(ov),
        "-filter_complex", fc,
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
        "-c:a", "pcm_s16le",
        str(out_mp4),
    ])
    return dur


def build_sw_scene(
    out_mp4: Path,
    overlay_png: Path,
    inner_filter: str,
    dur: float,
) -> float:
    fc = (
        inner_filter
        + f";color=c=#f4f2ff:s=1080x1920:r=30:d={dur},format=rgba[canvas];"
        "[canvas][sw]overlay=36:455:shortest=1[comp];"
        "[1:v]format=rgba[ov];"
        "[comp][ov]overlay=0:0,format=yuv420p[vout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(SOURCE_SOFTWARE_MP4),
        "-loop", "1", "-t", str(dur), "-i", str(overlay_png),
        "-filter_complex", fc,
        "-map", "[vout]",
        "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
        str(out_mp4),
    ])
    return dur


def build_seg_payoff(out_mp4: Path) -> float:
    dur = 4.00
    ov = OVERLAYS_DIR / "ov_payoff.png"
    fc = (
        f"[0:v]trim=start=0.20:duration={dur},setpts=PTS-STARTPTS,"
        "fps=30,scale=1080:1920:flags=lanczos,setsar=1[v0];"
        "[1:v]format=rgba[o1];"
        "[v0][o1]overlay=0:0,format=yuv420p[vout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(CLIP3),
        "-loop", "1", "-t", str(dur), "-i", str(ov),
        "-filter_complex", fc,
        "-map", "[vout]",
        "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
        str(out_mp4),
    ])
    return dur


def build_seg_endcard(out_mp4: Path) -> float:
    dur = 3.50
    frames = int(round(dur * 30))
    ec = OVERLAYS_DIR / "endcard.png"
    fc = (
        f"[0:v]scale=2160:3840:flags=lanczos,"
        f"zoompan=z='1+0.03*(on/{frames})':d={frames}:"
        f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30,"
        f"setsar=1,format=yuv420p[vout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(ec),
        "-filter_complex", fc,
        "-map", "[vout]",
        "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
        str(out_mp4),
    ])
    return dur


def main() -> None:
    ensure_inputs()
    if PARTS_DIR.exists():
        shutil.rmtree(PARTS_DIR)
    PARTS_DIR.mkdir(parents=True, exist_ok=True)

    run(["node", str(OVERLAY_RENDERER), str(OVERLAYS_DIR)])

    p_hook = PARTS_DIR / "seg1_hook.mp4"
    p_pivot = PARTS_DIR / "seg2_pivot.mp4"
    p_ocr = PARTS_DIR / "seg3_ocr.mp4"
    p_tabs = PARTS_DIR / "seg4_tabs.mp4"
    p_illus = PARTS_DIR / "seg5_illus.mp4"
    p_views = PARTS_DIR / "seg6_views.mp4"
    p_payoff = PARTS_DIR / "seg7_payoff.mp4"
    p_endcard = PARTS_DIR / "seg8_endcard.mp4"

    d_hook = build_seg_hook(p_hook)
    d_pivot = build_seg_pivot(p_pivot)

    # Software Scene 1: OCR Offline da PDF (6.60s)
    ocr_filter = (
        "[0:v]trim=18.8:20.2,setpts=PTS-STARTPTS,"
        "crop=956:920:320:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[oa];"
        "[0:v]trim=20.0:23.0,setpts=PTS-STARTPTS,"
        "crop=956:920:'min(660,300+120*t)':132,scale=1008:970:flags=lanczos,fps=30,setsar=1[ob];"
        "[0:v]trim=23.0:25.2,setpts=PTS-STARTPTS,"
        "crop=956:920:482:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[oc];"
        "[oa][ob][oc]concat=n=3:v=1:a=0,unsharp=5:5:0.45:3:3:0.0,setsar=1[sw]"
    )
    d_ocr = build_sw_scene(p_ocr, OVERLAYS_DIR / "ov_sw_ocr.png", ocr_filter, 6.60)

    # Software Scene 2: 10 Mappe in 1 Clic (5.60s)
    tabs_filter = (
        "[0:v]trim=5.4:7.4,setpts=PTS-STARTPTS,"
        "crop=956:920:482:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[ta];"
        "[0:v]trim=7.8:12.6,setpts=0.75*(PTS-STARTPTS),"
        "crop=956:920:135:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[tb];"
        "[ta][tb]concat=n=2:v=1:a=0,unsharp=5:5:0.45:3:3:0.0,setsar=1[sw]"
    )
    d_tabs = build_sw_scene(p_tabs, OVERLAYS_DIR / "ov_sw_tabs.png", tabs_filter, 5.60)

    # Software Scene 3: Google AI Mode + Mappe Illustrate (6.60s)
    illus_filter = (
        "[0:v]trim=32.6:35.6,setpts=PTS-STARTPTS,"
        "crop=1280:640:320:260,scale=1008:-2:flags=lanczos,"
        "pad=1008:970:(ow-iw)/2:(oh-ih)/2:color=#eef0fb,fps=30,setsar=1[ia];"
        "[0:v]trim=38.2:41.8,setpts=PTS-STARTPTS,"
        "crop=956:920:470:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[ib];"
        "[ia][ib]concat=n=2:v=1:a=0,unsharp=5:5:0.45:3:3:0.0,setsar=1[sw]"
    )
    d_illus = build_sw_scene(p_illus, OVERLAYS_DIR / "ov_sw_illus.png", illus_filter, 6.60)

    # Software Scene 4: Flashcard & 7 Viste (5.80s)
    views_filter = (
        "[0:v]trim=44.6:47.8,setpts=PTS-STARTPTS,"
        "crop=956:920:482:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[va];"
        "[0:v]trim=48.8:51.4,setpts=PTS-STARTPTS,"
        "crop=956:920:135:132,scale=1008:970:flags=lanczos,fps=30,setsar=1[vb];"
        "[va][vb]concat=n=2:v=1:a=0,unsharp=5:5:0.45:3:3:0.0,setsar=1[sw]"
    )
    d_views = build_sw_scene(p_views, OVERLAYS_DIR / "ov_sw_views.png", views_filter, 5.80)

    d_payoff = build_seg_payoff(p_payoff)
    d_endcard = build_seg_endcard(p_endcard)

    total_dur = d_hook + d_pivot + d_ocr + d_tabs + d_illus + d_views + d_payoff + d_endcard
    beat_drop_t = d_hook + d_pivot
    music_delay_ms = int(round((beat_drop_t - 1.25) * 1000))
    music_fade_start = total_dur - 2.20

    concat_list = PARTS_DIR / "concat.txt"
    segments = [p_hook, p_pivot, p_ocr, p_tabs, p_illus, p_views, p_payoff, p_endcard]
    concat_list.write_text("\n".join(f"file '{s.as_posix()}'" for s in segments), encoding="utf-8")

    # Concatenate normalized video stream silently first (avoid re-decode discrepancies),
    # then mux mastered stereo SFX + 114 BPM upbeat track cleanly.
    v_only = PARTS_DIR / "video_all.mp4"
    run([
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", str(concat_list),
        "-c:v", "copy", "-an",
        str(v_only),
    ])

    audio_fc = (
        "[1:a][2:a]concat=n=2:v=0:a=1,apad=whole_dur={total_dur:.3f}[sfx];"
        "[3:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        "volume=-1.5dB,adelay={delay_ms}|{delay_ms},"
        "atrim=0:{total_dur:.3f},"
        "afade=t=out:st={fade_st:.3f}:d=2.20[mus];"
        "[sfx][mus]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,"
        "loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
    ).format(total_dur=total_dur, delay_ms=music_delay_ms, fade_st=music_fade_start)

    OUT_MP4.parent.mkdir(parents=True, exist_ok=True)
    run([
        "ffmpeg", "-y",
        "-i", str(v_only),
        "-i", str(p_hook),
        "-i", str(p_pivot),
        "-i", str(MUSIC_WAV),
        "-filter_complex", audio_fc,
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-t", f"{total_dur:.3f}",
        str(OUT_MP4),
    ])
    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"Built final reel: {OUT_MP4} ({total_dur:.2f}s, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
