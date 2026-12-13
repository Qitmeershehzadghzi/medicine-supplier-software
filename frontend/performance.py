"""Run against Vite preview on loopback. No live auth or API calls."""
from playwright.sync_api import sync_playwright
import os, json
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox'])
    t=b.new_page()
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.set_default_timeout(20000)
    t.add_init_script("localStorage.setItem('pharma_admin_token','test')")
    def mock(r):
        from urllib.parse import urlparse,parse_qs
        url=urlparse(r.request.url)
        if '/api/' not in url.path:
            return r.continue_() if url.hostname=='127.0.0.1' else r.abort()
        params=parse_qs(url.query)
        data=[]
        if url.path.endswith('/auth/me'):data=dict(workspaceRole='owner',name='Test')
        if url.path.endswith('/inventory/batches'):
            data=[dict(_id=str(i),medicine=dict(brandName='Example'),batchNumber='BT'+str(i),totalBoxesAvailable=100,expiryStatus='valid',expiryDate='2032-01-01',costPriceBox=80,tpPriceBox=100) for i in range(50 if 'page' in params else 10000)]
        if url.path.endswith('/sales'):
            data=[dict(_id=str(i),invoiceNumber='INV-'+str(i),invoiceDate='2026-12-01T19:01:00Z',customer=dict(storeName='Test Pharmacy'),netAmount=200,creditAmount=150,paidAmount=50) for i in range(50)]
        if 'exportAfter' in params:
            return r.fulfill(json=dict(success=True,data=data,next='second' if params['exportAfter']==['first'] else None))
        r.fulfill(json=dict(success=True,data=data,hasMore=True))
    t.route('**/*',mock)
    for path,api in [('invoices','sales'),('stock?view=batches','inventory/batches')]:
        for i in range(4):
            t.goto('http://127.0.0.1:5412/'+path)
            t.locator('tbody tr').last.wait_for(state='attached')
            print(path,t.evaluate("""async api=>{
                await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                const entry=performance.getEntriesByType('resource').find(x=>x.name.includes('/api/'+api));
                return {rows:document.querySelectorAll('tbody tr').length,postResponse:Math.round(performance.now()-entry.responseEnd),total:Math.round(performance.now())}
            }""",api),flush=True)
    t.add_init_script("window.showSaveFilePicker=undefined")
    t.goto('http://127.0.0.1:5412/invoices')
    t.locator('tbody tr').last.wait_for()
    t.keyboard.press('Alt+d')
    assert t.evaluate('document.activeElement.type')=='date'
    t.get_by_role('button',name='This week').click()
    t.locator('tbody tr').last.wait_for()
    t.keyboard.press('Alt+r')
    t.keyboard.press('ArrowDown')
    assert 'INV-1' in t.evaluate('document.activeElement.closest("tr").innerText')
    with t.expect_download() as download:
        t.get_by_text('Export CSV',exact=True).click()
    assert len(download.value.path().read_text().splitlines())==101
    t.route('**/api/medicines',lambda r:r.fulfill(json=dict(success=True,data=[dict(_id=str(i),brandName='Product '+str(i)) for i in range(1000)])))
    t.goto('http://127.0.0.1:5412/stock?view=batches')
    t.locator('summary').filter(has_text='Reorder list (1000)').click()
    viewport=t.locator('details div[tabindex="0"]')
    viewport.wait_for()
    assert viewport.locator('tbody tr').count()<30
    viewport.evaluate('el=>el.scrollTop=el.scrollHeight')
    viewport.get_by_text('Product 999',exact=True).wait_for()
    t.locator('.workspace-sidebar .workspace-nav-group').filter(has_text='Registration').hover()
    t.locator('.workspace-sidebar .workspace-nav-children').get_by_text('Companies',exact=True).click()
    t.wait_for_url('**/companies')
    t.set_viewport_size(dict(width=390,height=800))
    t.locator('.workspace-bottom button').last.click()
    menu=t.locator('dialog[open]')
    if menu.locator('.workspace-nav-group').filter(has_text='Registration').get_attribute('aria-expanded')=='false':
        menu.get_by_text('Registration').click()
    menu.get_by_text('Medicines',exact=True).click()
    t.wait_for_url('**/medicines')
    t.wait_for_timeout(500)
    assert not errors, errors
    print('Keyboard, export, virtual viewport, desktop and mobile navigation passed')
    t.close()
