from pathlib import Path
import json
import os
from PIL import Image

out = Path(os.environ.get('GRAYSCALE_TEST_OUTPUT', Path(__file__).resolve().parent / 'test-results/whole-page-grayscale'))
report = json.loads((out / 'browser-tests.json').read_text())
checks = []
for engine in ['dynamicTheme', 'cssFilter', 'svgFilter', 'staticTheme']:
    image = Image.open(out / f'{engine}-100.png').convert('RGB')
    for name, point in report[f'{engine}-100-samples'].items():
        rgb = image.getpixel((point['x'], point['y']))
        assert max(rgb) - min(rgb) <= 1, (engine, name, rgb)
        checks.append({'engine': engine, 'content': name, 'strength': 100, 'rgb': rgb})
    image = Image.open(out / f'{engine}-fullscreen-100.png').convert('RGB')
    rgb = image.getpixel((100, 100))
    assert max(rgb) - min(rgb) <= 1, (engine, 'fullscreen', rgb)
    checks.append({'engine': engine, 'content': 'fullscreen', 'strength': 100, 'rgb': rgb})

# A saturated red image at 50% must remain partially colored; child frames
# must have exactly the same result as the parent image, not 75% grayscale.
image = Image.open(out / 'dynamicTheme-50.png').convert('RGB')
pixels = report['dynamicTheme-50-samples']
for name in ['img', 'bg', 'canvas', 'svg', 'shadow', 'frame', 'video', 'late']:
    point = pixels[name]
    rgb = image.getpixel((point['x'], point['y']))
    assert rgb == (155, 27, 27), (name, rgb)
    checks.append({'engine': 'dynamicTheme', 'content': name, 'strength': 50, 'rgb': rgb})

(out / 'pixel-tests.json').write_text(json.dumps({'passed': len(checks), 'checks': checks}, indent=2))
print(f'{len(checks)} screenshot pixel checks passed')
