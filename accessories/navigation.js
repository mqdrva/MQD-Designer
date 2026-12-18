// Only a known designer route can be opened. Never navigate an arbitrary URL from a handoff.
export function accessoryNavigation(url,test,doc=document,win=window){
  const byId=id=>doc.getElementById(id);
  const menu=byId('shopSections'),back=byId('backToShirt');
  const everyday=test?'/everyday-preview.html?mqdStripeTest=1':'/everyday.html';
  const fragment=new URLSearchParams(url.hash.slice(1));
  const from=fragment.get('from'),target=fragment.get('tab');
  const source=from==='everyday'?everyday:from==='premium'&&!test?'/index.html':null;
  back.href=source||(test?everyday:'/index.html');
  byId('everydayShirts').href=everyday;
  if(test){
    byId('mainSiteLabel').hidden=false;
    for(const a of menu.querySelectorAll('[data-store]')){
      a.href='https://mymerchnow.app'+a.getAttribute('href');
    }
  }
  if(source&&/^mqd-shirt-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(target)){
    back.textContent='← Back to shirt';
    back.onclick=event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      // Reuse the original tab without reloading it. If closed, start the same designer.
      const original=win.open('',target);
      if(!original)return;
      try{
        if(original.location.href==='about:blank'){
          original.opener=null;
          original.location.replace(back.href);
        }else if(original.location.origin!==url.origin||
          original.location.pathname!==new URL(source,url).pathname)return;
        event.preventDefault();
        original.focus();
      }catch{/* The original tab navigated away. Let the safe link open separately. */}
    };
  }
  doc.addEventListener('click',event=>{
    if(!menu.contains(event.target)||event.target.closest('a'))menu.open=false;
  });
  doc.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus()}
  });
}
