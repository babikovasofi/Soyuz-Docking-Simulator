import {text} from './locale.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Обе рукоятки используют одну сцену. В неподвижном положении перерисовка не нужна.
export function makeGrips(sticks:HTMLElement[]){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(512,512)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1.32,1.32,1.32,-1.32,.1,12)
  camera.position.z=6
  const key=new T.DirectionalLight(0xffefd7,3.8)
  key.position.set(-4,6,3)
  const edge=new T.DirectionalLight(0x9fe5ff,3.4)
  edge.position.set(4,2,-1)
  scene.add(key,edge,new T.HemisphereLight(0xe4f6ff,0x71949d,1.45))
  const finish=(color:number,roughness=.54,metalness=.16)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const rubber=finish(0x191f28,.67)
  const shell=finish(0x37434e,.41)
  const metal=finish(0xb9c5c6,.32,.55)
  const black=finish(0x080e13)
  const cap=finish(0xffffff,.34)
  const handle=new T.Group()
  scene.add(handle)
  function piece(geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,parent:T.Object3D=handle){
    const part=new T.Mesh(geo,mat)
    part.position.set(x,y,z)
    parent.add(part)
    return part
  }
  function box(w:number,h:number,d:number,r:number){
    return new RoundedBoxGeometry(w,h,d,4,r)
  }
  const folds=Array.from({length:7},(_,i)=>
    piece(new T.TorusGeometry(.704-i*.069,.069,14,64),rubber,0,0,i*.085,scene))
  piece(new T.CylinderGeometry(.15,.21,.53,32),metal,0,0,.62).rotation.x=Math.PI/2
  piece(box(.51,1.02,.47,.19),rubber,0,-.077,.99)
  for(let i=0;i<5;i++){
    piece(box(.52,.092,.48,.045),rubber,0,-.49+i*.112,1)
  }
  piece(box(.68,.65,.56,.165),shell,0,.293,1.08)
  piece(box(.48,.255,.13,.06),black,0,.43,1.345)
  const switchTop=piece(box(.394,.157,.108,.042),cap,0,.435,1.413)
  for(const x of [-.236,.236]){
    piece(new T.CylinderGeometry(.027,.027,.014,12),metal,x,.132,1.356).rotation.x=Math.PI/2
  }
  const label=document.createElement('canvas')
  label.width=256
  label.height=96
  const ink=label.getContext('2d')!
  const texture=new T.CanvasTexture(label)
  const plaque=new T.MeshBasicMaterial({map:texture,transparent:true})
  piece(new T.PlaneGeometry(.397,.149),plaque,0,.155,1.367)
  const displays=sticks.map(stick=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=512
    canvas.setAttribute('aria-hidden','true')
    stick.append(canvas)
    return canvas.getContext('2d')!
  })
  const current=sticks.map(()=>new T.Vector2())
  const target=sticks.map(()=>new T.Vector2())
  const latch=[0,0]
  let frame=0
  function render(i:number){
    const {x,y}=current[i]
    folds.forEach((fold,j)=>{
      const t=j/6
      fold.position.x=x*t*.165
      fold.position.y=y*t*.165
      fold.rotation.set(-y*t*.19,x*t*.19,0)
    })
    handle.rotation.set(-y*.38+.04,x*.39,-x*.12+(i===1?latch[i]*.18:0))
    cap.color.set(i===0?0xc57936:0x529ec0)
    switchTop.rotation.x=latch[i]*.33
    ink.clearRect(0,0,256,96)
    ink.font='bold 80px Arial'
    ink.textAlign='center'
    ink.fillStyle='#f1f3e7'
    ink.fillText(i===0?text('РУД','TRANS'):text('РУО','ROT'),128,75,240)
    texture.needsUpdate=true
    renderer.render(scene,camera)
    displays[i].clearRect(0,0,512,512)
    displays[i].drawImage(renderer.domElement,0,0)
  }
  const dirty=new Set([0,1])
  function animate(){
    frame=0
    for(const i of dirty){
      current[i].lerp(target[i],.42)
      if(current[i].distanceTo(target[i])<.009){
        current[i].copy(target[i])
        dirty.delete(i)
      }
      render(i)
    }
    if(dirty.size) frame=requestAnimationFrame(animate)
  }
  animate()
  return (i:number,input:T.Vector2,rocker:number)=>{
    if(target[i].equals(input) && rocker===latch[i]) return
    target[i].copy(input)
    latch[i]=rocker
    dirty.add(i)
    if(!frame) frame=requestAnimationFrame(animate)
  }
}
