import { keys, colors, labels, signed } from './replay.js'

const metrics={
  speed:['Speed','km/h',r=>3.6*r.v],
  brake:['Brake','%',r=>r.brake*100],
  gas:['Throttle','%',r=>r.gas*100],
  steer:['Steering','°',r=>r.steer],
  delta:['Delta vs B','s',r=>r.delta]
}
const columns=[
  ['Time','time',3],['Δ vs B','delta',3],['Entry','entry',0],['Min','minimum',0],['Exit','exit',0],['Finish','finishSpeed',0]
]
const details = data => [
  ['Corner time','cornerTime',3,'s',`This counts only the turn, from ${data.entry} m to ${data.exit} m.`],
  ['Time to exit','toExit',3,'s','This includes the approach and shows who reached the straight first.'],
  ['First full throttle','fullThrottle',1,'m','A shorter distance means the driver returned to full power sooner.'],
  ['Exit speed','exit',1,'km/h','This is the car’s speed as it enters the straight.'],
  ['Straight time','straightTime',3,'s',`This measures how fast each car covered the final ${data.finish-data.exit} metres.`]
]

export function coaching(data) {
  const stats=k=>data.runs[k].stats
  const winner=data.ranking[0]
  if(!winner) return 'Every attempt went off track. Only valid attempts count.'
  const best=stats(winner), lead=data.exitLeader, rival=stats(lead)
  const second=data.ranking[1]
  const insights=keys.filter(k=>!stats(k).valid).map(k=>k+' ran outside the road and is excluded.')
  if(data.cornerLeader===lead && lead!==winner && data.pass){
    if(best.onset>rival.onset && best.minimum<rival.minimum && best.fullThrottle<rival.fullThrottle && best.exit>rival.exit){
      insights.push(`${lead} carried more speed through the tightest part of the turn. ${winner} braked later and slowed down more, which let the driver get back to full power sooner.`)
      insights.push(`${winner} left the turn ${Math.round(best.exit-rival.exit)} km/h faster. The long straight gave ${winner} room to pass ${lead} and win by ${(stats(second).time-best.time).toFixed(2)} seconds.`)
    } else {
      insights.push(`${lead} reached the end of the turn first. ${winner} caught up on the straight and finished ${(stats(second).time-best.time).toFixed(2)} seconds ahead of ${second}.`)
    }
  } else {
    insights.push(`${data.cornerLeader} was quickest through the bend. ${data.straightLeader} covered the straight fastest. ${winner} had the lowest total time.`)
  }
  return insights.join(' ')
}

function checkpoints(data,letter){
  const {runs,ranking,exit,finish,pass}=data
  if(ranking.length<2)return ''
  function gate(title,station) {
    const arrivals=ranking.map(k=>({k,t:runs[k].aligned[station].t})).sort((a,b)=>a.t-b.t)
    const [first,second]=arrivals
    return `<button data-station="${station}" style="--point:${colors[first.k]}"><span>${title}</span><strong>${letter(first.k)} ${station===finish?'wins':'leads'} by ${(second.t-first.t).toFixed(3)} s</strong></button>`
  }
  return `<div class="gates" role="group" aria-label="Jump to a point in the replay">
    ${gate('End of turn',exit)}
    ${pass ? `<button data-station="${Math.round(pass)}"><span>${Math.round(pass-exit)} m down the straight</span><strong>${letter(ranking[0])} passes ${letter(data.exitLeader)}</strong></button>`:''}
    ${gate('Finish line',finish)}
  </div>`
}

function resultTable(data,letter){
  const cell=(k,field,leader)=>{
    const stats=data.runs[k].stats
    const time=stats.valid?stats[field].toFixed(2)+' s':'Invalid'
    return k===leader?`<td style="color:${colors[k]}"><strong><span aria-hidden="true">✓</span><span class="sr-only">Fastest </span>${time}</strong></td>`:`<td>${time}</td>`
  }
  return `<table class="times" aria-label="Elapsed time for each braking strategy">
    <thead><tr><th scope="col">Braking</th><th scope="col">Whole run</th><th scope="col">Turn only</th></tr></thead>
    <tbody>${keys.map(k=>`<tr><th scope="row">${letter(k)} ${labels[k]}</th>${cell(k,'time',data.ranking[0])}${cell(k,'cornerTime',data.cornerLeader)}</tr>`).join('')}</tbody>
  </table>`
}

export function analysis(root,data,seek) {
  const el=root.querySelector('.analysis')
  const winner=data.ranking[0], ref=data.runs.B.stats.time
  const headings=items=>items.map(([label])=>'<th scope="col">'+label+'</th>').join('')
  const letter=k=>'<b style="color:'+colors[k]+'">'+k+'</b>'
  const verdict=!winner?'No valid runs':winner===data.cornerLeader?
    letter(winner)+' wins both the turn and the whole run.':
    letter(winner)+' wins overall.<br>'+letter(data.cornerLeader)+' is fastest through the turn.'
  el.innerHTML=`
   <div class="result-layout"><div class="story">
    <div>
     <h3 id="verdict" tabindex="-1">${verdict}</h3>
     <p>${coaching(data)}</p>
    </div>
    ${resultTable(data,letter)}
   </div>
   <p class="jump-caption">Select a checkpoint to see it in the replay.</p>
   ${checkpoints(data,letter)}</div>`
  const advanced=root.querySelector('.advanced')
  advanced.innerHTML=`
  <div class="data-layout">
   <div class="data-heading">
     <h3>Detailed comparison</h3>
     <div class="data-switch switch">
       <button aria-pressed="true" data-part="chart">Telemetry</button>
       <button aria-pressed="false" data-part="metrics">Five metrics</button>
     </div>
   </div>
   <div class="data-split">
   <div class="comparison">
    <div>
     <table><thead><tr><th>Run</th>${headings(columns)}</tr></thead>
     <tbody>${keys.map(k=>{
       const s=data.runs[k].stats
       return '<tr data-row="'+k+'"><th scope="row">'+letter(k)+'</th>'+
        columns.map(([,key,n])=>'<td>'+(key==='delta'?signed(s.time-ref):key==='time'&&!s.valid?'Invalid':s[key].toFixed(n))+'</td>').join('')+'</tr>'
     }).join('')}</tbody></table>
     <p class="caption">Times in seconds · Speeds in km/h<br>Δ vs B shows the time gap to B. A negative number means a faster run.</p>
    </div>
    <div>
     <div class="plot-head">
       <select id="metric" aria-label="Comparison metric">${Object.entries(metrics).map(([k,[label,unit]])=>'<option value="'+k+'">'+label+' ('+unit+')</option>').join('')}</select>
       <div class="legend">${keys.map(k=>'<span style="color:'+colors[k]+'">'+k+'</span>').join('')}</div>
     </div>
     <div class="plot"><canvas aria-label="Telemetry by distance along the track"></canvas>
       <input id="station" type="range" min="0" max="${data.finish}" step="1" aria-label="Seek by track distance"></div>
     <div class="caption" id="values"></div>
    </div>
   </div>
    <div class="metrics"><table class="measurements"><thead><tr><th>Metric</th>${headings(keys.map(k=>[letter(k)]))}</tr></thead>
     <tbody>${details(data).map(([title,key,digits,unit,description])=>'<tr><th scope="row">'+title+' ('+unit+')<span class="description">'+description+'</span></th>'+keys.map(k=>'<td>'+data.runs[k].stats[key].toFixed(digits)+'</td>').join('')+'</tr>').join('')}</tbody></table>
     <p class="caption">All distances are measured from the start line.</p>
    </div>
   </div></div>`
  const gates=el.querySelectorAll('[data-station]')
  for(const btn of gates)btn.onclick=()=>seek(+btn.dataset.station,true)
  const select=advanced.querySelector('select')
  const canvas=advanced.querySelector('canvas')
  const station=advanced.querySelector('#station')
  const values=advanced.querySelector('#values')
  const ctx=canvas.getContext('2d')
  const rows=keys.map(k=>advanced.querySelector('[data-row="'+k+'"]'))
  let s=-1, id='A', lastWidth=0
  function paint() {
    if(advanced.hidden) return
    const w=canvas.clientWidth, h=canvas.clientHeight
    lastWidth=w
    if(!w) return
    const [,,read]=metrics[select.value]
    if(canvas.width!==w*2 || canvas.height!==h*2){
      canvas.width=w*2
      canvas.height=h*2
      ctx.scale(2,2)
    }
    ctx.clearRect(0,0,w,h)
    const domain=keys.flatMap(k=>data.runs[k].aligned.map(read))
    const low=Math.min(...domain), high=Math.max(...domain)
    const x=m=>m/data.finish*w
    const y=v=>4+(h-26)*(high-v)/(high-low||1)
    ctx.fillStyle='#ffffff0b'
    ctx.fillRect(x(data.entry),0,x(data.exit-data.entry),h-16)
    ctx.font='12px system-ui'
    ctx.textAlign='center'
    for(const [m,name] of [[data.entry,'Entry'],[data.apex,'Mid'],[data.exit,'Exit']]) {
      ctx.fillStyle='#444954'
      ctx.fillRect(x(m),0,1,h-17)
      ctx.fillStyle='#b8bfcc'
      ctx.fillText(name,x(m),h-2)
    }
    for(const k of ['B','A','C']){
      ctx.strokeStyle=colors[k]
      ctx.lineWidth=k===id?2.7:1.7
      ctx.setLineDash(k==='A'?[5,4]:k==='B'?[]:[2,3])
      ctx.beginPath()
      for(const row of data.runs[k].aligned) ctx.lineTo(x(row.s),y(read(row)))
      ctx.stroke()
    }
    if(data.pass){
      ctx.fillStyle='#f3d25d'
      ctx.fillRect(x(data.pass),0,1,h-17)
      ctx.fillText('Pass',x(data.pass),h-2)
    }
    ctx.fillStyle='white'
    ctx.fillRect(Math.min(w-1,x(s)),0,1,h-17)
  }
  function readings() {
    const [,unit,read]=metrics[select.value]
    values.innerHTML=s+' m '+keys.map(k=>letter(k)+' '+read(data.runs[k].aligned[s]).toFixed(unit==='s'?3:0)).join(' ')+' '+unit
    station.setAttribute('aria-valuetext',values.textContent)
  }
  select.onchange=()=>{readings();paint()}
  const parts=advanced.querySelectorAll('[data-part]')
  for(const button of parts) button.onclick=()=>{
    for(const part of parts) part.setAttribute('aria-pressed',String(button===part))
    advanced.classList.toggle('show-metrics',button.dataset.part==='metrics')
    paint()
  }
  station.oninput=()=>seek(+station.value)
  return (frame,player)=>{
    if(el.hidden && advanced.hidden) return
    const next=Math.round(frame.s)
    if(next===s && id===player.id && (advanced.hidden || (lastWidth===canvas.clientWidth && canvas.height===canvas.clientHeight*2))) return
    s=next
    id=player.id
    station.value=s
    readings()
    for(const btn of gates)btn.classList.toggle('current',s===+btn.dataset.station)
    rows.forEach((row,i)=>row.classList.toggle('selected',keys[i]===id))
    paint()
  }
}
