"""Animate one captured tutorial and mux it with the logo sting and a music track.

    python scripts/tutorials/compose.py <capture-dir> <out.mp4> [--sting-cut short|full]
        [--music M.mp3] [--sting S.mp4] [--preview]

Needs the packages in `requirements.txt`, local tools and not repository dependencies.
The music is "The Last Dragon" from Fantasy Pack Vol 2 by DmitryTrots, licensed from AudioJungle.
The licence bars redistributing it, so it is not committed: put your own copy at `MUSIC`.
"""

import argparse
import atexit
import glob
import json
import math
import subprocess
from functools import lru_cache
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = Path(__file__).resolve().parents[2]
MEDIA = Path(__file__).resolve().parent / "media"
FPS = 30
SIZE = (1920, 1080)
# The app window's place under the caption band.
PANEL = (152, 144, 1616, 909)
RADIUS = 14
MOVE_MS = 620
CAMERA_MS = 700
CAPTION_MS = 220
CARD_FADE_MS = 350
CLICK_MS = 260
DRAG_MS = 1100
# The sting's own seconds. The short cut opens on the flash, then dissolves from the finished logo
# to the maker's mark, skipping the slow build and the hold.
STING_CUTS = {
    "full": [(0.0, 9.4)],
    "short": [(3.55, 7.4), (8.0, 9.4)],
}
STING_DISSOLVE = 0.3
# When the music starts, before the sting ends.
MUSIC_LEAD = 0.9
MUSIC = MEDIA / "the-last-dragon.mp3"
# The track's own seconds. Its opening section returns 101.096 s later, so a jump from the loop's end
# to its start stays on the beat, and its last notes fade from `MUSIC_ENDS`.
MUSIC_LOOP = (31.90358, 133.0)
MUSIC_ENDS = 156.0
MUSIC_DISSOLVE = 0.3


def run(*args):
    done = subprocess.run([FFMPEG, "-hide_banner", *map(str, args)], capture_output=True, text=True,
                          encoding="utf-8", errors="replace")
    if done.returncode:
        raise SystemExit(done.stderr[-3000:])
    return done.stderr


def ease(t):
    t = min(max(t, 0.0), 1.0)
    return 4 * t**3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Composer:
    """Plays the timeline, writing one RGB frame at a time to `sink`."""

    def __init__(self, source, manifest, backdrop, sink):
        self.source = source
        self.manifest = manifest
        self.sink = sink
        self.frames = 0
        self.window = (manifest["window"]["width"], manifest["window"]["height"])
        self.whole = (0.0, 0.0, float(self.window[0]))
        self.backdrop = self.smooth(backdrop.convert("RGB").resize(SIZE))
        self.stage = self.build_stage()
        self.mask = Image.new("L", PANEL[2:], 0)
        ImageDraw.Draw(self.mask).rounded_rectangle((0, 0, PANEL[2] - 1, PANEL[3] - 1), RADIUS, 255)
        self.pointer = self.load("cursor.png")
        self.shot = self.caption = self.previous_caption = None
        self.caption_age = 10**6
        self.camera = self.camera_from = self.camera_to = self.whole
        self.camera_age = 10**6
        self.cursor = (0.0, 0.0)
        self.ghost = None
        self.ripple = None
        self.blend = None
        self.still_key = self.still = None

    @staticmethod
    def smooth(backdrop):
        """The sting's last frame without its compression ghost of the logo, dithered against bands."""
        soft = np.asarray(backdrop.filter(ImageFilter.GaussianBlur(45)), dtype=np.float32)
        grain = np.random.default_rng(1).normal(0, 1.2, soft.shape[:2])[..., None]
        return Image.fromarray(np.clip(soft + grain, 0, 255).astype(np.uint8))

    def load(self, name):
        return Image.open(self.source / name).convert("RGBA")

    def build_stage(self):
        x, y, w, h = PANEL
        shade = Image.new("L", SIZE, 0)
        ImageDraw.Draw(shade).rounded_rectangle((x - 4, y + 6, x + w + 4, y + h + 14), RADIUS, 170)
        shade = shade.filter(ImageFilter.GaussianBlur(16))
        stage = Image.composite(Image.new("RGB", SIZE, (6, 9, 11)), self.backdrop, shade)
        ImageDraw.Draw(stage).rounded_rectangle(
            (x - 2, y - 2, x + w + 1, y + h + 1), RADIUS + 2, outline=(122, 98, 74), width=2)
        return stage

    @lru_cache(maxsize=4)
    def image(self, name):
        return Image.open(self.source / name).convert("RGB")

    @lru_cache(maxsize=8)
    def lettering(self, name):
        return self.load(name)

    def crop(self, name, camera):
        scale = self.manifest["shotScale"]
        x, y, w = camera
        h = w * 9 / 16
        return self.image(name).resize(
            PANEL[2:], Image.Resampling.LANCZOS,
            box=(x * scale, y * scale, min((x + w) * scale, self.image(name).width),
                 min((y + h) * scale, self.image(name).height)))

    def to_screen(self, point):
        x, y, w = self.camera
        zoom = PANEL[2] / w
        return (PANEL[0] + (point[0] - x) * zoom, PANEL[1] + (point[1] - y) * zoom)

    @staticmethod
    def in_panel(at):
        """Whether a screen point is on the window: a zoom can leave the cursor over the caption."""
        x, y, w, h = PANEL
        return x <= at[0] <= x + w and y <= at[1] <= y + h

    def base(self):
        """The stage and the window, cached while neither the shot nor the camera changes."""
        key = (self.shot, self.camera, self.blend)
        if key != self.still_key:
            view = self.crop(self.shot, self.camera)
            if self.blend:
                view = Image.blend(self.crop(self.blend[0], self.camera), view, self.blend[1])
            self.still = self.stage.copy()
            self.still.paste(view, PANEL[:2], self.mask)
            self.still_key = key
        return self.still

    def draw_caption(self, frame, name, alpha):
        if not name or alpha <= 0:
            return
        band = self.lettering(f"caption-{name}.png")
        opacity = band.getchannel("A").point(lambda v: int(v * min(alpha, 1)))
        frame.paste(band.convert("RGB"), (0, 0), opacity)

    def tick(self):
        """Draw and write one frame, and advance every running animation by its length."""
        step = 1000 / FPS
        if self.camera_age < CAMERA_MS:
            self.camera_age += step
            self.camera = lerp(self.camera_from, self.camera_to, ease(self.camera_age / CAMERA_MS))
        frame = self.base().copy()
        self.caption_age += step
        half = CAPTION_MS / 2
        self.draw_caption(frame, self.previous_caption, 1 - self.caption_age / half)
        self.draw_caption(frame, self.caption, (self.caption_age - half) / half)
        at = self.to_screen(self.cursor)
        if self.ripple is not None and self.in_panel(at):
            self.draw_ripple(frame, at)
        if self.ghost:
            frame.paste(self.ghost, (int(at[0]) + 26, int(at[1]) + 16), self.ghost)
        if self.ghost or self.in_panel(at):
            frame.paste(self.pointer, (int(at[0]) - 6, int(at[1]) - 4), self.pointer)
        self.write(frame)

    def draw_ripple(self, frame, at):
        t = self.ripple
        radius = 14 + 34 * t
        layer = Image.new("RGBA", (120, 120))
        ImageDraw.Draw(layer).ellipse(
            (60 - radius, 60 - radius, 60 + radius, 60 + radius),
            outline=(255, 205, 140, int(255 * (1 - t))), width=6,
            fill=(255, 205, 140, int(90 * (1 - t))))
        frame.paste(layer, (int(at[0]) - 60, int(at[1]) - 60), layer)

    def write(self, frame):
        self.sink.write(np.asarray(frame, dtype=np.uint8).tobytes())
        self.frames += 1

    def play(self, ms):
        for _ in range(max(1, round(ms * FPS / 1000))):
            self.tick()

    def glide(self, to, ms):
        start, count = self.cursor, max(1, round(ms * FPS / 1000))
        for index in range(count):
            self.cursor = lerp(start, to, ease((index + 1) / count))
            self.tick()

    def on_scene(self, event):
        self.shot = event["shot"]
        self.cursor = tuple(event["cursor"])
        self.camera = self.camera_from = self.camera_to = self.whole
        self.camera_age = 10**6
        self.caption = self.previous_caption = None

    def on_card(self, event):
        card = self.lettering(f"card-{event['card']}.png")
        count = round(event["ms"] * FPS / 1000)
        fade = CARD_FADE_MS * FPS / 1000
        for index in range(count):
            alpha = min(1, (index + 1) / fade, 1 if event.get("last") else (count - index) / fade)
            frame = self.backdrop.copy()
            frame.paste(card.convert("RGB"), (0, 0),
                        card.getchannel("A").point(lambda v, a=alpha: int(v * a)))
            self.write(frame)

    def on_caption(self, event):
        self.previous_caption, self.caption = self.caption, event["caption"]
        self.caption_age = 0

    def on_camera(self, event):
        rect = tuple(map(float, event["rect"])) if event["rect"] else self.whole
        width, height = self.window
        x = min(rect[0], width - rect[2])
        y = min(rect[1], height - rect[2] * 9 / 16)
        self.camera_from, self.camera_to, self.camera_age = self.camera, (x, y, rect[2]), 0

    def on_hold(self, event):
        self.play(event["ms"])

    def on_move(self, event):
        self.glide(tuple(event["to"]), MOVE_MS)

    def on_click(self, _event):
        count = round(CLICK_MS * FPS / 1000)
        for index in range(count):
            self.ripple = index / count
            self.tick()
        self.ripple = None

    def on_shot(self, event):
        previous, self.shot = self.shot, event["shot"]
        count = round(event["fadeMs"] * FPS / 1000)
        for index in range(count):
            self.blend = (previous, (index + 1) / (count + 1))
            self.tick()
        self.blend = None

    def on_drag(self, event):
        found = glob.glob(str(ROOT / event["icon"]))
        if not found:
            raise SystemExit(f"no drag icon at {event['icon']}: harvest the Foundry chrome first")
        icon = Image.open(found[0]).convert("RGBA").resize((72, 72))
        ghost = Image.new("RGBA", (330, 88))
        pen = ImageDraw.Draw(ghost)
        pen.rounded_rectangle((0, 0, 329, 87), 12, (32, 42, 48, 240), (240, 195, 145, 255), 2)
        ghost.paste(icon, (8, 8), icon)
        pen.text((92, 44), event["label"], (255, 244, 226, 255), anchor="lm",
                 font=ImageFont.load_default(28))
        if not event.get("here"):
            # Foundry's sidebar is docked at the right, outside the app window.
            x, y, w = self.camera_to
            self.glide((x + w * 1.02, y + w * 0.25), 420)
        self.ghost = ghost
        self.glide(tuple(event["to"]), DRAG_MS)
        self.play(120)
        self.ghost = None

    def run(self):
        events = self.manifest["timeline"]
        for index, event in enumerate(events):
            if event["type"] == "card":
                event["last"] = index == len(events) - 1
            getattr(self, f"on_{event['type']}")(event)


def loudness(path):
    report = run("-i", path, "-af", "loudnorm=print_format=json", "-f", "null", "-")
    return json.loads(report[report.rindex("{"):report.rindex("}") + 1])


def encoder(args):
    speed = ["-preset", "ultrafast", "-crf", "26"] if args.preview else [
        "-preset", "slow", "-crf", "16"]
    return ["-c:v", "libx264", *speed, "-pix_fmt", "yuv420p", "-r", str(FPS),
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]


def cut_sting(args, target):
    """Write the chosen cut of the sting, dissolving between its parts; answers its length."""
    parts = STING_CUTS[args.sting_cut]
    chain, length = [], 0.0
    for index, (start, end) in enumerate(parts):
        chain.append(f"[0:v]trim={start}:{end},setpts=PTS-STARTPTS,fps={FPS},"
                     f"settb=AVTB,format=yuv420p[v{index}]")
        chain.append(f"[0:a]atrim={start}:{end},asetpts=PTS-STARTPTS[a{index}]")
    video, audio, length = "v0", "a0", parts[0][1] - parts[0][0]
    for index in range(1, len(parts)):
        offset = length - STING_DISSOLVE
        chain.append(f"[{video}][v{index}]xfade=duration={STING_DISSOLVE}:offset={offset}[x{index}]")
        chain.append(f"[{audio}][a{index}]acrossfade=d={STING_DISSOLVE}[y{index}]")
        video, audio = f"x{index}", f"y{index}"
        length += parts[index][1] - parts[index][0] - STING_DISSOLVE
    chain.append(f"[{video}]fade=t=in:d=0.12[v]")
    chain.append(f"[{audio}]afade=t=in:d=0.08,afade=t=out:st={length - 0.7}:d=0.7[a]")
    run("-y", "-i", args.sting, "-filter_complex", ";".join(chain), "-map", "[v]", "-map", "[a]",
        *encoder(args), "-c:a", "pcm_s16le", target)
    return length


def music_bed(length, source, loops=True):
    """A filter chain giving `[bed]`, `length` seconds of the track, looped only if it must be."""
    start, end = MUSIC_LOOP
    jumps = max(0, math.ceil((length - MUSIC_ENDS) / (end - start))) if loops else 0
    if not jumps:
        return f"[{source}:a]atrim=0:{length},asetpts=PTS-STARTPTS[bed];"
    names = [f"m{index}" for index in range(jumps + 1)]
    chain = f"[{source}:a]asplit={len(names)}" + "".join(f"[{name}in]" for name in names) + ";"
    for index, name in enumerate(names):
        opens = start if index else 0
        closes = f":{end + MUSIC_DISSOLVE}" if index < jumps else ""
        chain += f"[{name}in]atrim={opens}{closes},asetpts=PTS-STARTPTS[{name}];"
    joined = names[0]
    for index, name in enumerate(names[1:], 1):
        chain += f"[{joined}][{name}]acrossfade=d={MUSIC_DISSOLVE}:c1=qsin:c2=qsin[j{index}];"
        joined = f"j{index}"
    return chain + f"[{joined}]atrim=0:{length},asetpts=PTS-STARTPTS[bed];"


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sting", type=Path, default=MEDIA / "logo-sting.mp4")
    parser.add_argument("--music", type=Path, default=MUSIC)
    parser.add_argument("--sting-cut", choices=STING_CUTS, default="short")
    parser.add_argument("--music-lufs", type=float, default=-19.0)
    parser.add_argument("--preview", action="store_true", help="encode fast, for checking")
    args = parser.parse_args()
    if not args.music.is_file():
        parser.error(f"no music at {args.music}: it is licensed, so it is not in the repository")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    work = args.output.with_suffix("")
    sting, body, mixed = (work.with_name(f"{work.name}.{part}") for part in
                          ("sting.mkv", "body.mkv", "mixed.mkv"))
    backdrop = work.with_name(f"{work.name}.backdrop.png")
    for part in (sting, body, mixed, backdrop):
        atexit.register(part.unlink, missing_ok=True)
    manifest = json.loads((args.source / "manifest.json").read_text(encoding="utf-8"))

    run("-y", "-ss", "9.3", "-i", args.sting, "-frames:v", "1", backdrop)
    intro = cut_sting(args, sting)
    pipe = subprocess.Popen(
        [FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", "%dx%d" % SIZE, "-r", str(FPS), "-i", "-", *encoder(args), str(body)],
        stdin=subprocess.PIPE)
    composer = Composer(args.source, manifest, Image.open(backdrop), pipe.stdin)
    composer.run()
    pipe.stdin.close()
    if pipe.wait():
        raise SystemExit("the body did not encode")

    total = intro + composer.frames / FPS
    start = intro - MUSIC_LEAD
    gain = args.music_lufs - float(loudness(args.music)["input_i"])
    # The loop points are this track's own; any other track repeats whole.
    loops = args.music.name == MUSIC.name
    repeat = [] if loops else ["-stream_loop", "-1"]
    chain = (
        f"[0:v][1:v]concat=n=2:v=1[v];"
        f"{music_bed(total - start, 2, loops)}[bed]volume={gain}dB,"
        f"afade=t=in:d=1.2,afade=t=out:st={total - start - 4}:d=4,"
        f"aresample=48000,adelay={int(start * 1000)}:all=1[m];"
        f"[0:a]aresample=48000,volume=-3dB,apad=whole_dur={total}[s];"
        f"[s][m]amix=inputs=2:normalize=0:duration=first[a]"
    )
    run("-y", "-i", sting, "-i", body, *repeat, "-i", args.music,
        "-filter_complex", chain, "-map", "[v]", "-map", "[a]", *encoder(args),
        "-c:a", "pcm_s16le", "-t", total, mixed)
    # YouTube plays at -14 LUFS and turns louder uploads down.
    heard = loudness(mixed)
    norm = ("loudnorm=I=-14:TP=-1.5:LRA=11:linear=true"
            f":measured_I={heard['input_i']}:measured_TP={heard['input_tp']}"
            f":measured_LRA={heard['input_lra']}:measured_thresh={heard['input_thresh']}"
            f":offset={heard['target_offset']}")
    run("-y", "-i", mixed, "-c:v", "copy", "-af", norm, "-ar", "48000", "-c:a", "aac",
        "-b:a", "320k", "-movflags", "+faststart", args.output)
    print(f"wrote {args.output} ({total:.1f}s)")


if __name__ == "__main__":
    main()
