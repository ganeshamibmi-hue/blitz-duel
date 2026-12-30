# Bundles the game into ONE offline HTML file (three.js + all modules inlined).
import json, re, pathlib
root = pathlib.Path(__file__).parent
import re, hashlib
# every module address carries the hash of its content, so a cached old file can never be mixed with a new page
idx = (root / 'index.html').read_text(encoding='utf-8')
ver = {f: f + '?v=' + hashlib.sha256((root / f).read_bytes()).hexdigest()[:10] for f in ['three.module.js'] + sorted('js/' + p.name for p in (root / 'js').glob('*.js'))}
late = {'js/sfx.js', 'js/p2p.js', 'js/cloud.js'}
tags = '<script type="importmap">' + json.dumps({'imports': {'./' + f: './' + v for f, v in ver.items()}}) + '</script>\n' + '\n'.join(f'<link rel="modulepreload" href="{v}">' for f, v in ver.items() if f not in late)
idx = re.sub(r'<!--mods-->.*?<!--/mods-->', lambda m: '<!--mods-->' + tags + '<!--/mods-->', idx, flags=re.S)
idx = re.sub(r'<script type="module" src="js/main.js[^"]*">', lambda m: f'<script type="module" src="{ver["js/main.js"]}">', idx)
(root / 'index.html').write_text(idx, encoding='utf-8')
html = re.sub(r'<!--mods-->.*?<!--/mods-->', '', idx, flags=re.S)
html = re.sub(r'<script type="module" src="js/main.js[^"]*">', '<script type="module" src="js/main.js">', html)
mods = [('three', 'three.module.js', {}),
        ('sfx', 'js/sfx.js', {}),
        ('song', 'js/song.js', {}),
        ('theme', 'js/theme.js', {}),
        ('audio', 'js/audio.js', {'./theme.js': 'theme', './song.js': 'song', './sfx.js': 'sfx'}),
        ('models', 'js/models.js', {'../three.module.js': 'three'}),
        ('guns', 'js/guns.js', {'../three.module.js': 'three', './models.js': 'models'}),
        ('levels', 'js/levels.js', {'../three.module.js': 'three'}),
        ('mega', 'js/mega.js', {'../three.module.js': 'three', './models.js': 'models'}),
        ('annex', 'js/annex.js', {'../three.module.js': 'three'}),
        ('tower', 'js/tower.js', {'../three.module.js': 'three'}),
        ('facility', 'js/facility.js', {'../three.module.js': 'three'}),
        ('school', 'js/school.js', {'../three.module.js': 'three', './models.js': 'models'}),
        ('maps', 'js/maps.js', {'./school.js': 'school', './tower.js': 'tower', './facility.js': 'facility', './annex.js': 'annex', '../three.module.js': 'three', './models.js': 'models', './levels.js': 'levels', './mega.js': 'mega'}),
        ('rot', 'js/rot.js', {'../three.module.js': 'three', './models.js': 'models'}),
        ('blocks', 'js/blocks.js', {'../three.module.js': 'three'}),
        ('crowd', 'js/crowd.js', {'../three.module.js': 'three', './blocks.js': 'blocks'}),
        ('skins', 'js/skins.js', {'../three.module.js': 'three', './models.js': 'models', './guns.js': 'guns'}),
        ('finishers', 'js/finishers.js', {'../three.module.js': 'three'}),
        ('shop', 'js/shop.js', {'../three.module.js': 'three', './rot.js': 'rot', './skins.js': 'skins', './finishers.js': 'finishers'}),
        ('arcade', 'js/arcade.js', {}),
        ('base', 'js/base.js', {'../three.module.js': 'three', './arcade.js': 'arcade', './tower.js': 'tower', './maps.js': 'maps'}),
        ('gate', 'js/gate.js', {'../three.module.js': 'three'}),
        ('power', 'js/power.js', {'../three.module.js': 'three', './rot.js': 'rot'}),
        ('p2p', 'js/p2p.js', {}),
        ('cloud', 'js/cloud.js', {}),
        ('account', 'js/account.js', {'./cloud.js': 'cloud'}),
        ('story', 'js/story.js', {}),
        ('motion', 'js/motion.js', {'../three.module.js': 'three'}),
        ('main', 'js/main.js', {'./song.js': 'song', './base.js': 'base', './gate.js': 'gate', './power.js': 'power', './story.js': 'story', '../three.module.js': 'three', './audio.js': 'audio', './models.js': 'models', './blocks.js': 'blocks', './crowd.js': 'crowd', './motion.js': 'motion', './guns.js': 'guns', './maps.js': 'maps', './shop.js': 'shop', './rot.js': 'rot', './p2p.js': 'p2p', './account.js': 'account'})]
blocks = []
for name, path, deps in mods:
    src = (root / path).read_text(encoding='utf-8').replace('</script', '<\\/script')
    blocks.append(f'<script type="text/plain" id="mod-{name}" data-deps=\'{json.dumps(deps)}\'>\n{src}\n</script>')
loader = """<script>
// tiny module loader: each inlined module becomes a blob URL; imports are rewritten to point at them
(() => {
  const urls = {};
  for (const name of __ORDER__) {
    const el = document.getElementById('mod-' + name), deps = JSON.parse(el.dataset.deps);
    let src = el.textContent;
    for (const [spec, dep] of Object.entries(deps)) src = src.split("'" + spec + "'").join("'" + urls[dep] + "'");
    urls[name] = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  }
  const s = document.createElement('script'); s.type = 'module';
  s.textContent = "import '" + urls.main + "';"; document.body.appendChild(s);
})();
</script>"""
loader = loader.replace('__ORDER__', json.dumps([m[0] for m in mods]))
out = html.replace('<script type="module" src="js/main.js"></script>', '\n'.join(blocks) + '\n' + loader)
assert out != html
(root / 'blitz-duel-standalone.html').write_text(out, encoding='utf-8')
print('ok', len(out))
