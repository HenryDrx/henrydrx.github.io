// A lightweight distance-accurate view for devices without a 3D context.
import { colors, keys, sample } from './replay.js'
export function createMap(box, data) {
  const canvas = document.createElement('canvas')
  box.replaceChildren(canvas)
  const ctx = canvas.getContext('2d')
  const project = ({x,z}) => [z,x]
  const track = data.road.map(([x,z]) => ({x,z}))
  function draw(f, player) {
    canvas.width = box.clientWidth * 1.5
    canvas.height = box.clientHeight * 1.5
    const w = canvas.width, h = canvas.height
    const scale = Math.min(w/490,h/396)
    ctx.fillStyle = '#182820'
    ctx.fillRect(0,0,w,h)
    ctx.translate(w/2-205*scale,h/2-139*scale)
    ctx.scale(scale,scale)
    function stroke(rows,color,size,dash=[]) {
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.setLineDash(dash)
      ctx.beginPath()
      for (const row of rows) ctx.lineTo(...project(row))
      ctx.stroke()
    }
    stroke(track,'#394f3c',37)
    stroke(track,'#949996',22)
    stroke(track,'#28372e',21)
    stroke(track,'#ddd',14)
    stroke(track,'#d54a40',14,[4,4])
    stroke(track,'#35393e',12)
    for (const id of player.compare ? keys : [player.id]) {
      const {frames, stats} = data.runs[id]
      stroke(frames,colors[id]+(player.compare?'ff':'77'),1.7,id==='A'?[4,3]:id==='C'?[2,2]:[])
      const [x,y] = project(sample(frames, stats.onset,'s'))
      ctx.fillStyle=colors[id]
      ctx.fillRect(x-2,y-2,4,4)
      ctx.font='bold 12px monospace'
      ctx.fillText(id,x+({A:12,B:12,C:29}[id]),y+4)
    }
    stroke([...player.run.frames.filter(r=>r.t<f.t),f],colors[player.id],2.3)
    ctx.translate(...project(f))
    ctx.rotate(Math.PI/2-f.h)
    // Keep the miniature car readable when the whole course fits a phone.
    const size=Math.max(1,1.9/scale)
    ctx.scale(size,size)
    ctx.fillStyle='#f64840'
    ctx.beginPath()
    ctx.roundRect(-6,-2.8,12,5.6,1.6)
    ctx.fill()
    ctx.fillStyle='#17212e'
    ctx.beginPath()
    ctx.roundRect(-2.7,-2.1,5.5,4.2,1.35)
    ctx.fill()
    ctx.fillStyle=f.brake?'#ff4148':colors[player.id]
    ctx.fillRect(-6,-2,1.1,4)
  }
  return {draw, dispose(){canvas.remove()}}
}
