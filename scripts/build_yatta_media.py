"""Rebuild web derivatives from tracked originals. Requires ffmpeg, avifenc,
cwebp and Python fonttools[woff]. Run locally, never during deployment.
"""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import sys

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'yatta'
OUT = ROOT / 'fast'
OUT.mkdir(exist_ok=True)


def encode(*args):
    run(args, check=True)


def image(source, name, widths, fallback=True):
    with TemporaryDirectory() as work:
        png = Path(work) / 'frame.png'
        for width in widths:
            encode('ffmpeg', '-loglevel', 'error', '-y', '-i', source, '-vf',
                   f'scale={width}:-2:flags=lanczos', '-frames:v', '1', png)
            dest = OUT / f'{name}-{width}'
            encode('avifenc', '-s', '6', '-j', '4', '-q', '58', '-y', '420',
                   png, dest.with_suffix('.avif'))
            if fallback:
                encode('cwebp', '-quiet', '-m', '6', '-q', '79', png, '-o', dest.with_suffix('.webp'))


def loop(width, rate):
    with TemporaryDirectory() as work:
        for step in (1, 2):
            encode('ffmpeg', '-loglevel', 'error', '-y', '-i', ROOT / 'loop.mp4', '-an',
                   '-vf', f'scale={width}:-2:flags=lanczos', '-pix_fmt', 'yuv420p',
                   '-c:v', 'libx264', '-preset', 'slow', '-threads', '4', '-b:v', f'{rate}k',
                   '-pass', str(step), '-passlogfile', Path(work) / 'log', '-movflags', '+faststart',
                   OUT / f'loop-{width}.mp4' if step == 2 else Path(work) / 'first.mp4')


if __name__ == '__main__':
    encode(sys.executable, '-m', 'fontTools.subset', ROOT / 'unbounded.ttf', '--flavor=woff2',
           '--unicodes=U+0000-00FF,U+0300-036F,U+0400-045F,U+0490-0491,U+2000-206F,U+20AC,U+20BD,U+2116,U+2122,U+2190-2199,U+2212,U+2248,U+25B6,U+25CF,U+FEFF',
           '--layout-features=*', f'--output-file={OUT}/unbounded.woff2')
    loop(480, 485)
    loop(720, 875)
    for source in sorted(ROOT.glob('*.webp')):
        if source.stem != 'kitchen':
            image(source, source.stem, [624, 1152])
    for source in sorted((ROOT / 'thumb').glob('*.webp')):
        image(source, source.stem, [408], fallback=False)
    for source in sorted((ROOT / 'journal').glob('*.webp')):
        image(source, 'issue-' + source.stem, [756], fallback=False)
    for name in ['facade', 'open', 'chefs', 'noodles', 'serve', 'cat']:
        image(ROOT / f'{name}.jpg', name, [320 if name == 'cat' else 640])
