import { clock, signed } from './replay.js'

const polar=(r,angle)=>[r*Math.sin(angle*Math.PI/180),-r*Math.cos(angle*Math.PI/180)]
function tick(angle,r,length,color,width=1) {
  const [x,y]=polar(r,angle), [a,b]=polar(r-length,angle)
  return '<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="'+color+'" stroke-width="'+width+'"/>'
}
function gauge(type,x,y,r,max,labels) {
  const main=type==='rpm'
  let ticks=''
  for(let i=0;i<=labels*5;i++){
    const angle=-130+260*i/(labels*5)
    const major=i%5===0
    const color=main&&i>=40?'#ff554d':major?'#fff':'#79808a'
    ticks+=tick(angle,r-9,major?8:3,color,major?2:1)
    if(major){
      const [tx,ty]=polar(r-(main?31:25),angle)
      const label=i/5*max/labels
      ticks+='<text x="'+tx+'" y="'+(ty+5)+'" font-size="'+(main?21:12)+'" font-style="italic" fill="'+color+'">'+(type==='time'?(label-.8).toFixed(1):label)+'</text>'
    }
  }
  return '<g transform="translate('+x+' '+y+')"><circle r="'+r+'" fill="url(#metal)"/><circle r="'+(r-4)+'" fill="url(#dial)"/>'+
    (main?'<path d="M-84 70 A109 109 0 1 1 84 70" stroke="#962a26" fill="none" stroke-width="2"/>':'')+
    ticks+'<g id="'+type+'-needle"><path d="M-3 '+(main?14:-r+22)+' L0 '+(-r+6)+' L3 '+(main?14:-r+22)+' Z" fill="#ff4e43" stroke="#ff8177"/></g>'+
    (main?'<circle r="8" fill="#202328" stroke="#898f98"/><text id="dial-gear" y="55" font-size="57" font-style="italic"></text><text y="75" font-size="12" fill="#bbc2c9">RPM × 1000</text>':
    type==='speed'?'<text id="dial-speed" y="11" x="-4" font-size="39" font-style="italic"></text><text y="31" font-size="14" fill="#b6bdc7">KM/H</text>':
    '<text id="dial-time" y="2" x="7" font-size="21"></text><text id="dial-delta" y="25" x="7" font-size="17"></text>')+'</g>'
}
export const instruments=`
<div class="instruments">
  <div class="dash-top">
    <strong>AC <em>/</em> DASH <small>08.0</small></strong>
    <div class="switch">
      <button data-mode="telemetry" aria-pressed="true">Telemetry</button>
      <button data-mode="cockpit" aria-pressed="false">Cockpit</button>
    </div>
  </div>
  <div class="readings">
    <div class="digital">
      <div class="force">
        <svg viewBox="-65 -65 130 130" aria-label="G-force history, outer ring at two G" role="img">
          <g fill="none" stroke="#39414a"><circle r="55"/><circle r="27.5"/><path d="M0 -60V60M-60 0H60"/></g>
          <text x="43" y="-5" fill="#a9b1bb" font-size="11">2G</text>
          <path id="history" stroke="#608099" stroke-width="1.6" fill="#304960" fill-opacity=".42"/>
          <path id="trail" fill="none" stroke="#edcf60" stroke-width="2.6"/>
          <circle id="dot" r="4.6" fill="#ffe476"/>
        </svg>
        <b id="force"></b>
      </div>
      <div class="gear"><strong id="gear"></strong><span>Gear</span></div>
      <div class="speed">
        <div><strong id="speed"></strong> <span>km/h</span></div>
        <b id="clock"></b><div class="delta"><span>Δ vs B</span><b id="delta"></b></div>
      </div>
    </div>
    <svg class="cockpit" hidden viewBox="0 0 550 262" text-anchor="middle" font-weight="700" fill="white" role="img" aria-label="Speedometer, tachometer and timing gauges">
      <defs>
        <linearGradient id="metal" x2=".31" y2="1"><stop stop-color="#dedede"/><stop offset=".22" stop-color="#363639"/><stop offset=".57" stop-color="#151619"/><stop offset=".84" stop-color="#8b8c91"/><stop offset="1" stop-color="#38393b"/></linearGradient>
        <radialGradient id="dial"><stop stop-color="#101116"/><stop offset=".8" stop-color="#030305"/><stop offset="1" stop-color="#17171a"/></radialGradient>
      </defs>
      ${gauge('speed',98,139,94,300,6)}
      ${gauge('time',452,139,94,1.6,4)}
      ${gauge('rpm',275,132,123,9,9)}
    </svg>
  </div>
  <div class="rpm"><div id="revs"></div><span>RPM</span><b id="rpm"></b><span>9,000</span></div>
  <div class="steer"><i id="wheel"></i></div>
  <div class="forces small"><span>Lat <b id="lat"></b></span><span>Long <b id="lon"></b></span><span>Steer <b id="steer"></b></span></div>
  <div class="inputs small"><span>Inputs · 6 s</span><span>Throttle <b id="gas"></b></span><span>Brake <b id="brake"></b></span><span>Gear</span></div>
  <svg class="traces" viewBox="0 0 480 70" preserveAspectRatio="none" role="img" aria-label="Rolling six-second pedal and gear traces">
    <path id="gas-trace" stroke="#60f4ae"/><path id="brake-trace" stroke="#ff696e"/><path id="gear-trace" stroke="white" stroke-width="1.6"/>
  </svg>
</div>`

export function wireInstruments(root) {
  const byId=id=>root.getElementById(id)
  const write=(id,value)=>{const el=byId(id);if(el.textContent!==String(value))el.textContent=value}
  const path=(id,points)=>byId(id).setAttribute('d',points)
  const needle=(id,angle)=>byId(id+'-needle').setAttribute('transform','rotate('+angle+')')
  for(const button of root.querySelectorAll('[data-mode]')) button.onclick=()=>{
    for(const other of root.querySelectorAll('[data-mode]')) other.setAttribute('aria-pressed',String(other===button))
    const analog=button.dataset.mode==='cockpit'
    root.querySelector('.digital').hidden=analog
    root.querySelector('.cockpit').toggleAttribute('hidden',!analog)
  }
  const gPoint=r=>(-r.lat*27.5).toFixed(2)+' '+(r.lon*27.5).toFixed(2)
  const format=new Intl.NumberFormat('en-US',{maximumFractionDigits:0})
  return (f,run)=>{
    const value={gear:f.gear,speed:Math.round(f.v*3.6),clock:clock(f.t),delta:signed(f.delta),
        lat:signed(f.lat,2)+' G',lon:signed(f.lon,2)+' G',steer:Math.round(f.steer)+'°',
        gas:Math.round(f.gas*100)+'%',brake:Math.round(f.brake*100)+'%',
        rpm:format.format(f.rpm),force:Math.hypot(f.lat,f.lon).toFixed(2)+' G'}
    for(const id in value) write(id,value[id])
    for(const id of ['gear','speed','delta','time']) write('dial-'+id,byId(id==='time'?'clock':id).textContent)
    const tint=Math.abs(f.delta)<.0005?'#eceef4':f.delta<0?'#66ffc3':'#ff696c'
    byId('delta').style.color=tint
    byId('dial-delta').style.fill=tint
    needle('speed',f.v*3.6/300*260-130)
    needle('time',f.delta/.8*130)
    needle('rpm',f.rpm/9000*260-130)
    byId('revs').style.width=f.rpm/90+'%'
    byId('wheel').style.left=50-f.steer/120*100+'%'
    byId('dot').setAttribute('cx',-f.lat*27.5)
    byId('dot').setAttribute('cy',f.lon*27.5)
    const recent=run.frames.filter(r=>r.t<=f.t && r.t>=f.t-6)
    recent.push(f)
    path('history','M'+recent.map(gPoint).join('L'))
    path('trail','M'+recent.filter(r=>r.t>f.t-1.25).map(gPoint).join('L'))
    for(const k of ['gas','brake','gear']){
      let points=''
      for(const r of recent) {
        const x=(480+(r.t-f.t)*80).toFixed(1)
        const y=(65-60*r[k]/(k==='gear'?7:1)).toFixed(1)
        points+=!points?'M'+x+' '+y:k==='gear'?'H'+x+'V'+y:'L'+x+' '+y
      }
      path(k+'-trace',points)
    }
  }
}
