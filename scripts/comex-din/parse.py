import ctypes as c
from pathlib import Path
import re, tempfile, collections, hashlib, json, sys, time
import pandas as pd, numpy as np, openpyxl
ROOT=Path('din-pilot')
OUT=ROOT/'monthly'
OUT.mkdir(exist_ok=True)
l=c.CDLL('libarchive.so.13')
def setup(n,r,a):
 f=getattr(l,n);f.restype=r;f.argtypes=a;return f
ptr=c.c_void_p;strp=c.c_char_p;sz=c.c_size_t;integer=c.c_int
new=setup('archive_read_new',ptr,[])
for n in ['archive_read_support_filter_all','archive_read_support_format_all','archive_read_free']:setup(n,integer,[ptr])
openfile=setup('archive_read_open_filename',integer,[ptr,strp,sz])
nextheader=setup('archive_read_next_header',integer,[ptr,c.POINTER(ptr)])
name=setup('archive_entry_pathname',strp,[ptr]);size=setup('archive_entry_size',c.c_longlong,[ptr])
read=setup('archive_read_data',c.c_ssize_t,[ptr,ptr,sz]);err=setup('archive_error_string',strp,[ptr])
def extract(p,folder):
 a=new();l.archive_read_support_filter_all(a);l.archive_read_support_format_all(a)
 def check(ret):
  if ret<0:raise RuntimeError(ret,err(a))
 check(openfile(a,str(p).encode(),1024*1024))
 files=[]
 try:
  while True:
   e=ptr();res=nextheader(a,c.byref(e))
   if res==1:break
   check(res)
   fn=Path(name(e).decode('utf-8','replace')).name
   if not fn or size(e)<=0:continue
   dst=folder/fn
   if dst.exists():raise ValueError('Duplicate entry '+fn)
   print(' extract',fn,size(e),flush=True)
   buf=c.create_string_buffer(1024*1024)
   with dst.open('wb') as f:
    while True:
     n=read(a,buf,len(buf));check(n)
     if n==0:break
     f.write(buf.raw[:n])
   assert dst.stat().st_size==size(e)
   if dst.suffix.lower() in ['.txt','.csv']:files.append(dst)
 finally:l.archive_read_free(a)
 if not files:raise ValueError('No TXT/CSV in '+str(p))
 return files
w=openpyxl.load_workbook('upload/descripcion-y-estructura-de-datos-.xlsx',read_only=True,data_only=True)
names=[str(x).strip().replace('-','_') for x in list(w['titulos'].iter_rows(values_only=True))[1] if x is not None]
head='NUMENCRIPTADO TIPO_DOCTO ADU NUM_UNICO_IMPORTADOR PA_ORIG PA_ADQ VIA_TRAN PTO_EMB PTO_DESEM FECACEP NUM_CONOC FEC_CONOC TOT_ITEMS FOB COD_FLE FLETE TOT_BULTOS COD_SEG SEGURO TOT_PESO CIF TPO_CARGA INDPARCIAL TPO_BUL1 CANT_BUL1 TPO_BUL2 CANT_BUL2 TPO_BUL3 CANT_BUL3'.split()
item='NUMITEM ARANC_NAC CIF_ITEM'.split()
months='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
def process(p):
 m=re.search(r'importaciones-([a-z]+)-(\d{4})',p.name.lower())
 if not m:raise ValueError(p.name)
 period=m[2]+'-'+str(months.index(m[1])+1).zfill(2)
 meta=OUT/(period+'.json');dest=OUT/(period+'.parquet')
 h=hashlib.sha256(p.read_bytes()).hexdigest()
 if meta.exists() and dest.exists() and json.loads(meta.read_text())['sha256']==h:
  print('SKIP',period,flush=True);return
 print('START',period,flush=True)
 with tempfile.TemporaryDirectory(dir=ROOT) as temp:
  files=extract(p,Path(temp))
  frames=[]
  invalid_rows=0
  invalid_ids=set()
  raw_lines=0
  for f in files:
   counts=collections.Counter()
   with f.open('rb') as fh:
    for line in fh:counts[line.count(b';')+1]+=1
   raw_lines+=sum(counts.values())
   if counts.keys()!={len(names)}:
    if counts[len(names)]/sum(counts.values())<.999:raise ValueError(f.name+' incompatible: '+str(counts))
    filtered=f.with_suffix('.clean.txt')
    prior_bad_id=None
    with f.open('rb') as src, filtered.open('wb') as dst:
     for row in src:
      n=row.count(b';')+1
      if n==len(names):
       dst.write(row);prior_bad_id=None;continue
      invalid_rows+=1
      parts=row.split(b';')
      if len(parts)>40 and re.fullmatch(rb'[0-9]{7,12}',parts[0]) and re.fullmatch(rb'[0-9]{8}',parts[39].strip()):
       prior_bad_id=parts[0].decode();invalid_ids.add(prior_bad_id)
      elif prior_bad_id is None:
       raise ValueError('Unidentified malformed line')
    f=filtered
    print('  quarantine',invalid_rows,'physical lines,',len(invalid_ids),'DIN IDs',flush=True)
   t=pd.read_csv(f,sep=';',header=None,names=names,usecols=head+item,dtype=str,keep_default_na=False,quoting=3,encoding='latin1')
   assert len(t)==counts[len(names)]
   frames.append(t)
  x=pd.concat(frames,ignore_index=True) if len(frames)>1 else frames[0]
  del frames
 for col in ['FOB','FLETE','SEGURO','TOT_PESO','CIF','CIF_ITEM','TOT_ITEMS','TOT_BULTOS']:
  x[col]=pd.to_numeric(x[col].str.replace(',','.',regex=False),errors='coerce')
 for col in ['PA_ORIG','PA_ADQ','VIA_TRAN','TIPO_DOCTO','COD_FLE','COD_SEG','ARANC_NAC','NUMENCRIPTADO','NUMITEM','PTO_EMB','PTO_DESEM','FECACEP']:
  x[col]=x[col].str.strip()
 # Verify dates (DDMMYYYY) against source period, do not silently assign them.
 ac=x.FECACEP.str[4:8]+'-'+x.FECACEP.str[2:4]
 if not ac.eq(period).all():raise ValueError('Date mismatch '+str(ac.value_counts().head(20)))
 dup=x.duplicated(['NUMENCRIPTADO','NUMITEM'],keep=False)
 dup_ids=set(x.loc[dup,'NUMENCRIPTADO'])
 g=x.groupby('NUMENCRIPTADO',sort=False)
 d=g[head[1:]].first()
 d['lines']=g.size()
 d['itemCount']=g.NUMITEM.nunique()
 d['pharmaItems']=x.ARANC_NAC.str.startswith('30').groupby(x.NUMENCRIPTADO,sort=False).sum()
 d['hs4_3004']=x.ARANC_NAC.str.startswith('3004').groupby(x.NUMENCRIPTADO,sort=False).sum()
 d['cifItems']=g.CIF_ITEM.sum()
 d['inconsistent']=g[head[1:]].nunique(dropna=False).gt(1).any(axis=1)
 d['duplicateItems']=d.index.isin(dup_ids)
 d['malformedSourceItems']=d.index.isin(invalid_ids)
 d['ciferror']=(d.FOB+d.FLETE+d.SEGURO-d.CIF).abs()
 d['itemerror']=(d.cifItems-d.CIF).abs()
 d['seg']=np.select([d.pharmaItems.eq(d.lines),d.pharmaItems.eq(0)],['pharma','non-pharma'],default='mixed')
 d['rate']=d.FLETE/d.TOT_PESO
 d['insurancePctFOB']=100*d.SEGURO/d.FOB
 d['insurancePctCFR']=100*d.SEGURO/(d.FOB+d.FLETE)
 d['period']=period
 # header consistency, identifiable and complete item set, valid CIF, normal imports
 base=(~d.inconsistent)&(~d.duplicateItems)&(~d.malformedSourceItems)&(d.ciferror<=.05)&d.itemCount.eq(d.TOT_ITEMS)&d.TOT_PESO.gt(0)&d.FLETE.gt(0)&d.FOB.gt(0)&d.TIPO_DOCTO.isin(['101','151'])&d.COD_FLE.isin(['0',''])
 d['baseValid']=base
 report={'period':period,'sha256':h,'sourceFile':p.name,'fields':len(names),'lines':len(x),'rawPhysicalLines':raw_lines,'malformedPhysicalLines':invalid_rows,'quarantinedDeclarations':len(invalid_ids),'quarantinedDeclarationsPresent':int(d.malformedSourceItems.sum()),'declarations':len(d),'duplicateItemRows':int(dup.sum()),'inconsistentHeaders':int(d.inconsistent.sum()),'valid':int(base.sum()),'air':int((base&d.VIA_TRAN.eq('4')).sum()),'italyAir':int((base&d.VIA_TRAN.eq('4')&d.PA_ORIG.eq('504')).sum()),'italyPharmaAir':int((base&d.VIA_TRAN.eq('4')&d.PA_ORIG.eq('504')&d.seg.eq('pharma')).sum())}
 d.reset_index().to_parquet(dest,index=False)
 meta.write_text(json.dumps(report,indent=2))
 print('DONE',json.dumps(report),flush=True)
failures=[]
for p in sorted(Path('upload').glob('importaciones-*')):
 if p.suffix.lower() not in ('.rar','.zip'):continue
 try:process(p)
 except Exception as e:
  failures.append(p.name);print('FAILED',p.name,repr(e),flush=True)
if failures:raise SystemExit('No se publica una actualización parcial: '+', '.join(failures))
