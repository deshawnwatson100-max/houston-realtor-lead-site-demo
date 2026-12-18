"""Deploy the isolated Atelier studio preview; never target the live site."""
import hashlib
import json
import mimetypes
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = json.loads((ROOT / 'site.json').read_text())
assert SITE['id'] == '8bba7abf-3399-415a-a3a6-8a6b57837e19'
assert SITE['name'] == 'atelier-design-theory-studio-preview'
TOKEN = os.environ['NETLIFY_AUTH_TOKEN']
BASE = 'https://api.netlify.com/api/v1'
FILES = [ROOT / 'index.html', ROOT / 'styles.css', ROOT / 'app.js', ROOT / 'robots.txt', *(ROOT / 'assets' / (name + suffix + '.svg') for name in ('aperture', 'monograph', 'serein') for suffix in ('-identity', '-applications'))]
manifest = {'/' + str(path.relative_to(ROOT)): hashlib.sha1(path.read_bytes()).hexdigest() for path in FILES}
assert len(manifest) == 10, manifest

def request(method, path, data=None, content_type='application/json'):
    headers = {'Authorization': 'Bearer ' + TOKEN, 'Content-Type': content_type}
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as response:
        body = response.read()
        return json.loads(body) if body else {}, response.status

site, _ = request('GET', '/sites/' + SITE['id'])
assert site['name'] == SITE['name'] and not site.get('custom_domain')
deploy, _ = request('POST', '/sites/' + SITE['id'] + '/deploys', json.dumps({'files': manifest}).encode())
for url_path, sha in manifest.items():
    if sha in deploy.get('required', []):
        path = ROOT / url_path.lstrip('/')
        mime = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
        _, status = request('PUT', '/deploys/' + deploy['id'] + '/files/' + sha, path.read_bytes(), mime)
        print('Uploaded', url_path, status)
final, _ = request('GET', '/deploys/' + deploy['id'])
print('Deploy:', final['id'], 'state:', final['state'], 'URL:', 'https://' + SITE['name'] + '.netlify.app/')
