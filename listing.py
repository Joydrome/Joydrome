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
if S.get('check'): # only looks: does the key work, is it the new one, may it sign
    print('new key id:', os.environ['KEY_ID'].strip() != '6SHBPFR422', len(os.environ['KEY_ID'].strip()))
    for w, p in (('app', f'/v1/apps/{APP}'), ('admin', '/v1/users?limit=1'), ('certificates', '/v1/certificates?limit=1')): print(w, 'NO' if api('GET', p) is None else 'works')
    q = api('GET', f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS'); print('review:', q and [(x['attributes']['versionString'], x['attributes'].get('appStoreState')) for x in q['data']])
    q = api('GET', f'/v1/apps/{APP}/builds?limit=5') or api('GET', f'/v1/builds?filter[app]={APP}&limit=5&sort=-uploadedDate'); print('builds:', q and [(b['attributes']['version'], b['attributes']['processingState']) for b in q['data']])
    q = api('GET', f'/v1/apps/{APP}/reviewSubmissions?limit=5&include=items')
    for r in (q or {}).get('data', []): print('submission', r['id'], json.dumps(r['attributes']))
    for r in (q or {}).get('included', []): print('  item', json.dumps(r['attributes']))
    raise SystemExit(0)
# Takes back a version that still waits, so a newer one can take its place. Only when the newer build is there.
if S.get('recall'):
    for _ in range(S.get('tries', 16)):
        L = [b for b in api('GET', f"/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={S['version']}&limit=20")['data'] if b['attributes']['processingState'] == 'VALID' and int(b['attributes']['version']) >= S.get('least', 0)]
        if L: break
        time.sleep(30)
    if not L: print('builds', [(b['attributes']['version'], b['attributes']['processingState'], b['attributes']['uploadedDate']) for b in api('GET', f"/v1/builds?filter[app]={APP}&limit=4&sort=-uploadedDate")['data']])
    if not L:
        for u in (api('GET', f'/v1/apps/{APP}/buildUploads?limit=4&sort=-uploadedDate') or {}).get('data', []): print('upload', json.dumps(u['attributes'])[:900])
    if not L: raise SystemExit('the build of ' + S['version'] + ' is not ready; nothing was taken back')
    for o in api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&filter[state]=WAITING_FOR_REVIEW')['data']: r = api('PATCH', f"/v1/reviewSubmissions/{o['id']}", {'data': {'type': 'reviewSubmissions', 'id': o['id'], 'attributes': {'canceled': True}}}); print('taken back' if r else 'NOT taken back')
    for _ in range(20):
        time.sleep(6); q = api('GET', f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')['data'][0]['attributes'].get('appStoreState')
        if q in ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'): break
    print('now', q)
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
print('text on the page:', json.dumps({k: x for k, x in loc['attributes'].items() if k in ('description', 'keywords', 'promotionalText', 'whatsNew', 'supportUrl')}, indent=1))
D = loc['attributes']['description']; N = S.get('text') or {}
for x, y in N.items(): D = D if y in D else D.replace(x, y)
if S.get('promo') and S['promo'] != loc['attributes'].get('promotionalText'): patch('appStoreVersionLocalizations', loc['id'], {'promotionalText': S['promo']}, 'line at the top')
if D != loc['attributes']['description']: patch('appStoreVersionLocalizations', loc['id'], {'description': D}, 'description')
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
# What Apple asked for, the build, and TestFlight for the owner. Nothing here goes to review.
if S.get('prepare'):
    d = api('GET', f"/v1/appStoreVersions/{v['id']}/appStoreReviewDetail"); t = open('notes.txt').read().strip()
    if d and d.get('data'): print('contact is filled in:', all(d['data']['attributes'].get(k) for k in ('contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'))); patch('appStoreReviewDetails', d['data']['id'], {'notes': t, 'demoAccountRequired': False}, f'notes for review, {len(t)} letters')
    L = [b for b in api('GET', f"/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={S['version']}&sort=-uploadedDate&limit=10")['data'] if b['attributes']['processingState'] == 'VALID']
    r = L and api('PATCH', f"/v1/appStoreVersions/{v['id']}/relationships/build", {'data': {'type': 'builds', 'id': L[0]['id']}}); print('build', L and L[0]['attributes']['version'], 'NO' if r is None else 'chosen')
    print('newest 5.18 builds', [(b['attributes']['version'], b['attributes']['processingState']) for b in api('GET', f"/v1/builds?filter[app]={APP}&limit=3&sort=-uploadedDate")['data']])
    G = [g for g in api('GET', f'/v1/apps/{APP}/betaGroups')['data'] if g['attributes'].get('isInternalGroup')]
    g = G[0] if G else (api('POST', '/v1/betaGroups', {'data': {'type': 'betaGroups', 'attributes': {'name': 'Joydrome', 'isInternalGroup': True, 'hasAccessToAllBuilds': True}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}}) or {}).get('data'); print('test group', bool(g))
    o = [u for u in api('GET', '/v1/users?limit=50')['data'] if 'ACCOUNT_HOLDER' in u['attributes']['roles']]
    if g and o and not api('GET', f"/v1/betaGroups/{g['id']}/betaTesters")['data']:
        u = o[0]['attributes']; r = api('POST', '/v1/betaTesters', {'data': {'type': 'betaTesters', 'attributes': {'email': u['username'], 'firstName': u['firstName'], 'lastName': u['lastName']}, 'relationships': {'betaGroups': {'data': [{'type': 'betaGroups', 'id': g['id']}]}}}}); print('owner invited to TestFlight:', bool(r), r and r['data']['attributes'].get('inviteType'), r and r['data']['attributes'].get('state'))
    print('version now', [(x['attributes']['versionString'], x['attributes'].get('appStoreState')) for x in api('GET', f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')['data']]); print('problems:', bad)
# Only when listing.json says so: chooses the build and sends the version to review.
if S.get('submit'):
    L = [b for b in api('GET', f"/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={S['version']}&sort=-uploadedDate&limit=10")['data'] if b['attributes']['processingState'] == 'VALID' and not b['attributes'].get('expired')]
    if not L: raise SystemExit('no finished build for ' + S['version'])
    r = api('PATCH', f"/v1/appStoreVersions/{v['id']}/relationships/build", {'data': {'type': 'builds', 'id': L[0]['id']}}); print('build', L[0]['attributes']['version'], 'NO' if r is None else 'chosen')
    old = api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW')['data']; print('already:', [o['attributes']['state'] for o in old])
    if any(o['attributes']['state'] != 'READY_FOR_REVIEW' for o in old): raise SystemExit('it is with Apple already')
    q = old[0] if old else api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
    if not api('GET', f"/v1/reviewSubmissions/{q['id']}/items")['data']: api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems', 'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': q['id']}}, 'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': v['id']}}}}}) or exit('Apple wants something else first; see above')
    r = api('PATCH', f"/v1/reviewSubmissions/{q['id']}", {'data': {'type': 'reviewSubmissions', 'id': q['id'], 'attributes': {'submitted': True}}}); print('SENT TO REVIEW' if r else 'not sent', r and r['data']['attributes'])
