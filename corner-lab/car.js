import * as T from './vendor/three.js'
import { GLTFLoader } from './vendor/GLTFLoader.js'
import { MeshoptDecoder } from './vendor/meshopt_decoder.js'

// A small, locally generated reflection map. The lighting and horizon move
// across the clear coat as the car turns without a second scene render.
function reflections(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const ctx=canvas.getContext('2d')
  const sky=ctx.createLinearGradient(0,0,0,256)
  for(const [stop,color] of [[0,'#a7cbf0'],[.31,'#dce9f4'],[.44,'#ffffff'],
    [.49,'#738072'],[.51,'#353c36'],[.535,'#aaa9a2'],[.55,'#45464b'],[1,'#252427']]){
    sky.addColorStop(stop,color)
  }
  ctx.fillStyle=sky
  ctx.fillRect(0,0,512,256)
  // Soft treeline in the distance, kept low-frequency at replay scale.
  for(let x=0;x<512;x++){
    const h=13+7*Math.cos(.11*x)+4*Math.sin(.274*x)+3*Math.cos(.47*x)
    ctx.fillStyle='#242c27'
    ctx.fillRect(x,130-h,1,h)
  }
  for(const x of [28,209,347]){
    ctx.fillStyle='#626e81'
    ctx.fillRect(x,72,68,9)
    ctx.fillStyle='#ffffff'
    ctx.fillRect(x,81,68,15)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.mapping=T.EquirectangularReflectionMapping
  return map
}

// Ferrari 458 Italia by vicent091036, via the Three.js examples, CC BY 4.0.
// The GLB retains the original body, glazing, lights and wheel pivots.
export async function makeCar(url){
  const response=await fetch(url)
  if(!response.ok) throw Error('Could not load the Corner Lab car')
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const {scene:model}=await loader.parseAsync(await response.arrayBuffer(),'')
  const car=new T.Group()
  model.rotation.y=-Math.PI/2 // glTF nose points down -Z. Replay forward is +X.
  car.add(model)
  const envMap=reflections()
  const finish=(color,metalness,roughness,options={})=>new T.MeshStandardMaterial({
    color,metalness,roughness,side:T.DoubleSide,envMap,envMapIntensity:1.15,...options
  })
  const paint=new T.MeshPhysicalMaterial({
    side:T.DoubleSide,color:0xc20608,metalness:.43,roughness:.19,clearcoat:.73,clearcoatRoughness:.073,
    envMap,envMapIntensity:.82
  })
  const glass=finish(0x18212c,.24,.11,{transparent:true,opacity:.7,depthWrite:false,side:T.DoubleSide})
  const chrome=finish(0xe5e5ea,.96,.18)
  const alloy=finish(0xe8e6e1,.52,.24)
  const brakes=finish(0x9a0710,.24,.24,{emissive:0xff0811})
  const rubber=finish(0x101114,0,.87)
  const dark=finish(0x13151a,.15,.54)
  const carbon=finish(0x242630,.51,.45)
  const yellow=finish(0xffbd0c,.35,.31)
  const light=finish(0xeaf6ff,.37,.17,{emissive:0xcce2f4,emissiveIntensity:.53})
  const surfaces={
    body:paint,glass,chrome,metal:alloy,lights:light,leds:light,brakes,lights_red:brakes,
    yellow_trim:yellow,centre:yellow,grills:rubber,tire:rubber,brake:carbon,
    wheel:carbon,rim:alloy,nuts:chrome,carbon_fibre_trim:carbon,plastic_gray:dark
  }
  const originals=new Set()
  model.traverse(part=>{
    if(!part.isMesh)return
    originals.add(part.material)
    const key=part.name.replace(/_[0-9]+$/,'').replace(/^rim_[fr][lr]$/,'rim')
    part.material=surfaces[key]||dark
  })
  originals.forEach(m=>m.dispose())
  const wheels=['fl','fr','rl','rr'].map(id=>{
    const hub=model.getObjectByName('wheel_'+id)
    hub.rotation.reorder('YXZ')
    return {hub,front:id[0]==='f',initial:hub.rotation.x}
  })
  return {car,dispose:()=>envMap.dispose(),update(f){
    car.position.set(f.x,.017,-f.z)
    car.rotation.y=f.h
    brakes.emissiveIntensity=f.brake>.005 ? 1.9 : .12
    for(const {hub,front,initial} of wheels){
      if(front)hub.rotation.y=f.lock
      hub.rotation.x=initial-f.length/.358
    }
  }}
}
