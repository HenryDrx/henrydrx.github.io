import * as T from './vendor/three.js'
import { colors, keys } from './replay.js'

// Deterministic ground cover. All geometry below uses the exported road stations.
function seed(n) {
  return () => ((n = Math.imul(n,1664525)+1013904223 >>> 0) / 4294967296)
}
function texture(size, draw, tile=true) {
  const c=document.createElement('canvas')
  c.width=c.height=size
  draw(c.getContext('2d'),size)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  if(tile) map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}
function surface(rgb, grain, grass=false) {
  const rand=seed(813)
  return texture(512,(ctx,n)=>{
    const pix=ctx.createImageData(n,n)
    for (let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const ripple=grass ? 6*Math.sin(x*.049+Math.cos(.0245*y)*2)+5*Math.cos(.0245*y+Math.sin(.0368*x)*3) : 0
      const intensity=(rand()-.5)*grain+ripple
      const index=(y*n+x)*4
      for(let k=0;k<3;k++) pix.data[index+k]=rgb[k]+intensity
      pix.data[index+3]=255
    }
    ctx.putImageData(pix,0,0)
    if(!grass) {
      for(let i=0;i<95;i++){
        ctx.fillStyle='rgba(10,12,16,'+rand()*.06+')'
        ctx.fillRect(n*rand(),0,1+rand()*4,n)
      }
    }
  })
}
function pineMap() {
  const rand=seed(572)
  return texture(512,(c,n)=>{
    c.fillStyle='#473925'
    c.fillRect(252,26,8,486)
    // Ragged fans of needles on a tapered evergreen silhouette.
    for(let i=0;i<140;i++) {
      const y=454-i*3.15, radius=(.12+rand()*.36)*y
      const dir=i%2?1:-1
      const brightness=24+rand()*21+(1-y/450)*9
      c.strokeStyle='hsl(91,27%,'+brightness+'%)'
      c.lineWidth=4
      for(let j=0;j<=36;j++){
        const r=j/36
        const x=256+dir*r*radius
        const h=y+radius*(.42*r-.26*r*r)
        c.beginPath()
        c.moveTo(x,h+4)
        c.lineTo(x+dir*(rand()*14), h-(1-r*.74)*(rand()*54+6))
        c.stroke()
      }
    }
  },false)
}
export function strip(rows, start, end, left, right, height, mat, repeat=1) {
  const pos=[], uv=[], idx=[]
  for (let i=start;i<=end;i++) {
    const {x,z,h}=rows[i]
    const n=(i-start)*2
    for(const offset of [left,right]) pos.push(x-Math.sin(h)*offset,height,-z-Math.cos(h)*offset)
    uv.push(0,i/repeat,1,i/repeat)
    if(i!==end) idx.push(n,n+2,n+1,n+1,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  mat.side=T.DoubleSide
  return new T.Mesh(g,mat)
}
const basic = color=>new T.MeshBasicMaterial({color})
const diffuse = (color,map=null)=>new T.MeshLambertMaterial({color,map})
function batch(parent, geo, mat, items) {
  const inst=new T.InstancedMesh(geo,mat,items.length)
  const temp=new T.Object3D()
  items.forEach(([x,y,z,yaw,width,height,depth,color],i)=>{
    temp.position.set(x,y,z)
    temp.rotation.y=yaw
    temp.scale.set(width,height,depth)
    temp.updateMatrix()
    inst.setMatrixAt(i,temp.matrix)
    if(color) inst.setColorAt(i,new T.Color(color))
  })
  parent.add(inst)
  return inst
}
export function landscape(scene,data) {
  const rand=seed(620)
  const road = data.road.map(([x,z,h])=>({x,z,h}))
  const {half,entry,exit,finish,apex}=data
  const extra=350
  const start=road[0], end=road.at(-1)
  for(let i=1;i<=extra;i++) {
    road.unshift({...start,x:-i})
    road.push({x:end.x+i*Math.cos(end.h),z:end.z+i*Math.sin(end.h),h:end.h})
  }
  function point(s,d) {
    const {x,z,h}=road[Math.round(s)+extra]
    return [x-d*Math.sin(h),-z-d*Math.cos(h),h]
  }
  const ribbon=(a,b,l,r,y,mat,repeat)=>scene.add(strip(road,a+extra,b+extra,l,r,y,mat,repeat))
  const full=(...params)=>ribbon(-extra,finish+extra,...params)
  const white=diffuse(0xfffdf4), red=diffuse(0xd62327)
  const grass=surface([112,140,74],68,true)
  const gravel=surface([195,181,149],93)
  const pavement=surface([68,71,74],47)
  full(-half,half,.015,diffuse(0xffffff,pavement),12)
  const curbMap=texture(128,(c,n)=>{
    c.fillStyle='#f6f4eb'
    c.fillRect(0,0,n,n)
    c.fillStyle='#de2826'
    c.fillRect(0,0,n,n/2)
    for(let k=0;k<n;k+=8) {
      c.fillStyle='#0003'
      c.fillRect(0,k,n,1)
    }
  })
  const curbs=diffuse(0xffffff,curbMap)
  const curb=(from,to,side)=>ribbon(from,to,side*half,side*(half+1.2),.052,curbs,5)
  curb(entry-88,entry+29,-1)
  curb(apex-50,apex+49,1)
  curb(exit-30,exit+70,-1)
  const rail=diffuse(0xb8bec4), dark=diffuse(0x474b48)
  const posts=[], painted=[], cube=new T.BoxGeometry()
  for(const side of [-1,1]){
    full((half-.23)*side,(half-.04)*side,.044,white)
    full(side*half,side*(half+.46),.005,dark)
    const d=side<0?-19:11
    for(const y of [.42,.72,1.02]) {
      // Steel faces and top flanges on the two Armco barriers.
      const face=strip(road,0,road.length-1,d,d,y,rail)
      const pos=face.geometry.attributes.position
      for(let j=0;j<pos.count;j+=2) pos.setY(j,y-.28)
      face.geometry.computeVertexNormals()
      scene.add(face)
      full(d-side*.14,d+side*.08,y+.01,white)
    }
    full(d,d+1.2,.012,new T.MeshBasicMaterial({color:0x121e14,transparent:true,opacity:.3}))
    for(let s=-extra;s<=finish+extra;s+=4) {
      const [x,z,a]=point(s,d+side*.13)
      posts.push([x,.57,z,a,.15,1.14,.22])
      if(s%20===0) {
        const [u,v]=point(s,d-side*.15)
        painted.push([u,.74,v,a,.4,.56,.04])
      }
    }
  }
  batch(scene,cube,dark,posts)
  batch(scene,cube,red,painted)
  ribbon(entry+29,exit+22,-17.9,-8.5,.009,diffuse(0xffffff,gravel),10)
  const grid=texture(128,(c,n)=>{
    c.fillStyle='#f9f8ef'
    c.fillRect(0,0,n,n)
    c.fillStyle='#161a1b'
    for(let i=0;i<24;i++) c.fillRect(i*n/24,(i%2)*n/2,n/24,n/2)
  })
  ribbon(finish-1,finish,-half,half,.05,diffuse(0xffffff,grid))
  ribbon(0,1,-half,half,.047,white)
  // Painted start boxes and braking boards.
  for(let i=0;i<4;i++) {
    const s=5+i*9,d=i%2?-3:3
    ribbon(s,s+1,d-1.4,d+1.4,.042,white)
  }
  for(const s of [entry-150,entry-100,entry-50]) {
    const sign=texture(128,(ctx,n)=>{
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,n,n)
      ctx.fillStyle='#16191c'
      ctx.textAlign='center'
      ctx.font='bold 67px sans-serif'
      ctx.fillText(entry-s,64,89)
    },false)
    const board=new T.Mesh(new T.BoxGeometry(.16,1.3,2.2),diffuse(0xffffff,sign))
    board.position.set(s,.91,8.9)
    scene.add(board)
  }

  // Hills begin outside the rails. A coarse distance field also excludes trees.
  function distance(x,z) {
    let min=Infinity
    for(let i=0;i<road.length;i+=4) {
      const p=road[i]
      min=Math.min(min,(p.x-x)**2+(p.z+z)**2)
    }
    return Math.sqrt(min)
  }
  const groundY=(x,z,d)=>Math.min(1,Math.max(0,d-26)/65)**2 *
    (18+10*Math.sin(x*.027+z*.021)+6*Math.cos(z*.045))-.08
  const terrain=new T.PlaneGeometry(1520,1520,198,198)
  terrain.rotateX(-Math.PI/2)
  terrain.translate(147,0,-96)
  const pos=terrain.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    pos.setY(i,groundY(x,z,distance(x,z)))
  }
  terrain.computeVertexNormals()
  grass.repeat.set(53,53)
  const ground=new T.Mesh(terrain,diffuse(0xffffff,grass))
  scene.add(ground)
  const trees=[], crowns=[], shadows=[]
  const shades=[0xcadaaa,0xa7be92,0x8eae8e,0x7ca695,0xb6bd77,0x618974]
  for(let i=0;i<7600;i++){
    const x=rand()*790-240,z=rand()*790-500
    const d=distance(x,z)
    if(d < 24 || d<38 && rand()<.31) continue
    const y=groundY(x,z,d)
    const height=(d>46 ? 10 : 5)+rand()*12
    const w=height*(.58+rand()*.35)
    const angle=rand()*Math.PI
    const color=shades[Math.floor(rand()*shades.length)]
    for(const a of [angle,angle+Math.PI/2]) trees.push([x,y+height*.46,z,a,w,height,1,color])
    if(d<96) crowns.push([x,y+height*.39,z,angle,w*.94,1,w*.94,color])
    if(d<49) shadows.push([x+height*.21,y+.1,z-height*.2,.75,w*1.8,1,w])
  }
  const foliage=diffuse(0xffffff,pineMap())
  foliage.alphaTest=.46
  foliage.side=T.DoubleSide
  batch(scene,new T.PlaneGeometry(),foliage,trees)
  // Canopies prevent edge-on crossed foliage from disappearing overhead.
  const canopy=texture(96,c=>{
    c.translate(48,48)
    for(let i=0;i<94;i++){
      const r=15+28*rand()
      c.rotate(2.4)
      c.fillStyle='hsl(92,29%,'+(22+rand()*14)+'%)'
      c.beginPath()
      c.moveTo(0,7)
      c.lineTo(r,0)
      c.lineTo(0,-6)
      c.fill()
    }
  },false)
  const crownMaterial=diffuse(0xffffff,canopy)
  crownMaterial.alphaTest=.5
  batch(scene,new T.PlaneGeometry().rotateX(-Math.PI/2),crownMaterial,crowns)
  const soft=texture(64,(c,n)=>{
    const grad=c.createRadialGradient(32,32,1,32,32,32)
    grad.addColorStop(0,'#08170fe6')
    grad.addColorStop(1,'#08170f00')
    c.fillStyle=grad
    c.fillRect(0,0,n,n)
  },false)
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2)
  batch(scene,plane,new T.MeshBasicMaterial({map:soft,transparent:true,opacity:.68,depthWrite:false}),shadows)
  const contact=texture(128,c=>{
    c.fillStyle='#05080eea'
    c.filter='blur(6px)'
    c.fillRect(19,22,90,84)
  },false)
  const shadow=new T.Mesh(plane,new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}))
  shadow.scale.set(6.6,1,3.1)
  shadow.renderOrder=5
  scene.add(shadow)
  return shadow
}

export function trajectories(scene,data) {
  const paths={}
  const preview=basic(0xffffff)
  preview.transparent=true
  preview.depthWrite=false
  preview.opacity=.33
  const live=basic(0xffffff)
  live.transparent=true
  for(const id of keys){
    const rows=data.runs[id].aligned
    const layer=(width,mat,y)=>strip(rows,0,rows.length-1,-width,width,y,mat)
    const hint=layer(.26,preview,.08)
    const trace=layer(.52,live,.113)
    const all=layer(.46,basic(colors[id]),.087)
    // Gaps reveal coincident paths without offsetting any positions.
    const idx=[]
    for(let i=0;i<rows.length-1;i++){
      if(id==='B' || (id==='A' ? i%8<4 : i%8>=5)) {
        idx.push(...all.geometry.index.array.slice(i*6,i*6+6))
      }
    }
    all.geometry.setIndex(idx)
    if(id!=='B') all.position.y=.012
    const row=rows[Math.round(data.runs[id].stats.onset)]
    const stripe=new T.Mesh(new T.BoxGeometry(.74,.04,4.9),basic(colors[id]))
    stripe.position.set(row.x,.098,-row.z)
    stripe.rotation.y=row.h
    scene.add(hint,trace,all,stripe)
    paths[id]={hint,trace,all,stripe}
  }
  return (f,player)=>{
    live.color.set(colors[player.id])
    preview.color.copy(live.color)
    live.opacity=player.compare ? .55 : 1
    for(const id of keys) {
      const {hint,trace,all,stripe}=paths[id]
      hint.visible=id===player.id && !player.compare
      trace.visible=id===player.id

      all.visible=player.compare
      stripe.visible=player.compare || id===player.id
      if(trace.visible) trace.geometry.setDrawRange(0,6*Math.floor(f.s))
    }
  }
}
