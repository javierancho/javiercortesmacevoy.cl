import pandas as pd, numpy as np, json, glob, re
from pathlib import Path
# Explicit Servicio Nacional de Aduanas Anexo 51-15 country code to ISO 3166-1.
mapping="308:AF 518:AL 563:DE 525:AD 140:AO 242:AI 240:AG 302:SA 127:DZ 224:AR 540:AM 243:AW 406:AU 509:AT 541:AZ 207:BS 313:BH 321:BD 204:BB 542:BY 420:PW 514:BE 236:BZ 150:BJ 244:BM 221:BO 543:BA 113:BW 220:BR 344:BN 527:BG 161:BF 141:BI 318:BT 129:CV 315:KH 149:CM 226:CA 130:TD 997:CL 336:CN 305:CY 202:CO 118:KM 144:CG 334:KP 333:KR 107:CI 211:CR 547:HR 209:CU 507:DK 155:DJ 231:DM 218:EC 124:EG 213:SV 341:AE 163:ER 548:SI 517:ES 225:US 549:EE 139:ET 401:FJ 335:PH 512:FI 505:FR 145:GA 102:GM 550:GE 108:GH 565:GI 232:GD 520:GR 253:GL 425:GU 215:GT 566:GG 104:GN 103:GW 147:GQ 217:GY 208:HT 515:NL 214:HN 342:HK 530:HU 317:IN 328:ID 307:IQ 309:IR 506:IE 516:IS 246:KY 427:CK 567:IM 327:MV 424:MP 164:MH 418:SB 403:TO 249:VI 245:VG 306:IL 504:IT 205:JM 331:JP 568:JE 301:JO 551:KZ 137:KE 552:KG 416:KI 303:KW 316:LA 114:LS 553:LV 311:LB 106:LR 125:LY 534:LI 554:LT 532:LU 345:MO 555:MK 120:MG 329:MY 115:MW 133:ML 523:MT 128:MA 250:MQ 119:MU 134:MR 216:MX 417:FM 556:MD 535:MC 337:MN 252:MS 561:ME 121:MZ 326:MM 159:NA 402:NR 320:NP 212:NI 131:NE 111:NG 421:NU 513:NO 423:NC 405:NZ 304:OM 324:PK 322:PS 210:PA 412:PG 222:PY 219:PE 422:PF 528:PL 501:PT 251:PR 312:QA 510:GB 148:CF 544:CZ 546:RS 346:YE 143:CD 206:DO 545:SK 519:RO 562:RU 142:RW 165:EH 241:KN 404:WS 536:SM 234:VC 233:LC 524:VA 146:ST 101:SN 156:SC 105:SL 332:SG 310:SY 138:SO 314:LK 112:ZA 123:SD 160:SS 511:SE 508:CH 235:SR 122:SZ 557:TJ 330:TW 135:TZ 319:TH 426:TL 109:TG 203:TT 126:TN 248:TC 558:TM 522:TR 419:TV 559:UA 136:UG 223:UY 560:UZ 415:VU 201:VE 325:VN 117:ZM 116:ZW"
countries=dict(x.split(':') for x in mapping.split())
files=sorted(glob.glob('din-pilot/monthly/*.parquet'))
assert len(files)>=12,'12 consecutive months required'
expected=pd.period_range(Path(files[-12]).stem,Path(files[-1]).stem,freq='M').astype(str).tolist()
assert [Path(f).stem for f in files[-12:]]==expected and len(expected)==12,'Missing month in active window'
cols='NUMENCRIPTADO FECACEP PA_ORIG VIA_TRAN PTO_EMB NUM_CONOC FEC_CONOC TPO_CARGA INDPARCIAL TPO_BUL1 TPO_BUL2 TPO_BUL3 CANT_BUL1 TOT_BULTOS seg TOT_PESO FLETE insurancePctCFR COD_SEG SEGURO baseValid period rate'.split()
# Restrict published model to latest 12 observed months.
p=pd.concat([pd.read_parquet(f,columns=cols) for f in files[-12:]],ignore_index=True)
print('rows',len(p),'duplicate encrypted IDs',p.NUMENCRIPTADO.duplicated().sum(),flush=True)
p=p.drop_duplicates(['NUMENCRIPTADO','FECACEP'],keep=False)
p['iso']=p.PA_ORIG.map(countries)
print('unmapped codes',p[p.iso.isna()].PA_ORIG.value_counts().head(20).to_dict(),flush=True)
# Don't combine declarations sharing one transport document (only for FCL candidates; for air DIN-level gross/freight is proportional).
doc=p.NUM_CONOC.fillna('').str.strip().str.upper()
shared=p.assign(doc=doc).duplicated(['VIA_TRAN','doc','FEC_CONOC'],keep=False)
v=p[p.baseValid & p.iso.notna() & (p.iso!='CL')].copy()
v['month']=v.period
v['cargo']=v.seg.map({'pharma':'pharma','non-pharma':'general'})
months=[Path(f).stem for f in files[-12:]]
bins=[0,45,100,300,500,1000,3000,6000,12000,np.inf]
bands=['0-45','45-100','100-300','300-500','500-1000','1000-3000','3000-6000','6000-12000','12000+']
v['band']=pd.cut(v.TOT_PESO,bins=bins,labels=bands,right=False).astype(str)
v['broad']=pd.cut(v.TOT_PESO,bins=[0,100,1000,3000,12000,np.inf],labels=['0-100','100-1000','1000-3000','3000-12000','12000+'],right=False).astype(str)
def summarize(g,col):
 a=g[col].to_numpy()
 q=np.quantile(a,[.25,.5,.75])
 return [int(len(a)),*[round(float(x),5) for x in q],int(g.month.nunique())]
def collect(g,col):
 q=summarize(g,col)
 if q[0]<5: return None
 m={k:summarize(x,col)[:4] for k,x in g.groupby('month')}
 # Never disclose cells containing fewer than 3 declarations; retain count only.
 recent=g[g.month.isin(months[-3:])]; return [q,[[m[k][0],*m[k][1:]] if k in m and m[k][0]>=3 else [m[k][0] if k in m else 0,None,None,None] for k in months],summarize(recent,col) if len(recent)>=30 and recent.month.nunique()==3 else None]
freight={}
air=v[v.VIA_TRAN.isin(['4','11']) & v.cargo.notna() & ((v.cargo=='pharma') | (v.TPO_CARGA=='R'))].copy()
for key,g in air.groupby(['iso','VIA_TRAN','cargo','band']):
 r=collect(g,'rate')
 if r: freight['|'.join(key)]=r
for key,g in air.groupby(['iso','VIA_TRAN','cargo','broad']):
 r=collect(g,'rate')
 if r: freight['|'.join([*key[:3],'b:'+key[-1]])]=r
heavy=air[(air.TOT_PESO>=1000)&(air.TOT_PESO<12000)]
for key,g in heavy.groupby(['iso','VIA_TRAN','cargo']):
 r=collect(g,'rate')
 if r: freight['|'.join([*key,'h:1000-12000'])]=r
# Container-identifiable declaration comparator, not proof of an FCL booking. 
m=v[(v.VIA_TRAN=='1') & v.TPO_BUL1.isin(['73','74','75','76']) & (v.INDPARCIAL=='0') & (v.TOT_BULTOS>0) & (pd.to_numeric(v.CANT_BUL1,errors='coerce')==v.TOT_BULTOS) & v.TPO_BUL2.isin(['','0']) & v.TPO_BUL3.isin(['','0']) & ~shared.loc[v.index] & (doc.loc[v.index].str.len()>=5)].copy()
m['rateCont']=m.FLETE/m.TOT_BULTOS
m['equip']=m.TPO_BUL1.map({'73':'20','74':'40','75':'20R','76':'40RH'})
for key,g in m.groupby(['iso','equip']):
 r=collect(g,'rateCont')
 if r: freight['|'.join([key[0],'fcl',key[1]])]=r
# Explicit refrigerated cargo, rather than assuming every reefer box is operating.
cold=m[(m.equip.isin(['20R','40RH'])) & (m.TPO_CARGA=='F')].copy()
for key,g in cold.groupby(['iso','equip','cargo']):
 r=collect(g,'rateCont')
 if r: freight['|'.join([key[0],'reefer',key[1],key[2]])]=r
for key,g in cold.groupby(['iso','equip']):
 r=collect(g,'rateCont')
 if r: freight['|'.join([key[0],'reefer',key[1],'all'])]=r
insurance={}
ins=v[(v.COD_SEG=='0') & (v.SEGURO>0) & np.isfinite(v.insurancePctCFR) & v.cargo.notna()].copy()
for key,g in ins.groupby(['iso','VIA_TRAN','cargo']):
 if len(g)>=10: insurance['|'.join(key)]=summarize(g,'insurancePctCFR')
for key,g in ins.groupby(['VIA_TRAN','cargo']):
 if len(g)>=30: insurance['|'.join(['CL-all',*key])]=summarize(g,'insurancePctCFR')
audit=[json.load(open(f)) for f in sorted(glob.glob('din-pilot/monthly/*.json'))]
meta={'schema':2,'start':months[0],'end':months[-1],'months':months,'allStart':audit[0]['period'],'allEnd':audit[-1]['period'],'allMonths':len(audit),'items':sum(a['lines'] for a in audit),'declarations':sum(a['declarations'] for a in audit),'valid':sum(a['valid'] for a in audit),'recentValid':int(len(v)),'air':int(len(air)),'containerEligible':int(len(m)),'insuranceEligible':int(len(ins))}
out={'meta':meta,'freight':freight,'insurance':insurance}
Path('dist').mkdir(exist_ok=True)
Path('dist/din.json').write_text(json.dumps(out,separators=(',',':'),ensure_ascii=False,allow_nan=False)+'\n')
Path('dist/din-data.js').write_text('/* Agregados de datos abiertos DIN. Sin microdatos. */\nlet DIN_DATA='+json.dumps(out,separators=(',',':'),ensure_ascii=False,allow_nan=False)+';\n')
print('meta',meta,'keys',len(freight),len(insurance),flush=True)
for k in ['IT|4|general|3000-6000','IT|4|pharma|3000-6000','IT|4|pharma|b:3000-12000','DE|4|pharma|500-1000','CN|fcl|40','IT|fcl|40']:
 print(k,freight.get(k),flush=True)
print('insurance IT',insurance.get('IT|4|pharma'),insurance.get('IT|4|general'))
