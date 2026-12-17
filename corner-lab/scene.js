import * as T from './vendor/three.js'
import { OrbitControls } from './vendor/OrbitControls.js'
import { makeCar } from './car.js'
import { landscape, trajectories } from './environment.js'
import { keys, colors, sample } from './replay.js'

const up=new T.Vector3(0,1,0)
const point=({x,z},y=0)=>new T.Vector3(x,y,-z)
const circuitCenter=new T.Vector3(89,0,-195)
const direction=(angle,pitch)=>new T.Vector3(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch))

export async function createScene(box, data, request, fallback, carUrl) {
  const vehicle=await makeCar(carUrl)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false})
  const canvas=renderer.domElement
  const scene=new T.Scene()
  scene.background=new T.Color(0xc9e0ec)
  scene.fog=new T.FogExp2(0xc8d8dd,.00082)
  const camera=new T.PerspectiveCamera(36,1,.25,1500)
  const sky=new T.HemisphereLight(0xf1f7ff,0xc2bd94,1.83)
  const sun=new T.DirectionalLight(0xfff3dc,2.16)
  sun.position.set(-50,85,42)
  scene.add(sky,sun)
  const shadow=landscape(scene,data)
  const trace=trajectories(scene,data)
  scene.add(vehicle.car)
  const controls=new OrbitControls(camera,canvas)
  // Apply each gesture once. Inertia used to keep turning after release.
  controls.enableDamping=false
  controls.enablePan=false
  controls.minPolarAngle=.003
  controls.maxPolarAngle=1.48
  controls.addEventListener('change',request)
  controls.addEventListener('start',request)
  // Scroll normally until the visitor explicitly engages the camera.
  controls.enableZoom=false
  canvas.style.touchAction='pan-y'
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','3D circuit. Drag to rotate and tilt. Click then scroll to zoom. Arrow keys rotate, plus and minus zoom, and double-click resets the view.')
  canvas.addEventListener('focus',()=>controls.enableZoom=true)
  canvas.addEventListener('blur',()=>controls.enableZoom=false)
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse') canvas.focus({preventScroll:true})
    controls.enableZoom=true
  },true)
  canvas.addEventListener('pointerleave',()=>{if(!canvas.matches(':focus'))controls.enableZoom=false})
  canvas.ondblclick=()=>preset(mode)
  canvas.addEventListener('webglcontextlost',fallback)
  let mode='overview', width=0, height=0, reset=true, previousHeading=0
  const marks={}
  // Adapt only after sustained slow rendering during active playback.
  let windowStart=0, count=0, degraded=false
  function monitor(playing) {
    if(!playing) {windowStart=0;count=0;return}
    const now=performance.now()
    if(!windowStart || now-windowStart>4000) {windowStart=now;count=0}
    count++
    if(now-windowStart<2100 || document.hidden) return
    const fps=count*1000/(now-windowStart)
    if(fps<22 && !degraded) {
      degraded=true
      renderer.setPixelRatio(.85)
    } else if(fps<12 && degraded) fallback()
    count=0
    windowStart=now
  }
  let locator

  for(const id of [...keys,'apex','pass','car']) {
    const el=document.createElement('span')
    el.className='mark '+id
    if(colors[id]) el.style.setProperty('--line-color',colors[id])
    marks[id]=el
  }
  box.replaceChildren(canvas,...Object.values(marks))
  function place(id,pos,text,visible=true) {
    const el=marks[id]
    pos.project(camera)
    const left=(pos.x+1)*width/2, top=(1-pos.y)*height/2
    const car=id==='car'
    const wide=mode==='circuit'
    const margin=car?Math.min(43,width*.12):id==='pass'||id==='apex'?54:24
    // Leave the car and the inset map clear, even while orbiting.
    const sideLabel=wide && (id==='C' || id==='B') && el.classList.contains('small')
    const collision=!car && locator && Math.abs(left-locator.x)<locator.radius+margin &&
      top>locator.y-locator.radius && top<locator.y+(wide ? (sideLabel?27:63) : locator.radius+48)
    const overMap=!wide && left<128+margin && top>height-134
    const lip=left<(width>500?310:244)?96:55
    el.hidden=!visible || collision || overMap || pos.z>1 || pos.z<0 || left<margin || left>width-margin ||
      top<lip || top>height-35 || (left>width-55-margin && top<174)
    if(car) {
      const radius=wide ? 54 : height*4/controls.getDistance()
      locator=wide && el.hidden ? null : {x:left,y:top,radius}
    }
    if(!el.hidden){
      const x=left.toFixed(1)+'px', y=top.toFixed(1)+'px'
      if(el.style.left!==x) el.style.left=x
      if(el.style.top!==y) el.style.top=y
      if(el.textContent!==text) el.textContent=text
    }
  }
  function fit(dir,middle) {
    // Solve each projected station against the padded camera frustum.
    const right=new T.Vector3().crossVectors(up,dir).normalize()
    const vertical=new T.Vector3().crossVectors(dir,right)
    const scale=Math.tan(camera.fov*Math.PI/360)
    const horizontal=scale*camera.aspect*Math.min(.87,1-88/width)
    const upright=scale*Math.min(.82,1-168/height)
    let dist=0
    for(const [x,z] of data.road){
      const p=new T.Vector3(x,0,-z).sub(middle)
      dist=Math.max(dist,p.dot(dir)+Math.max(
        Math.abs(p.dot(right))/horizontal,Math.abs(p.dot(vertical))/upright))
    }
    return dist
  }
  function preset(name) {
    mode=name
    box.classList.toggle('circuit',mode==='circuit')
    reset=true
    request()
  }
  function zoom(factor) {
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
    request()
  }
  canvas.onkeydown=e=>{
    const offset=camera.position.clone().sub(controls.target)
    if(['+','=','-'].includes(e.key)) zoom(e.key==='-'?1.24:.8)
    else if(e.key.startsWith('Arrow')){
      const a=new T.Spherical().setFromVector3(offset)
      if(e.key==='ArrowDown') a.phi+=.1
      if(e.key==='ArrowUp') a.phi-=.1
      if(e.key==='ArrowLeft') a.theta-=.12
      if(e.key==='ArrowRight') a.theta+=.12
      camera.position.setFromSpherical(a).add(controls.target)
      controls.update()
    } else return
    e.preventDefault()
  }
  function draw(f,player) {
    if(width!==box.clientWidth||height!==box.clientHeight) {
      width=box.clientWidth
      height=box.clientHeight
      if(!width||!height) return
      renderer.setPixelRatio(degraded ? .85 : Math.min(devicePixelRatio,width<500?1.45:1.75))
      renderer.setSize(width,height,false)
      camera.aspect=width/height
      camera.updateProjectionMatrix()
      // OrbitControls measures speed in revolutions per canvas height.
      // A 100 px drag turns about 28 degrees, even on a small screen.
      controls.rotateSpeed=Math.min(.42,height/1280)
      reset=true
    }
    const wide=mode==='circuit', top=mode==='top', chase=mode==='chase'
    const near=mode==='trackside'||chase
    const pivot=wide ? circuitCenter : point(f,chase ? .45 : .60)
    if(reset) {
      // Leave space for the road ahead without moving the orbit pivot off the car.
      camera.clearViewOffset()
      if(mode==='overview') camera.setViewOffset(width,height,0,-height*.105,width,height)
      if(wide) camera.setViewOffset(width,height,0,-32,width,height)
      camera.near=wide ? 3 : .18
      camera.updateProjectionMatrix()
      const halfFov=Math.atan(camera.aspect*Math.tan(camera.fov*Math.PI/360))
      const fitCar=2.5/Math.sin(halfFov)
      const [angle,pitch,dist]={
        circuit:[1.86,1.565],
        top:[.36,1.565,46],
        overview:[f.h-.97,.64,23],
        trackside:[f.h+.69,.21,Math.max(fitCar*1.06,5.55)],
        chase:[f.h-1.80,.245,Math.max(fitCar+.6,8.15)]
      }[mode]
      const dir=direction(angle,pitch)
      const distance=wide ? fit(dir,pivot) : dist
      controls.minDistance=wide ? 120 : Math.max(4.5,fitCar*.78)
      controls.maxDistance=wide ? distance*1.36 : 125
      controls.maxPolarAngle=wide ? 1.10 : near ? 1.48 : 1.25
      controls.target.copy(pivot)
      camera.position.copy(pivot).addScaledVector(dir,distance)
      reset=false
    } else if(!wide) {
      // Top keeps a fixed compass heading. Other views turn with the driver.
      camera.position.sub(controls.target)
      if(!top) camera.position.applyAxisAngle(up,f.h-previousHeading)
      camera.position.add(pivot)
      controls.target.copy(pivot)
    }
    previousHeading=f.h
    const moving=controls.update()
    // Only the full circuit replaces the car with a speed marker.
    vehicle.car.visible=!wide
    if(vehicle.car.visible) vehicle.update(f)
    shadow.position.set(f.x+.04,.128,-f.z-.05)
    shadow.rotation.y=f.h
    trace(f,player)
    scene.fog.density=near ? .0013 : .00045
    renderer.render(scene,camera)
    const tint=colors[player.id]
    if(marks.car.style.getPropertyValue('--line-color')!==tint) marks.car.style.setProperty('--line-color',tint)
    place('car',point(f,1.2),player.id+'  '+Math.round(f.v*3.6)+' km/h',wide)
    const apex=Math.round(player.run.stats.apexPosition)
    const [x,z]=data.road[apex]
    place('apex',point({x,z}),'Inside of turn',!near && Math.abs(f.s-apex)>(wide?31:6))
    if(data.pass && player.compare){
      const [px,pz]=data.road[Math.round(data.pass)]
      place('pass',point({x:px,z:pz}),'Lead change',!near && (wide || Math.abs(f.s-data.pass)>6))
    }else marks.pass.hidden=true
    for(const id of keys){
      const {stats,frames}=data.runs[id]
      const row=sample(frames,stats.onset,'s')
      const visible=player.compare || id===player.id
      const brake=point(row)
      marks[id].classList.toggle('small',player.compare)
      place(id,brake,player.compare ? id : 'Brake',!near && visible && Math.abs(f.s-row.s)>(wide?24:6))
    }
    monitor(player.playing)
    return moving
  }
  return {draw,preset,zoom,dispose(){
    canvas.removeEventListener('webglcontextlost',fallback)
    controls.dispose()
    const collected=new Set()
    scene.traverse(o=>{
      if(o.isInstancedMesh) o.dispose()
      for(const thing of [o.geometry,o.material,o.material?.map]) if(thing) collected.add(thing)
    })
    collected.forEach(t=>t.dispose())
    vehicle.dispose()
    renderer.dispose()
    box.replaceChildren()
  }}
}
