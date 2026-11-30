#!/usr/bin/env python3
"""
Build script to compile a single-file standalone pottery_profile_app.html
"""
import os

base_dir = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(base_dir, 'app', 'index.html'), 'r', encoding='utf-8') as f:
    html = f.read()

with open(os.path.join(base_dir, 'app', 'static', 'css', 'style.css'), 'r', encoding='utf-8') as f:
    css = f.read()

html = html.replace('<link rel="stylesheet" href="static/css/style.css">', f'<style>\n{css}\n</style>')

scripts = ['assets.js', 'grid.js', 'radius_chart.js', 'thickness.js', 'drawing_engine.js', 'camera.js', 'export.js', 'app.js']
script_contents = []
for s in scripts:
    with open(os.path.join(base_dir, 'app', 'static', 'js', s), 'r', encoding='utf-8') as f:
        script_contents.append(f'// --- {s} ---\n' + f.read())

combined_js = '\n\n'.join(script_contents)

with open(os.path.join(base_dir, 'app', 'static', 'js', 'jspdf.umd.min.js'), 'r', encoding='utf-8') as f:
    jspdf_code = f.read()

for s in scripts:
    html = html.replace(f'<script src="static/js/{s}"></script>', '')
html = html.replace('<script src="static/js/jspdf.umd.min.js"></script>', '')

html = html.replace('</body>', f'<script>\n{jspdf_code}\n\n{combined_js}\n</script>\n</body>')

target_path = os.path.join(base_dir, 'pottery_profile_app.html')
with open(target_path, 'w', encoding='utf-8') as f:
    f.write(html)

print(f"Generated standalone {target_path} successfully! Size: {len(html)} bytes")
