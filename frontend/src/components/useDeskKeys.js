import { useEffect } from 'react';

const controls = 'a[href],button:not(:disabled),summary,input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]';
const visible = root => [...root.querySelectorAll(controls)].filter(el =>
  el.tabIndex >= 0 && el.getClientRects().length && !el.closest('[inert],[aria-hidden="true"]'));
function focus(el) {
  if (!el) return;
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'nearest',inline:'nearest'});
}

export function useDeskKeys(menuRef) {
  useEffect(()=>{
    function keydown(e) {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el=e.target;
      if(!(el instanceof HTMLElement)) return;
      const modal=document.querySelector('dialog[open],[aria-modal="true"]');
      const page=document.querySelector('.workspace-page');
      if (!page || (modal && modal!==menuRef.current)) return;
      const go=target=>{if(target){e.preventDefault();focus(target);}};
      if(e.altKey) {
        if(e.code==='KeyM'){
          e.preventDefault();
          const desktop=document.querySelector('.workspace-sidebar .workspace-search input');
          if(desktop?.getClientRects().length) focus(desktop);
          else { if(!menuRef.current.open)menuRef.current.showModal();focus(menuRef.current.querySelector('input')); }
        }
        if(!modal && e.code==='KeyD')go(page.querySelector('[data-period]'));
        if(!modal && e.code==='KeyR')go(page.querySelector('tbody button:not(:disabled),tbody tr[tabindex]'));
        if(!modal && e.code==='KeyS')go(page.querySelector('[aria-label="Search records"],input[type="search"],input[role="combobox"]'));
        return;
      }
      if(e.key==='F7' && !modal){
        const form=page.querySelector('.registration details');
        if(form){ form.open=true;go(form.querySelector('input')); }
        return;
      }
      if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
      const step=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      const horizontal=['ArrowLeft','ArrowRight'].includes(e.key);
      const nav=el.closest('.workspace-navigation');
      if(nav){
        if(el.matches('input') && horizontal)return;
        if(el.matches('.workspace-nav-group') && horizontal){
          e.preventDefault();
          if((step===1)!==(el.getAttribute('aria-expanded')==='true'))el.click();
          else if(step===1)focus(el.nextElementSibling?.querySelector('button'));
          return;
        }
        if(horizontal && step===-1 && el.closest('.workspace-nav-children')){
          go(el.closest('.workspace-nav-children').previousElementSibling);return;
        }
        const list=visible(nav);
        go(list[list.indexOf(el)+step]);return;
      }
      if(!page.contains(el)||el.isContentEditable||el.matches('textarea,select,[role="combobox"],input:not([type="text"],[type="search"],[type="tel"],[type="email"],[type="password"],:not([type]))'))return;
      if(horizontal && el.matches('input'))return;
      if(el.matches('[aria-label="Search records"]') && e.key==='ArrowDown'){
        go(page.querySelector('tbody button:not(:disabled),tbody tr[tabindex]'));return;
      }
      const row=el.closest('tbody tr');
      if(row && !horizontal){
        const column=[...row.querySelectorAll('button,a')].indexOf(el);
        const sibling=step>0?row.nextElementSibling:row.previousElementSibling;
        if(sibling)go(visible(sibling)[Math.max(0,column)]||visible(sibling)[0]||sibling);
        else if(step<0)go(page.querySelector('[aria-label="Search records"]'));
        return;
      }
      const list=visible(page), i=list.indexOf(el);
      if(i>=0)go(list[i+step]);
    }
    window.addEventListener('keydown',keydown);
    return ()=>window.removeEventListener('keydown',keydown);
  },[menuRef]);
}
