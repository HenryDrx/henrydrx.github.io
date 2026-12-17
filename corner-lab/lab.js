import { prepare, Replay, colors, labels, keys, sample } from './replay.js'
import { instruments, wireInstruments } from './instruments.js'
import { analysis } from './analysis.js'
import { navigation, pager, bindPresentation } from './presentation.js'
import { createMap } from './map.js'

const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
const play=icon('M6 4L20 12 6 20Z')
const pause=icon('M6 5H10V19H6ZM14 5H18V19H14Z')
const expand=icon('M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15')
const restart=icon('M4 5V10H9M4 10A8 8 0 1 1 5 16')
const lines=icon('M3 6H10Q14 6 16 4L20 1M3 12H21M3 18H10Q14 18 16 20L20 23')
const cameras=['Overview','Top','Trackside','Chase']
const asset=name=>new URL(name, import.meta.url)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')

function courseMap(data) {
  const path=data.road.filter((_,i)=>i%5===0).map(([x,z])=>Math.round(z)+','+Math.round(x)).join(' ')
  return `<button id="course" aria-label="Show full track" title="Show full track">
    <svg viewBox="-35 -36 480 340" aria-hidden="true">
      <polyline points="${path}" stroke="#cdd2da" stroke-width="15"/>
      <polyline points="${path}" pathLength="1" stroke="currentColor" stroke-width="15"/>
      <circle r="26" fill="currentColor" stroke="#080d12" stroke-width="8"/>
    </svg>
    ${expand}
    <span>Follow car</span>
  </button>`
}

function screen(data) {
  return `<dialog open aria-labelledby="title">
  ${navigation}
  <div class="deck">
  <div class="stage" id="drive-panel">
    ${instruments}
    <div class="scene">
      <div class="viewport"></div>
      <div class="camera switch" aria-label="Camera angle" role="group">
        ${cameras.map((c,i)=>'<button data-camera="'+c.toLowerCase()+'" aria-pressed="'+(i===0)+'">'+c+'</button>').join('')}
      </div>
      <div class="zoom">
        <button id="reset" aria-label="Reset camera" title="Reset camera">${restart}</button>
        <button id="plus" aria-label="Zoom in">${icon('M5 12H19M12 5V19')}</button>
        <button id="minus" aria-label="Zoom out">${icon('M5 12H19')}</button>
      </div>
      ${courseMap(data)}
      <div class="scene-foot"><span id="phase"></span><span id="help">Drag to rotate · Double-click to reset</span>
      <button id="touch" aria-pressed="false">Free orbit</button></div>
    </div>
    <div class="controls">
      <div class="attempts">
        ${keys.map(k=>`<button class="attempt" aria-pressed="${k==='A'}" data-attempt="${k}" style="--color:${colors[k]}">
          <strong>${k}</strong><span>${labels[k]}<small>${Math.round(data.entry-data.runs[k].stats.onset)} m<span> before turn</span></small></span></button>`).join('')}
        <button id="compare" aria-label="Compare all lines" aria-pressed="false">${lines}<span>Compare<span class="all"> all</span><span class="optional"> lines</span></span></button>
      </div>
      <div class="transport">
        <button id="play" class="square" aria-label="Play">${play}</button>
        <button id="restart" class="square" aria-label="Restart run" title="Restart run">${restart}</button>
        <span id="elapsed">0.000 s</span>
        <input type="range" value="0" step="0.001" min="0" id="timeline" aria-label="Playback timeline">
        <span id="progress"></span>
        <select id="rate" aria-label="Playback speed"><option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select>
      </div>
    </div>
  </div>
  <section class="slide intro" id="guide-panel" hidden>
   <div class="guide-layout">
    <div>
      <h3>Where would you brake?</h3>
      <p>The same car starts each run at ${Math.round(data.runs.A.frames[0].v*3.6)} km/h. <b style="color:${colors.A}">A</b> brakes first, <b style="color:${colors.B}">B</b> waits a little longer and <b style="color:${colors.C}">C</b> brakes latest.</p>
      <p>Watch the speed as the car leaves the turn. The clock keeps running for another ${data.finish-data.exit} metres, so a faster exit can make up time on the straight.</p>
      <p>On the dashboard, the <b class="braking">red line</b> rises when the driver brakes and the <b class="power">green line</b> rises when they press the accelerator.</p>
    </div>
    <div class="brake-chart">
      <h4>Choose a run to watch</h4>
      <div class="guide-scale"><span>Start</span><span>Turn begins</span></div>
      ${keys.map(k=>`<button data-watch="${k}" style="--color:${colors[k]};--brake:${data.runs[k].stats.onset/data.entry*100}%">
        <span><b>${k}</b> ${labels[k]}</span><span>${Math.round(data.entry-data.runs[k].stats.onset)} m before turn</span>
        <i aria-hidden="true"></i></button>`).join('')}
    </div>
   </div>
  </section>
  <section class="slide analysis" id="results-panel" hidden></section>
  <section class="slide advanced" id="data-panel" hidden></section>
  <section class="slide method" id="method-panel" hidden>
   <div>
    <h3>How the simulation works</h3>
    <div class="notes">
      <div><h3>From rig to browser</h3><p>AC Telemetry Dashboard displays live Assetto Corsa data. Corner Lab simulates three runs on the same track.</p></div>
      <div><h3>One car, three braking points</h3><p>Python models the car 100 times a second. Braking and steering share tyre grip, so braking too late can send the car wide.</p></div>
      <div><h3>One clock, two displays</h3><p>The gauges and car share a clock. The time gap compares your run with B at the same spot. Negative means ahead.</p></div>
      <div><h3>Assumptions and limits</h3><p>On a dry, level track, the model uses <a href="https://newsroom.porsche.com/dam/jcr%3A1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf" target="_blank" rel="noopener">Porsche’s GT3 RS specifications</a> and estimated grip and downforce. It omits tyre heat, suspension and rear steering.</p></div>
      <div><h3>Car model</h3><p>The <a href="https://threejs.org/examples/webgl_materials_car" target="_blank" rel="noopener">Ferrari 458 Italia</a> by <a href="https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6" target="_blank" rel="noopener">vicent091036</a> uses <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. This lighter version adds new materials, moving wheels and working brake lights.</p></div>
    </div>
   </div>
  </section>
  </div>
  ${pager}
  </dialog>`
}

export async function mount(host,launch) {
  // Register at document scope because shadow-root @font-face support varies.
  for(const weight of ['500','700']) {
    const face=new FontFace('CornerLabRajdhani','url('+asset('vendor/rajdhani-'+weight+'.woff2')+')',{weight})
    document.fonts.add(face)
    face.load().catch(()=>{})
  }
  const root=host.attachShadow({mode:'open'})
  const css=document.createElement('link')
  css.rel='stylesheet'
  css.href=asset('style.css')
  const styled=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject})
  root.append(css)
  const [data]=await Promise.all([fetch(asset('runs.json')).then(r=>r.json()).then(prepare),styled])
  const template=document.createElement('template')
  template.innerHTML=screen(data)
  root.append(template.content)
  host.removeAttribute('aria-busy')
  const $=q=>root.querySelector(q)
  const box=$('.viewport'), stage=$('.stage')
  const playButton=$('#play'), line=$('#timeline'), compare=$('#compare')
  const attempts=[...root.querySelectorAll('[data-attempt]')]
  const cameras=[...root.querySelectorAll('[data-camera]')]
  const course=$('#course'), position=course.querySelector('circle'), trail=course.querySelector('polyline + polyline')
  const instruments=wireInstruments(root)
  let view, started=false, active=false, focused=false, shownState
  let camera='overview', fullTrack=false, chapter='drive'
  const player=new Replay(data,draw)
  if(navigator.maxTouchPoints) $('.scene').classList.add('touch')
  const plot=analysis(root,data,(s,checkpoint)=>{
    started=true
    player.set(sample(player.run.frames,s,'s').t,false)
    if(checkpoint) drive()
    else plot(player.frame,player)
  })
  const drive=bindPresentation(host,launch,key=>{
    chapter=key
    tryStart()
    plot(player.frame,player)
  })
  for(const watch of root.querySelectorAll('[data-watch]')){
    watch.onclick=()=>{
      drive()
      attempts.find(b=>b.dataset.attempt===watch.dataset.watch).click()
    }
  }
  let lastReadout=0
  function draw(f,p){
    const moving=view?.draw(f,p)
    // Keep 3D smooth on high refresh displays. Always paint seeks and final frames.
    const now=performance.now()
    if(p.playing && now-lastReadout<28 && shownState==='Pause') return moving
    lastReadout=now
    $('#tab-results').classList.toggle('ready',f.t>=p.duration || p.compare)
    instruments(f,p.run)
    plot(f,p)
    const label=p.playing?'Pause':f.t>=p.duration?'Replay':'Play'
    if(shownState!==label) {
      shownState=label
      playButton.setAttribute('aria-label',label)
      playButton.title=label
      playButton.innerHTML=p.playing?pause:play
    }
    line.max=p.duration.toFixed(3)
    line.value=f.t
    line.style.setProperty('--pct',f.t/p.duration*100+'%')
    line.setAttribute('aria-valuetext',f.t.toFixed(2)+' seconds')
    $('#elapsed').textContent=f.t.toFixed(3)+' s'
    $('#progress').textContent=Math.round(100*f.s/data.finish)+'%'
    const phase=f.t>=p.duration?'Finish':f.brake>.001?'Braking':
      f.s<data.entry?'Approach':Math.abs(f.s-p.run.stats.apexPosition)<14?'Inside of turn':f.s<p.run.stats.apexPosition?'Turning in':f.s<data.exit?'Leaving turn':'Straight'
    const atPass=p.compare && data.pass && Math.abs(f.s-data.pass)<8
    $('#phase').textContent=(atPass?'Lead change':phase)+' · '+Math.round(f.s)+' m'
    if(!course.hidden && !fullTrack){
      position.setAttribute('transform','translate('+f.z+' '+f.x+')')
      trail.setAttribute('stroke-dasharray',(f.s/data.finish)+' 1')
      position.parentElement.style.color=colors[p.id]
    }
    return moving
  }
  function map() {
    view?.dispose()
    view=createMap(box,data)
    course.hidden=true
    $('.scene').classList.add('flat')
    $('#help').textContent='2D track view'
    player.request()
  }
  function tryStart(){
    const visible=active && chapter==='drive' && !document.hidden
    player.show(visible)
    if(visible && view && focused && !started){
      started=true
      player.set(0,!reduced.matches)
    }
  }
  const visibility=new IntersectionObserver(([entry])=>{
    active=entry.isIntersecting
    focused=entry.intersectionRatio>=.48
    tryStart()
  },{threshold:[0,.48]})
  visibility.observe(stage)
  document.addEventListener('visibilitychange',tryStart)
  const resize=new ResizeObserver(()=>{
    player.request()
    plot(player.frame,player)
  })
  resize.observe(box)
  reduced.onchange=()=>{if(reduced.matches)player.set(player.t,false)}
  playButton.onclick=()=>{
    started=true
    player.set(player.t===player.duration?0:player.t,!player.playing)
  }
  $('#restart').onclick=()=>{
    started=true
    player.set(0,true)
  }
  line.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const step=e.shiftKey ? 1 : .1
    line.value=+line.value+(['ArrowLeft','ArrowDown'].includes(e.key)?-step:step)
    line.oninput()
  }
  line.oninput=()=>{
    started=true
    player.set(+line.value >= +line.max ? player.duration : +line.value,false)
  }
  $('#rate').onchange=e=>{player.rate=Number(e.target.value);player.last=null}
  for(const button of attempts) button.onclick=()=>{
    started=true
    for(const b of attempts) b.setAttribute('aria-pressed',String(b===button))
    player.id=button.dataset.attempt
    player.set(0,true)
  }
  compare.onclick=()=>{
    started=true
    player.compare=!player.compare
    compare.setAttribute('aria-pressed',String(player.compare))
    player.request()
  }
  function preset(name,wide=false){
    camera=name
    fullTrack=wide
    course.hidden=name!=='overview' && name!=='top'
    course.classList.toggle('wide',wide)
    course.title=wide?'Follow car':'Show full track'
    course.setAttribute('aria-label',course.title)
    cameras.forEach(b=>b.setAttribute('aria-pressed',String(!wide && b.dataset.camera===name)))
    view?.preset?.(wide?'circuit':name)
  }
  cameras.forEach(b=>b.onclick=()=>preset(b.dataset.camera))
  course.onclick=()=>preset(camera,!fullTrack)
  $('#reset').onclick=()=>preset(camera,fullTrack)
  $('#plus').onclick=()=>view?.zoom?.(.83)
  $('#minus').onclick=()=>view?.zoom?.(1/.83)
  $('#touch').onclick=e=>{
    const on=e.target.getAttribute('aria-pressed')!=='true'
    e.target.setAttribute('aria-pressed',String(on))
    e.target.textContent=on?'Exit orbit':'Free orbit'
    const canvas=box.querySelector('canvas')
    if(canvas) canvas.style.touchAction=on?'none':'pan-y'
  }
  window.addEventListener('pagehide',e=>{
    player.show(false)
    if(!e.persisted){
      visibility.disconnect()
      resize.disconnect()
      view?.dispose()
    }
  })
  window.addEventListener('pageshow',tryStart)
  try {
    if(!window.WebGL2RenderingContext) throw Error('WebGL unavailable')
    const {createScene}=await import('./scene.js')
    view=await createScene(box,data,()=>player.request(),map,asset('ferrari-458.glb'))
    preset(camera,fullTrack)
    if($('#touch').getAttribute('aria-pressed')==='true') box.querySelector('canvas').style.touchAction='none'
    draw(player.frame,player)
  } catch(error) {
    console.warn('Using 2D Corner Lab',error)
    map()
  }
  tryStart()
}
