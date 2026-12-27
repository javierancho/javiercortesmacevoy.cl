"""Fetch the official monthly DIN files, validate and publish aggregates only."""
import argparse, datetime as dt, hashlib, json, pathlib, re, subprocess, sys, tempfile, time, urllib.parse, urllib.request, urllib.error, shutil
ROOT=pathlib.Path(__file__).resolve().parent
API='https://datos.gob.cl/api/3/action/package_show?id=registro-de-importacion-'
MONTHS='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
def get(url, path=None):
    if urllib.parse.urlparse(url).hostname!='datos.gob.cl':
        raise ValueError('Unexpected source host: '+url)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'JCM-DIN-Public-Statistics/2.0'}),timeout=90) as response:
                if response.status==202 or response.headers.get('x-amzn-waf-action'):
                    raise RuntimeError('El portal requiere una verificación de acceso; descarga automática no autorizada por la fuente.')
                if urllib.parse.urlparse(response.geturl()).hostname!='datos.gob.cl':
                    raise ValueError('Unexpected redirect '+response.geturl())
                if path is None:return json.load(response)
                with path.open('wb') as f:shutil.copyfileobj(response,f,1024*1024)
                return
        except urllib.error.HTTPError as err:
            if err.code==404:raise
            if attempt==2:raise
        except (OSError,TimeoutError,ValueError):
            if attempt==2:raise
        time.sleep(5*(attempt+1))
def catalog():
    now=dt.datetime.now(dt.timezone.utc)
    resources={};dicts={}
    for y in [now.year-2,now.year-1,now.year]:
        try: result=get(API+str(y))['result']
        except urllib.error.HTTPError as err:
            if err.code==404 and y==now.year:continue
            raise
        for r in result['resources']:
            fn=urllib.parse.unquote(urllib.parse.urlparse(r['url']).path.split('/')[-1])
            m=re.fullmatch(r'importaciones-([a-z]+)-(\d{4})\.(rar|zip)',fn.lower())
            if m and m[1] in MONTHS:
                period=f'{m[2]}-{MONTHS.index(m[1])+1:02}'
                resources[period]={'month':period,'name':fn,'url':r['url'],'id':r['id'],'updated':r.get('last_modified') or r.get('metadata_modified'),'size':r.get('size')}
            if r['format'].lower()=='xlsx' and 'metadata' in r['name'].lower():dicts[y]=r['url']
    last=sorted(resources)[-12:]
    if len(last)!=12:raise ValueError('No hay 12 meses en el catálogo')
    for prev,nxt in zip(last,last[1:]):
        y,m=map(int,prev.split('-'))
        if nxt!=f'{y+(m==12)}-{m%12+1:02}':raise ValueError('Mes faltante entre '+prev+' y '+nxt)
    dictionary=dicts[int(last[-1][:4])]
    return [resources[x] for x in last],dictionary

def main():
    a=argparse.ArgumentParser();a.add_argument('--output',type=pathlib.Path,default=pathlib.Path('herramientas/comex-data/din.json'));a.add_argument('--catalog-only',action='store_true');a.add_argument('--force',action='store_true');args=a.parse_args()
    resources,dictionary=catalog()
    STATUS['officialEnd']=resources[-1]['month']
    fingerprint=hashlib.sha256(json.dumps([resources,dictionary,2],sort_keys=True).encode()).hexdigest()
    print('Catálogo oficial:',resources[0]['month'],'a',resources[-1]['month'], 'huella', fingerprint,flush=True)
    if args.catalog_only:return
    old=json.loads(args.output.read_text()) if args.output.exists() else {}
    if not args.force and old.get('meta',{}).get('sourceFingerprint')==fingerprint:
        STATUS.update(result='no_change',dataEnd=old['meta']['end'],ingestion=old['meta'].get('ingestion','unknown'));print('Sin publicaciones nuevas o rectificaciones: se conserva la última base válida.');return
    with tempfile.TemporaryDirectory(prefix='din-refresh-') as w:
        work=pathlib.Path(w);up=work/'upload';up.mkdir();(work/'din-pilot').mkdir()
        get(dictionary,up/'descripcion-y-estructura-de-datos-.xlsx')
        for r in resources:
            path=up/r['name'];print('Descargando',r['month'],flush=True);get(r['url'],path)
            if r['size'] and path.stat().st_size!=int(r['size']):raise ValueError('Tamaño distinto al catálogo: '+r['month'])
            with path.open('rb') as f:magic=f.read(8)
            if not (magic.startswith(b'Rar!') or magic.startswith(b'PK')):raise ValueError('No es archivo RAR/ZIP: '+r['month'])
        for script in ['parse.py','build.py']:subprocess.run([sys.executable,str(ROOT/script)],cwd=work,check=True)
        data=json.loads((work/'dist/din.json').read_text());meta=data['meta']
        if meta['months']!=[x['month'] for x in resources] or meta['valid']<10000 or not data['freight'] or not data['insurance']:raise ValueError('Base incompleta; actualización rechazada')
        meta.update(ingestion='automatic',sourceFingerprint=fingerprint,generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(),sourcePublished=resources[-1]['updated'],sourceResources=[{k:r[k] for k in ('month','id','updated')} for r in resources],source='Servicio Nacional de Aduanas de Chile / datos.gob.cl (ODC-BY)')
        args.output.parent.mkdir(parents=True,exist_ok=True)
        tmp=args.output.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n');tmp.replace(args.output)
        STATUS.update(result='updated',dataEnd=meta['end'],ingestion='automatic');print('Agregados publicados localmente:',meta['end'])
STATUS={'checkedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'result':'checking'}
if __name__=='__main__':
    status_path=pathlib.Path('herramientas/comex-data/status.json')
    try:main()
    except Exception as exc:
        STATUS.update(result='failed',error=str(exc)[:400]);raise
    finally:
        if '--catalog-only' not in sys.argv:
            status_path.parent.mkdir(parents=True,exist_ok=True)
            status_path.write_text(json.dumps(STATUS,ensure_ascii=False,separators=(',',':'))+'\n')

