"""Fills in Joydrome's page in App Store Connect. Never sends anything to review."""
import os, time, json, glob, hashlib, jwt, requests
APP = '6853250257'; B = 'https://api.appstoreconnect.apple.com'; S = json.load(open('listing.json'))
def tok(): n = int(time.time()); return jwt.encode({'iss': os.environ['ISSUER'].strip(), 'iat': n, 'exp': n + 900, 'aud': 'appstoreconnect-v1'}, os.environ['KEY'], algorithm='ES256', headers={'kid': os.environ['KEY_ID'].strip()})
T = tok(); bad = 0
def api(m, p, body=None):
    global bad; r = requests.request(m, p if p.startswith('http') else B + p, json=body, headers={'Authorization': 'Bearer ' + T}, timeout=60)
    if r.status_code >= 300: bad += 1; print('  !', m, p, r.status_code, [(e.get('title'), e.get('detail')) for e in r.json().get('errors', [])] if r.text else ''); return None
    return r.json() if r.text else {}
def patch(t, i, a, say): r = api('PATCH', f'/v1/{t}/{i}', {'data': {'type': t, 'id': i, 'attributes': a}}); print('ok ' if r else 'NO ', say); return r
v = api('GET', f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')['data'][0]; print('version', v['attributes']['versionString'], v['attributes'].get('appStoreState'))
if v['attributes']['versionString'] != S['version']: patch('appStoreVersions', v['id'], {'versionString': S['version']}, 'version ' + S['version'])
for i in api('GET', f'/v1/apps/{APP}/appInfos')['data']:
    for l in api('GET', f"/v1/appInfos/{i['id']}/appInfoLocalizations")['data']: patch('appInfoLocalizations', l['id'], {'subtitle': S['subtitle'], 'privacyPolicyUrl': S['privacy']}, 'subtitle and privacy page')
    a = api('GET', f"/v1/appInfos/{i['id']}/ageRatingDeclaration")
    if a: d = a['data']; print('age answers', json.dumps(d['attributes'])); ch = {k: x for k, x in S['age'].items() if k in d['attributes'] and d['attributes'][k] != x}; ch and patch('ageRatingDeclarations', d['id'], ch, 'age answers ' + json.dumps(ch))
have = api('GET', f'/v1/apps/{APP}/appAvailabilityV2') if False else requests.get(f'{B}/v1/apps/{APP}/appAvailabilityV2', headers={'Authorization': 'Bearer ' + T}).status_code
print('availability there already:', have)
if have != 200: # Apple wants every country named, with yes or no
    L = [t['id'] for t in api('GET', '/v1/territories?limit=200')['data']]
    r = api('POST', '/v2/appAvailabilities', {'data': {'type': 'appAvailabilities', 'attributes': {'availableInNewTerritories': False}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}, 'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': '${%s}' % t} for t in L]}}}, 'included': [{'type': 'territoryAvailabilities', 'id': '${%s}' % t, 'attributes': {'available': t in S['territories']}, 'relationships': {'territory': {'data': {'type': 'territories', 'id': t}}}} for t in L]}); print('ok ' if r else 'NO ', len(L), 'countries, available in', S['territories'])
    if r: q = api('GET', f"/v2/appAvailabilities/{r['data']['id']}/territoryAvailabilities?limit=200&include=territory"); print('now on:', [t['relationships']['territory']['data']['id'] for t in q['data'] if t['attributes']['available']])
if 'rights' in S: patch('apps', APP, {'contentRightsDeclaration': S['rights']}, 'content rights ' + S['rights'])
loc = api('GET', f"/v1/appStoreVersions/{v['id']}/appStoreVersionLocalizations")['data'][0]
sets = {s['attributes']['screenshotDisplayType']: s['id'] for s in api('GET', f"/v1/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")['data']}
for kind, typ in (('iphone', 'APP_IPHONE_67'), ('ipad', 'APP_IPAD_PRO_3GEN_129')):
    files = sorted(glob.glob(f'shots/{kind}-*.jpg'));
    if not files: continue
    if typ not in sets: r = api('POST', '/v1/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': typ}, 'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': loc['id']}}}}}); sets[typ] = r and r['data']['id']
    if not sets[typ]: continue
    for o in api('GET', f'/v1/appScreenshotSets/{sets[typ]}/appScreenshots')['data']: api('DELETE', f"/v1/appScreenshots/{o['id']}")
    for f in files:
        d = open(f, 'rb').read(); r = api('POST', '/v1/appScreenshots', {'data': {'type': 'appScreenshots', 'attributes': {'fileName': os.path.basename(f), 'fileSize': len(d)}, 'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': sets[typ]}}}}})
        if not r: continue
        for o in r['data']['attributes']['uploadOperations']: q = requests.request(o['method'], o['url'], data=d[o['offset']:o['offset'] + o['length']], headers={h['name']: h['value'] for h in o['requestHeaders']}, timeout=120); q.status_code < 300 or print('  ! upload', q.status_code)
        patch('appScreenshots', r['data']['id'], {'uploaded': True, 'sourceFileChecksum': hashlib.md5(d).hexdigest()}, f)
time.sleep(45)
for typ, i in sets.items():
    if i: print(typ, [(o['attributes']['fileName'], (o['attributes'].get('assetDeliveryState') or {}).get('state'), (o['attributes'].get('assetDeliveryState') or {}).get('errors')) for o in api('GET', f'/v1/appScreenshotSets/{i}/appScreenshots')['data']])
print('builds', [(b['attributes']['version'], b['attributes']['processingState']) for b in api('GET', f'/v1/builds?filter[app]={APP}&limit=5')['data']]); print('problems:', bad)
