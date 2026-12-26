"""Films the scenes in public/films.js for phones.

Working out how a window shatters is too much for many phones to do smoothly, so it is done here once,
at full quality, and phones play the result as ordinary video. The sounds are not in the picture: each film has
a list of them with their moments, which the phone plays in step with the video.

    PORT=3005 node server.js &
    python3 art/films.py http://localhost:3005 [name ...]
"""
import base64, itertools, json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'film')
W, H, FPS = 648, 1296, 60
JOBS = {f'window-{n}-{r}': ('window', dict(window=n, result=r), 0, 99) for n in range(1, 6) for r in ('broken', 'held')}
JOBS['glazierSafe'] = ('glazierSafe', {}, 1.2, 0)
JOBS['glazierFound'] = ('glazierFound', {}, 1.5, 99)
for n in (2, 3, 4): JOBS[f'noCandles-{n}'] = ('noCandles', dict(thorns=n), 1.5, 0)
for w in sorted(itertools.combinations(range(1, 6), 3), key=lambda w: (w != (1, 2, 3), w)): JOBS['threeBroken-' + ''.join(map(str, w))] = ('threeBroken', dict(windows=list(w)), 1.2, 4.7)
# name: scene, its options, how long to stay on the last moment, and until when to film 60 pictures a second instead of 30

BUILD = """async ([name, options, w, h]) => {
  const { Film } = await import('/films.js'), host = document.createElement('div');
  host.style.cssText = `position:fixed;inset:0;z-index:99;width:${w}px;height:${h}px`; document.body.append(host);
  window.F?.stop(); const f = (window.F = new Film(host, name, options, {})); f.dpr = 1; f.cues = [];
  await f.build(); return f.scene.length; }"""
SHOOT = "(t) => { F.seek(t); return F.r.canvas.toDataURL('image/jpeg', 0.96); }"

def film(page, name, scene, options, stay, fast):
    length = page.evaluate(BUILD, [scene, options, W, H]) + stay; path = os.path.join(OUT, name + '.mp4'); began = time.time()
    enc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'slow', '-crf', '25', '-x264-params', 'aq-mode=3:aq-strength=0.9:deblock=-1,-1:keyint=120:colorprim=bt709:transfer=bt709:colormatrix=bt709', '-movflags', '+faststart', '-an', path + '.part.mp4'], stdin=subprocess.PIPE)
    last = None
    for i in range(int(length * FPS)):
        t = i / FPS
        if last is None or t < fast or i % 2 == 0: last = base64.b64decode(page.evaluate(SHOOT, t).split(',')[1])
        enc.stdin.write(last)
    enc.stdin.close(); assert enc.wait() == 0; os.replace(path + '.part.mp4', path)
    cues = [{k: round(v, 3) if isinstance(v, float) else v for k, v in c.items()} for c in page.evaluate('F.cues')]
    json.dump(dict(title=page.evaluate('F.scene.title'), length=round(length, 3), cues=cues), open(os.path.join(OUT, name + '.json'), 'w'), separators=(',', ':'))
    print(name, f'{length:.1f} s', os.path.getsize(path) // 1024, 'KB,', round(time.time() - began), 's to film', flush=True)

if __name__ == '__main__':
    base, *names = sys.argv[1:]; os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for name in names or [n for n in JOBS if not os.path.exists(os.path.join(OUT, n + '.json'))]:
            page = browser.new_context(viewport=dict(width=W, height=H), bypass_csp=True).new_page(); page.goto(base)
            film(page, name, *JOBS[name]); page.context.close()
        browser.close()
