"""Isolated browser acceptance. Intercepts ALL /api/v1 calls; no real writes.
Run against production preview on loopback only (see KURULUM).
"""
import os, re, json, copy
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT='http://127.0.0.1:4689'
NAME='manual-00000000-0000-4000-8000-000000000001.erp'
STAMP='2026-12-22T07:04:00.000Z'
ID='00000000-0000-4000-8000-000000000002'
META={'startedAt':STAMP,'release':'10.9.1'}
ITEM={'name':NAME,'at':STAMP,'bytes':17200000,'copyPresent':True,'offsitePresent':False}
DATA={'configured':True,'items':[ITEM],'events':[{'event':'create.ok','actor':'scheduler','name':NAME,'at':STAMP}],'mirrorState':'reachable','offsiteState':'off','documents':True,'alertConfigured':False,'overdue':False,'lastCheck':STAMP,'time':'02:00','free':313560000000,'capacity':{'local':{'free':313560000000,'state':'ok'},'mirror':{'free':100000000000,'state':'ok'}},'retention':{'eligible':0,'automatic':False},'busy':False}
PITR={'state':'observed','candidate':{'baseId':'b-1234567890123-1234567890abcdef','markId':'m-1234567890123-1234567890abcdef','from':'2026-12-22T07:00:00.000Z','to':'2026-12-22T08:00:00.000Z'},'checked':{'drill':True,'at':STAMP,'from':'2026-12-22T07:00:00.000Z','to':'2026-12-22T08:00:00.000Z','target':'2026-12-22T07:14:00.000Z','segments':5},'documentSnapshots':False,'offsiteConfigured':False,'archiveMode':'on','archiveCommandVerified':True}
ACT={'enabled':True,'managed':False,'phase':'ready','generation':6,'activeDatabase':'erp_active','previousDatabase':'erp_previous','quarantine':True,'updatedAt':STAMP}
RESULT={'target':'erp_isolated','tables':88,'documents':2,'migrationCount':20,'compatible':True,'unknownMigrations':0,'missingMigrations':0,'metadata':META}
USER={'id':1,'email':'qa@example.invalid','full_name':'Test Yöneticisi','roles':['system_admin'],'permissions':['audit.audit-logs.read','backups.recovery.execute']}
jobs=[]; writes=[]; errors=[]; denied=False; fail_status=False; fail_verify=False; managed_done=None
def handler(route):
    req=route.request; path=urlparse(req.url).path.removeprefix('/api/v1'); method=req.method
    if method!='GET': writes.append((method,path))
    body=lambda: req.post_data_json
    global managed_done
    if path=='/health/maintenance': return route.fulfill(json={'managed':ACT['managed'],'busy':False,'phase':'complete' if managed_done else 'idle','apiReady':True,'matched':bool(managed_done and managed_done in req.url)})
    if path=='/auth/me': return route.fulfill(json={'user':{**USER,'permissions':USER['permissions'][:1] if denied else USER['permissions']}})
    if path=='/backups' and method=='GET':
        return route.fulfill(status=503,json={'error':'BACKUP_FAILED'}) if fail_status else route.fulfill(json=DATA)
    if path=='/backups' and method=='POST':
        assert req.headers.get('idempotency-key');return route.fulfill(json={'name':NAME})
    if path=='/backups/pitr/status': return route.fulfill(json=PITR)
    if path=='/backups/recovery/activation': return route.fulfill(json=ACT)
    if path=='/backups/recovery/ready': return route.fulfill(json={'ready':True,'maxBytes':1000000,'workspaceAvailable':True})
    if path=='/backups/recovery/jobs' and method=='GET':
        for j in jobs:
            if j['status']=='running': j.update(status='restored',result=RESULT)
            if j.get('preparation',{}).get('status')=='preparing': j['preparation']={'status':'prepared','target':'erp_workspace','tables':88,'documents':2,'migrationCount':20,'validatedAt':STAMP}
        return route.fulfill(json={'jobs':jobs})
    if '/upload/' in path and method=='PUT':
        j={'id':path.split('/')[4],'name':NAME,'status':'uploaded','updatedAt':STAMP,'source':'upload'};jobs.insert(0,j);return route.fulfill(status=201,json=j)
    if path.endswith('/upload') and method=='DELETE':
        jobs[:]=[j for j in jobs if j['id']!=path.split('/')[4]];return route.fulfill(status=204)
    if path=='/backups/recovery/managed-rollback':
        b=body();assert b['lossAccepted'] and b['confirmed'] and b['generation']==6;managed_done=b['operationId'];return route.fulfill(status=202,json={'accepted':True,'id':managed_done})
    if path=='/backups/recovery/verify' or path==f'/backups/{NAME}/verify':
        return route.fulfill(status=503,json={'error':'BACKUP_FAILED'}) if fail_verify else route.fulfill(json={'name':NAME,'documents':2,'metadata':META})
    if path=='/backups/recovery/jobs' and method=='POST':
        b=body();assert b['confirmed'] and b['password']=='synthetic-password'
        j={'id':b['id'],'name':b['name'],'status':'running','updatedAt':STAMP,'source':b['source']}
        jobs[:]=[x for x in jobs if x['id']!=j['id']];jobs.insert(0,j);return route.fulfill(status=202,json=j)
    if path.endswith('/preview'):
        return route.fulfill(json={'sections':[{'key':'customers','label':'Müşteriler','available':True,'count':1,'rows':[{'code':'C1','title':'Örnek Firma','status':'active'}]}],'documentCount':1,'documents':[{'name':'ornek.pdf','bytes':1000,'sha256':'a'*64}]})
    if path.endswith('/prepare'):
        assert body()['confirmed'];jobs[0]['preparation']={'status':'preparing'};return route.fulfill(status=202,json=jobs[0])
    if path.endswith('/workspace/open'):
        jobs[0]['workspace']={'running':True,'url':'http://127.0.0.1:4174/'};return route.fulfill(json=jobs[0]['workspace'])
    if path.endswith('/workspace/close'):
        jobs[0]['workspace']={'running':False};return route.fulfill(json=jobs[0]['workspace'])
    if path.endswith('/activation-approval'):
        assert body()['lossAccepted'] and body()['confirmed'];return route.fulfill(status=201,json={'id':ID,'expiresAt':'2026-12-22T08:00:00.000Z'})
    if path.endswith('/download'):return route.fulfill(body='synthetic archive',content_type='application/octet-stream',headers={'Content-Disposition':'attachment; filename='+NAME})
    if method=='GET':return route.fulfill(json={'items':[],'total':0})
    raise AssertionError('Unexpected write '+method+' '+path)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.set_default_timeout(8500)
    def isolated(route):
        if not route.request.url.startswith(ROOT+'/'):return route.abort()
        if '/api/v1/' in route.request.url:return handler(route)
        if route.request.method!='GET':return route.abort()
        return route.continue_()
    page.route('**/*',isolated);page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("if(!localStorage.getItem('erp-theme'))localStorage.setItem('erp-theme','light')")
    page.goto(ROOT+'/erp/backups')
    center=page.locator('.backup-center')
    nav=center.locator('#bc-nav')
    def go(label):nav.get_by_role('button',name=label,exact=True).click()
    def button(label):return center.get_by_role('button',name=label,exact=True)
    def snap(label):
        if os.getenv('SCREENS'):page.evaluate('window.scrollTo(0,0)');page.screenshot(path=os.path.join(os.environ['SCREENS'],label+'.png'),full_page=True)
    expect(center.get_by_text('Koruma kontrolleri gerekli',exact=True)).to_be_visible()
    snap('01-overview')
    button('Şimdi yedek al').click();expect(center.get_by_text('Yedek oluşturma isteği başarıyla tamamlandı. Şifreli arşiv kontrol edildi.')).to_be_visible()
    go('Yedek arşivi');expect(center.get_by_text('17,2 MB',exact=True).first).to_be_visible()
    center.get_by_label('Başlangıç tarihi').fill('31.02.2026')
    expect(center.get_by_text('Başlangıç ve bitiş tarihlerini kontrol edin.')).to_be_visible()
    center.get_by_label('Başlangıç tarihi').fill('22.12.2026')
    center.get_by_role('button',name='Bütünlüğü kontrol et: '+NAME).click()
    expect(center.get_by_text('Kontrol başarılı',exact=True)).to_be_visible()
    snap('02-archive')
    with page.expect_download() as download: center.get_by_role('button',name='Şifreli yedeği indir: '+NAME).click()
    assert download.value.suggested_filename==NAME
    before=len(writes);center.get_by_role('button',name='Ayrı kurtarmaya seç: '+NAME).click()
    expect(page).to_have_url(re.compile('/erp/backups/recovery$'));assert len(writes)==before
    button('Doğrulamaya devam et').click()
    fail_verify=True
    button('Yedeği doğrula').click();expect(center.get_by_role('alert')).to_be_visible()
    fail_verify=False
    button('Yedeği doğrula').click()
    expect(center.get_by_text('Arşiv bütünlüğü doğrulandı',exact=True)).to_be_visible()
    expect(button('Ayrı ortama geri yüklemeyi başlat')).to_be_disabled()
    snap('03-wizard')
    center.get_by_label('Kurtarmanın ayrı ortama yapılacağını anladım.').check()
    center.get_by_label('ERP hesap parolanız',exact=True).fill('synthetic-password')
    button('Ayrı ortama geri yüklemeyi başlat').click()
    button('Kurtarılan verileri incele').click()
    expect(center.get_by_text('Örnek Firma',exact=True)).to_be_visible()
    snap('04-preview')
    center.get_by_role('button',name='Belgeler 1').click()
    expect(center.get_by_text('ornek.pdf',exact=True)).to_be_visible()
    button('Çalışma alanını yönet').click();button('Sürüm uyumlu çalışma kopyası hazırla').click()
    center.get_by_label('İşlemin ayrı çalışma alanına ait olduğunu anladım.').check()
    center.get_by_label('Mevcut ERP hesap parolanız').fill('synthetic-password');button('Onayla').click()
    button('Ayrı ERP çalışma alanını başlat').click()
    center.get_by_label('İşlemin ayrı çalışma alanına ait olduğunu anladım.').check()
    center.get_by_label('Mevcut ERP hesap parolanız').fill('synthetic-password');button('Onayla').click()
    expect(center.get_by_role('link',name='Kurtarılan ERP’yi aç ↗')).to_be_visible();snap('05-workspace')
    button('Sistem geçişi seçenekleri').click()
    expect(button('Aktif geçişi yetkilendir')).to_be_disabled()
    go('Veri kurtarma');button('Çalışma alanını kapat').click()
    center.get_by_label('İşlemin ayrı çalışma alanına ait olduğunu anladım.').check()
    center.get_by_label('Mevcut ERP hesap parolanız').fill('synthetic-password');button('Onayla').click()
    button('Sistem geçişi seçenekleri').click()
    button('Aktif geçişi yetkilendir').click()
    expect(button('Geçiş onayı oluştur')).to_be_disabled()
    snap('06-system')
    center.get_by_label(re.compile('Seçilen kurtarma kaydının iş verilerini')).check()
    center.get_by_label(re.compile('Yedekten sonraki değişikliklerin')).check()
    center.get_by_label('ERP hesap parolanız',exact=True).fill('synthetic-password');button('Geçiş onayı oluştur').click()
    expect(center.get_by_text('Geçiş onayı oluşturuldu; henüz sistem değişmedi.')).to_be_visible()
    go('Zamana dönüş');center.get_by_label('Tarih (GG.AA.YYYY)').fill('22.12.2026');center.get_by_label('Saat (SS:DD:ss)').fill('10:35:00')
    expect(button('Prova komutunu kopyala')).to_be_enabled();snap('07-pitr')
    center.get_by_label('Saat (SS:DD:ss)').fill('10:00:00');expect(button('Prova komutunu kopyala')).to_be_disabled()
    for n,label in enumerate(['Belge koruma','Depolama ve koruma','İşlem geçmişi','Felaket kurtarma','Yardım']):
        go(label);expect(nav.get_by_role('button',name=label,exact=True)).to_have_attribute('aria-current','page');snap('08-'+str(n))
    page.go_back();expect(page).to_have_url(re.compile('/disaster$'));page.go_forward();expect(page).to_have_url(re.compile('/help$'));page.reload();expect(nav.get_by_role('button',name='Yardım',exact=True)).to_have_attribute('aria-current','page')
    page.evaluate("localStorage.setItem('erp-theme','dark')");page.reload();go('Depolama ve koruma');expect(page.locator('.theme-dark')).to_be_visible();snap('09-dark-protection')
    page.set_viewport_size({'width':390,'height':844});go('Zamana dönüş');snap('10-mobile-pitr')
    assert page.locator('.backup-center').evaluate('(el)=>el.scrollWidth<=el.clientWidth+2'), 'Center overflow'
    fail_status=True;go('Yedek arşivi');button('Yenile').click()
    expect(center.get_by_text('Son görülen arşiv bilgileri güncel değil',exact=True)).to_be_visible()
    expect(center.get_by_role('button',name='Bütünlüğü kontrol et: '+NAME)).to_be_disabled()
    denied=True;fail_status=False;page.reload();go('Veri kurtarma');expect(center.locator('#bc-section-recovery').get_by_text('Kurtarma yetkisi gerekli',exact=True)).to_be_visible()
    # File upload verification and managed rollback with synthetic service responses.
    denied=False;page.set_viewport_size({'width':1440,'height':900});page.reload();go('Veri kurtarma')
    center.get_by_role('radio',name=re.compile('Bilgisayarımdaki dosya')).check()
    center.get_by_label('Şifreli dosya').set_input_files({'name':NAME,'mimeType':'application/octet-stream','buffer':b'x'*64})
    button('Doğrulamaya devam et').click();button('Yedeği doğrula').click();expect(center.get_by_text('Arşiv bütünlüğü doğrulandı',exact=True)).to_be_visible()
    assert any(method=='PUT' for method,path in writes)
    button('Yeni kurtarma').click();page.once('dialog',lambda d:d.accept());button('Yüklemeyi kaldır').click()
    ACT['managed']=True;page.reload();go('Sistem geçişi');button('Geri dönüşü hazırla').click();expect(button('Güvenli geri dönüşü başlat')).to_be_disabled()
    center.get_by_label(re.compile('Dönülecek önceki sistemi')).check();center.get_by_label(re.compile('Bakım kesintisini')).check();center.get_by_label('ERP hesap parolanız',exact=True).fill('synthetic-password');button('Güvenli geri dönüşü başlat').click()
    expect(page.get_by_text('Geçiş tamamlandı',exact=True)).to_be_visible()
    assert not errors,errors
    print('PASS: manual backup, download, archive, wizard, error, preview, workspace, critical confirmation, PITR, 10 sections, browser history, stale state, restricted role, dark/mobile, upload/discard, managed rollback. Mock writes:',writes)
    browser.close()
