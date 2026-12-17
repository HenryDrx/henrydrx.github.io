const chapters=[['drive','Drive'],['guide','How it works'],['results','Results'],['data','Data'],['method','Method']]
const screenIcon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
const expand=screenIcon('M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15')
const close=screenIcon('M5 5L19 19M5 19L19 5')

export const navigation=`<div class="titlebar">
  <div class="heading"><h2 id="title">Corner Lab</h2><p>When should you brake to reach the finish first?</p></div>
  <div class="chapters" role="tablist" aria-label="Corner Lab slides">
    ${chapters.map(([id,label],i)=>`<button role="tab" id="tab-${id}" aria-controls="${id}-panel" aria-selected="${!i}" tabindex="${i?-1:0}">${label}</button>`).join('')}
  </div>
  <span class="simulation">Simulated</span>
  <button class="square" id="expand" aria-label="Expand demo">${expand}</button>
</div>`

export const pager=`<div class="pager" role="group" aria-label="Slide navigation">
  <button id="previous-slide" disabled>Previous</button>
  <span id="slide-position" role="status" aria-atomic="true"></span>
  <button id="next-slide">Next</button>
</div>`

export function bindPresentation(host,launch,changed){
  const root=host.shadowRoot
  const byId=id=>root.getElementById(id)
  const dialog=root.querySelector('dialog'), deck=root.querySelector('.deck')
  const tabs=chapters.map(([key])=>byId('tab-'+key))
  const panels=chapters.map(([key])=>byId(key+'-panel'))
  const size=byId('expand')
  const previous=byId('previous-slide'), nextSlide=byId('next-slide'), position=byId('slide-position')
  let index=0, overflow, opener
  function updatePager(){
    if(index===0 && root.activeElement===previous)nextSlide.focus({preventScroll:true})
    previous.disabled=index===0
    nextSlide.textContent=index===chapters.length-1?'Back to Drive':'Next'
    position.innerHTML=`<span class="sr-only">${chapters[index][1]}, slide </span><strong>${index+1}</strong> of ${chapters.length}`
  }
  previous.onclick=()=>show(index-1)
  nextSlide.onclick=()=>show((index+1)%chapters.length)
  updatePager()
  function show(next,focus=false){
    if(next<0 || next>=panels.length)return
    if(focus)tabs[next].focus({preventScroll:true})
    if(next===index)return
    const prior=index
    index=next
    tabs[prior].tabIndex=-1
    tabs[prior].setAttribute('aria-selected','false')
    tabs[next].tabIndex=0
    tabs[next].setAttribute('aria-selected','true')
    updatePager()
    // The driving surface keeps its dimensions, camera and playback position.
    panels[0].inert=next!==0
    if(prior)panels[prior].hidden=true
    const panel=panels[next]
    panel.hidden=false
    panel.scrollTop=0
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches &&
       !document.documentElement.classList.contains('reduced')){
      panel.animate([{transform:'translateX('+(next>prior?6:-6)+'%)',opacity:.25},
                     {transform:'translateX(0)',opacity:1}],{duration:320,easing:'cubic-bezier(.2,.75,.24,1)'})
    }
    changed(chapters[next][0])
  }
  tabs.forEach((tab,i)=>{
    tab.onclick=()=>show(i,true)
    panels[i].setAttribute('role','tabpanel')
    panels[i].setAttribute('aria-labelledby',tab.id)
    panels[i].tabIndex=0
  })
  dialog.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
       e.target.closest('input,select,canvas,.camera,.switch'))return
    const next={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:panels.length-1}[e.key]
    if(next===undefined)return
    e.preventDefault()
    show(next,true)
  })
  let finger
  deck.addEventListener('touchstart',e=>{
    finger=e.touches.length===1 && !e.target.closest('canvas,button,a,input,select,.scene') ? e.touches[0] : null
  },{passive:true})
  deck.addEventListener('touchend',e=>{
    if(!finger)return
    const dx=e.changedTouches[0].clientX-finger.clientX,dy=e.changedTouches[0].clientY-finger.clientY
    finger=null
    if(Math.abs(dx)>54 && Math.abs(dx)>Math.abs(dy)*1.6)show(index+(dx<0?1:-1),true)
  },{passive:true})
  function present(expanding,source=size){
    if(expanding===dialog.matches(':modal'))return
    if(expanding){
      opener=source
      host.style.minHeight=host.offsetHeight+'px'
      dialog.close()
      overflow=document.documentElement.style.overflow
      document.documentElement.style.overflow='hidden'
      dialog.showModal()
    }else{
      dialog.close()
      document.documentElement.style.overflow=overflow
      dialog.setAttribute('open','')
      host.style.minHeight=''
      if(launch && location.hash==='#demo')history.replaceState(history.state,'',location.pathname+location.search)
    }
    size.innerHTML=expanding?close:expand
    size.title=expanding?'Close expanded demo':'Expand demo'
    size.setAttribute('aria-label',size.title)
    const focusTarget=expanding ? size : opener||size
    focusTarget.focus({preventScroll:true})
    changed(chapters[index][0])
  }
  size.onclick=()=>present(!dialog.matches(':modal'))
  dialog.oncancel=e=>{e.preventDefault();present(false)}
  if(launch){
    launch.onclick=e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
      e.preventDefault()
      show(0)
      present(true,launch)
    }
    function linked(){
      if(location.hash==='#demo'){
        show(0)
        present(true,null)
      }else if(dialog.matches(':modal'))present(false)
    }
    window.addEventListener('hashchange',linked)
    linked()
  }
  return ()=>show(0,true)
}
