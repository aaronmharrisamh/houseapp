// A browser can synthesize a click on the newly exposed control after
// touch release. Never let that click through to a second action.
export function finishTouch() {
  const clear = () => {
    document.removeEventListener('pointerdown',clear,true);
    document.removeEventListener('click',consume,true);
  };
  const consume = e => {
    if (!e.detail) return;
    clear();
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  document.addEventListener('pointerdown',clear,true);
  document.addEventListener('click',consume,true);
}

// A second thumb and the first touch after a swipe can both miss the
// browser's click. Accept a short contact once, keeping keyboard clicks.
export function tapButton(b) {
  const activate = b.onclick;
  let touch, moved;
  b.onpointerdown = e => {
    touch = e.pointerType === 'touch' ? e : null;
    moved = false;
  };
  b.onpointermove = e => {
    if (e.pointerId === touch?.pointerId && Math.hypot(e.clientX-touch.clientX,e.clientY-touch.clientY)>12) moved = true;
  };
  b.onpointerup = e => {
    if (e.pointerId !== touch?.pointerId || moved || b.disabled) return;
    if (b.contains(document.elementFromPoint(e.clientX,e.clientY))) {
      finishTouch();
      activate(e);
    }
  };
  b.onclick = e => { if (!touch || !e.detail) activate(e); };
}

// Absolute coordinates exist only after the user moves the ribbon.
// The next open restores the normal layout, including safe area insets.
export function draggableRibbon(bar,name) {
  const grip=document.createElement('button');
  grip.type='button';
  grip.className='ribbon-grip';
  grip.title='Drag '+name+' controls';
  grip.setAttribute('aria-label',grip.title+'. Use the arrow keys to move or Home to reset.');
  bar.prepend(grip);
  let drag,requested;
  const reset=()=>{
    drag=requested=null;
    delete bar.dataset.moved;
    for(const key of ['top','right','left','transform','translate','animation'])bar.style[key]='';
  };
  const move=(x,y)=>{
    requested={x,y};
    bar.dataset.moved='';
    const limit=(v,available,a,b)=>{
      const safe='env(safe-area-inset-'+a+')';
      const start=a==='top' ? 'max(60px, '+safe+' + 52px)' : 'max(5px, '+safe+')';
      const end=available+'px - max(5px, env(safe-area-inset-'+b+'))';
      return 'clamp(min('+start+', '+end+'), '+Math.round(v)+'px, '+end+')';
    };
    Object.assign(bar.style,{
      animation:'none',transform:'none',translate:'none',right:'auto',
      left:limit(x,innerWidth-bar.offsetWidth,'left','right'),
      top:limit(y,innerHeight-bar.offsetHeight,'top','bottom')
    });
  };
  grip.onpointerdown=e=>{
    if(e.button || drag)return;
    const rect=bar.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  grip.onpointermove=e=>{
    if(e.pointerId===drag?.id)move(e.clientX-drag.x,e.clientY-drag.y);
  };
  grip.onlostpointercapture=grip.onpointercancel=grip.onpointerup=e=>{
    if(e.pointerId===drag?.id)drag=null;
  };
  grip.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    e.stopPropagation();
    if(e.key==='Home')return reset();
    const {x,y}=bar.getBoundingClientRect();
    move(x+12*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),y+12*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
  };
  const fit=()=>{
    if(requested && bar.offsetWidth)move(requested.x,requested.y);
  };
  new ResizeObserver(fit).observe(bar);
  addEventListener('resize',fit);
  return reset;
}
