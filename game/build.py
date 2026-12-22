import os, sys
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', '..', 'files', 'rust-front.html')
head = open(os.path.join(here,'00_head.html'), encoding='utf-8').read()
import base64
def durl(fn, mime):
    with open(os.path.join(here,'assets',fn),'rb') as f: return 'data:'+mime+';base64,'+base64.b64encode(f.read()).decode()
head = head.replace('{{LOADING_IMG}}', durl('loading.jpg','image/jpeg')).replace('{{ICON_IMG}}', durl('icon.jpg','image/jpeg')).replace('{{TITLE_FONT}}', durl('title.woff2','font/woff2'))
three = open(os.path.join(here,'three.min.js'), encoding='utf-8').read()
parts = ['01_data.js','02_maps.js','03_audio.js','04_sim_core.js','05_sim_update.js','05b_air.js','06a_models.js','06b_world.js','06c_render.js','07_net.js','08_ui.js','09_boot.js']
js = '\n'.join(open(os.path.join(here,p), encoding='utf-8').read() for p in parts)
# ---- embed real recorded audio samples (CC0 SFX + MIT nature ambience) as base64 ----
def audio_data(sub):
    d = os.path.join(here,'assets',sub); out = {}
    if os.path.isdir(d):
        for fn in sorted(os.listdir(d)):
            if fn.lower().endswith('.mp3'):
                with open(os.path.join(d,fn),'rb') as f: out[fn[:-4]] = 'data:audio/mpeg;base64,'+base64.b64encode(f.read()).decode()
    return out
sfx_data = audio_data('sfx'); amb_data = {}  # nature ambience removed (player request): war game, no bird/river loops
audio_js = 'const SFX_DATA = ' + __import__('json').dumps(sfx_data) + ';\nconst AMB_DATA = ' + __import__('json').dumps(amb_data) + ';\n'
js = audio_js + js
out_dir = os.path.dirname(out)
if out_dir: os.makedirs(out_dir, exist_ok=True)
open(os.path.join(here,'_game_all.js'),'w',encoding='utf-8').write(js)
html = head + '\n<!-- three.js r160 (MIT) inlined for offline use -->\n<script>\n' + three + '\n</script>\n<script>\n' + js + '\n</script>\n</body>\n</html>\n'
open(out,'w',encoding='utf-8').write(html)
print('built', os.path.abspath(out), len(html), 'bytes; js', len(js))
