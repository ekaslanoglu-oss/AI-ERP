from playwright.sync_api import sync_playwright, expect
import os
import tempfile
from pathlib import Path
base='http://127.0.0.1:5191/tests/recovery-browser/index.html'
review_dir=Path(tempfile.mkdtemp(prefix='admasol-recovery-ui-'))
archive='daily-12345678-1234-4234-8234-123456789012.erp'
stamp='2026-12-22T07:00:00Z'
result={'target':'isolated_fixture','tables':100,'documents':2,'migrationCount':70,'compatible':True,'missingMigrations':0,'unknownMigrations':0}
with sync_playwright() as p:
 browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_EXECUTABLE']} if os.environ.get('CHROMIUM_EXECUTABLE') else {}),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1280,'height':900})
 jobs=[]; posts=[]; state={'verifyFail':False,'wrongPassword':False,'lost':False,'hold':True,'unrecorded':False}; errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 # No unmatched live API traffic: only the Vite fixture server may be reached.
 page.route('**/*',lambda route:route.continue_() if route.request.url.startswith('http://127.0.0.1:5191/') else route.abort())
 def handler(route):
  req=route.request; path=req.url.split('/recovery')[1]; method=req.method
  headers={'Access-Control-Allow-Origin':'http://127.0.0.1:5191','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'}
  def reply(body,status=200):route.fulfill(status=status,headers=headers,json=body)
  if method=='OPTIONS':return reply({},204)
  if path=='/ready':return reply({'ready':True,'maxBytes':33554432,'workspaceAvailable':True})
  if path=='/activation':return reply({'enabled':False})
  if path=='/jobs' and method=='GET':return reply({'jobs':jobs})
  if path=='/verify':
   if state['verifyFail']:return reply({'error':'BACKUP_FAILED'},503)
   return reply({'name':archive,'documents':2,'metadata':{'startedAt':stamp,'release':'10.9.1'}})
  if path=='/jobs' and method=='POST':
   b=req.post_data_json;posts.append(b['id'])
   if state['unrecorded']:return route.abort()
   if state['wrongPassword']:return reply({'error':'CURRENT_PASSWORD_INVALID'},422)
   job={'id':b['id'],'name':b['name'],'source':b['source'],'status':'running','updatedAt':stamp,'createdAt':stamp}
   jobs.insert(0,job)
   if state['lost']:return route.abort()
   return reply(job,202)
  if path.startswith('/jobs/'):
   parts=path.split('/'); jid=parts[2]; job=next((j for j in jobs if j['id']==jid),None)
   if method=='PUT' and len(parts)==5 and parts[3]=='upload':
    job={'id':jid,'name':parts[4],'source':'upload','status':'uploaded','updatedAt':stamp,'createdAt':stamp};jobs.insert(0,job);return reply(job,201)
   if not job:return reply({'error':'RECOVERY_NOT_FOUND'},404)
   if len(parts)==3:return reply(job)
   if parts[3]=='preview':return reply({'sections':[{'key':'customers','label':'Müşteriler','available':True,'count':1,'rows':[{'code':'TST','title':'Test müşteri','status':'Aktif'}]}],'documentCount':1,'documents':[{'name':'test.pdf','bytes':100,'sha256':'0'*64}]})
   if parts[3]=='prepare':
    job['preparation']={'status':'prepared','tables':100,'migrationCount':70,'documents':2,'target':'fixture_workspace','validatedAt':stamp}
    return reply(job,202)
   if parts[3]=='workspace':
    job['workspace']={'running':parts[4]=='open','url':'http://127.0.0.1:4174'};return reply(job['workspace'])
  return reply({'error':'INVALID_INPUT'},400)
 page.route('**/api/v1/backups/recovery/**',handler)
 def archive_handler(route):
  req=route.request; url=req.url
  headers={'Access-Control-Allow-Origin':'http://127.0.0.1:5191','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'}
  if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
  if url.endswith('/pitr/status'):return route.fulfill(headers=headers,json={'state':'off'})
  if url.endswith('/verify'):return route.fulfill(headers=headers,json={'name':archive,'documents':2,'metadata':{'startedAt':stamp,'release':'10.9.1'}})
  return route.fulfill(headers=headers,json={'configured':True,'items':[{'name':archive,'at':stamp,'bytes':556930,'copyPresent':True,'offsitePresent':False}],'events':[],'mirrorState':'reachable','offsiteState':'reachable','busy':False})
 page.route('**/api/v1/backups',archive_handler)
 page.route('**/api/v1/backups/pitr/status',archive_handler)
 page.route('**/api/v1/backups/'+archive+'/verify',archive_handler)
 def open_source():
  page.goto(base)
  expect(page.get_by_text('Kurtarma altyapısı doğrulandı',exact=True)).to_be_visible(timeout=15000)
  page.get_by_label('Yedek seçin').select_option(archive)
  page.get_by_role('button',name='Doğrulamaya ilerle').click()
 def approve():
  page.get_by_label('Kurtarmanın ayrı ortamda yapılacağını anladım.').check()
  page.get_by_label('ERP hesap parolanız').fill('fixture-password')
  page.get_by_role('button',name='Ayrı ortama geri yüklemeyi başlat').click()
 open_source()
 state['verifyFail']=True
 page.get_by_role('button',name='Yedeği doğrula',exact=True).click()
 expect(page.get_by_role('alert')).to_be_visible()
 expect(page.get_by_role('button',name='Ayrı ortama geri yüklemeyi başlat')).to_have_count(0)
 state['verifyFail']=False
 page.get_by_role('button',name='Yedeği doğrula',exact=True).click()
 expect(page.get_by_text('Arşiv bütünlüğü doğrulandı',exact=True)).to_be_visible()
 page.screenshot(path=str(review_dir/'light.png'),full_page=True)
 state['wrongPassword']=True
 approve()
 expect(page.get_by_role('alert')).to_be_visible()
 expect(page.get_by_role('button',name='Ayrı ortama geri yüklemeyi başlat')).to_be_visible()
 assert not jobs
 state['wrongPassword']=False;state['lost']=True
 approve()
 expect(page.get_by_text('Sunucuda kurtarma sürüyor',exact=True)).to_be_visible(timeout=10000)
 assert len(posts)==2 and posts[0]==posts[1],posts
 # Reloading only reads status; no automatic critical POST.
 page.reload()
 expect(page.get_by_text('Sunucuda kurtarma sürüyor',exact=True)).to_be_visible(timeout=15000)
 assert len(posts)==2
 jobs[0]['status']='restored';jobs[0]['result']=result
 expect(page.get_by_role('button',name='Kurtarılan verileri incele')).to_be_visible(timeout=10000)
 expect(page.get_by_role('button',name='Çalışma alanına ilerle')).to_be_disabled()
 page.get_by_role('button',name='Kurtarılan verileri incele').click()
 expect(page.get_by_text('Yedek anındaki iş kayıtları')).to_be_visible()
 page.get_by_text('Müşteriler · 1',exact=True).click()
 expect(page.get_by_text('Test müşteri',exact=True)).to_be_visible()
 page.get_by_role('button',name='Çalışma alanına ilerle').click()
 page.get_by_role('button',name='Sürüm uyumunu sağla ve çalışma kopyası hazırla').click()
 page.get_by_label('Bu işlemin ayrı çalışma kopyasında gerçekleşeceğini anladım.').check()
 page.get_by_label('Mevcut ERP hesap parolanız').fill('fixture-password')
 page.get_by_role('button',name='Onayla',exact=True).click()
 expect(page.get_by_text('Sürüm uyumlu çalışma kopyası hazır',exact=True)).to_be_visible()
 page.get_by_role('button',name='Kurtarılan ERP’yi ayrı çalışma alanında aç').click()
 page.get_by_label('Bu işlemin ayrı çalışma kopyasında gerçekleşeceğini anladım.').check()
 page.get_by_label('Mevcut ERP hesap parolanız').fill('fixture-password')
 page.get_by_role('button',name='Onayla',exact=True).click()
 expect(page.get_by_role('link',name='Kurtarılan ERP’yi aç')).to_be_visible()
 page.get_by_role('button',name='Çalışma alanını kapat').click()
 page.get_by_label('Bu işlemin ayrı çalışma kopyasında gerçekleşeceğini anladım.').check()
 page.get_by_label('Mevcut ERP hesap parolanız').fill('fixture-password')
 page.get_by_role('button',name='Onayla',exact=True).click()
 expect(page.get_by_role('button',name='Kurtarılan ERP’yi ayrı çalışma alanında aç')).to_be_visible()
 page.goto(base+'?dark')
 expect(page.get_by_text('Kurtarma altyapısı doğrulandı',exact=True)).to_be_visible()
 page.get_by_role('button',name='İncele',exact=True).click()
 expect(page.get_by_text('Sürüm uyumlu çalışma kopyası hazır',exact=True)).to_be_visible()
 page.screenshot(path=str(review_dir/'dark.png'),full_page=True)
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path=str(review_dir/'mobile.png'),full_page=True)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'mobile overflow'
 page.goto(base+'?deny')
 expect(page.get_by_text('Kurtarma yetkisi gerekli',exact=True)).to_be_visible()
 expect(page.get_by_role('button',name='Ayrı ortama geri yüklemeyi başlat')).to_have_count(0)
 page.goto(base+'?full')
 expect(page.get_by_role('heading',name='Yedek arşivi',exact=True)).to_be_visible()
 expect(page.get_by_text('Dosya mevcut',exact=True)).to_be_visible()
 expect(page.get_by_text('Bu oturumda kontrol yok',exact=True)).to_be_visible()
 page.get_by_role('button',name='Son 7 gün',exact=True).click()
 expect(page.get_by_role('button',name='Son 7 gün',exact=True)).to_have_attribute('aria-pressed','true')
 page.get_by_role('button',name='Tüm tarihler',exact=True).click()
 page.get_by_label('Yedek ara').fill('no match')
 expect(page.get_by_text('Eşleşen yedek bulunamadı')).to_be_visible()
 page.get_by_role('button',name='Tüm yedekleri göster').click()
 page.get_by_role('button',name='Bütünlüğü kontrol et:',exact=False).first.click()
 expect(page.get_by_text('Kontrol başarılı',exact=True)).to_be_visible()
 # Use archive-specific recover button, not the global navigation.
 page.get_by_role('button',name='Ayrı kurtarmaya seç:',exact=False).first.click()
 expect(page.get_by_label('Yedek seçin')).to_have_value(archive)
 # Additional isolated fixture: unknown result remains pending through reload.
 page.goto(base)
 expect(page.get_by_text('Kurtarma altyapısı doğrulandı',exact=True)).to_be_visible()
 page.get_by_label('Yedek seçin').select_option(archive)
 page.get_by_role('button',name='Doğrulamaya ilerle').click()
 page.get_by_role('button',name='Yedeği doğrula',exact=True).click()
 state['unrecorded']=True
 approve()
 expect(page.get_by_text('İşlem sonucu henüz kesinleşmedi',exact=True)).to_be_visible()
 number=len(posts)
 page.reload()
 expect(page.get_by_text('İşlem sonucu henüz kesinleşmedi',exact=True)).to_be_visible()
 expect(page.get_by_role('button',name='Aynı kimlikle kaynağı yeniden doğrula')).to_be_enabled(timeout=10000)
 assert len(posts)==number
 page.on('dialog',lambda d:d.accept())
 page.get_by_role('button',name='Aynı kimlikle kaynağı yeniden doğrula').click()
 page.get_by_role('button',name='Yedeği doğrula',exact=True).click()
 state['unrecorded']=False;state['lost']=False
 approve()
 expect(page.get_by_text('Sunucuda kurtarma sürüyor',exact=True)).to_be_visible()
 assert posts[-1]==posts[-2]
 jobs[0]['status']='failed';jobs[0]['error']='RECOVERY_FAILED'
 expect(page.get_by_text('Kurtarma tamamlanmadı',exact=True)).to_be_visible(timeout=10000)
 page.get_by_role('button',name='Yeni kurtarma',exact=True).click()
 # External encrypted file uses the original filename and raw upload before verification.
 page.get_by_label('Bilgisayarımdaki dosya').check()
 page.get_by_label('Şifreli dosya').set_input_files({'name':archive,'mimeType':'application/octet-stream','buffer':b'X'*100})
 page.get_by_role('button',name='Doğrulamaya ilerle').click()
 page.get_by_role('button',name='Yedeği doğrula',exact=True).click()
 expect(page.get_by_text('Arşiv bütünlüğü doğrulandı',exact=True)).to_be_visible()
 assert any(j['source']=='upload' and j['status']=='uploaded' for j in jobs)
 assert not errors,errors
 print('PASS: verification failure, password rejection, lost response, same ID, reload without POST, restored state, preview gate, prepare/open/close, dark/mobile, authorization UI, archive handoff, unresolved reload, external upload')
 browser.close()
