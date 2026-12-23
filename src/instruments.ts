import * as T from 'three'
import type {Flight} from './flight'

const deg=T.MathUtils.radToDeg
const number=(n:number,digits:number)=> (Math.abs(n)<.5*10**-digits?0:n).toFixed(digits)
type Tone='ok'|'motion'|'warn'|'danger'|'plain'

// Запас на реакцию пилота и плавное нарастание встречной тяги.
export function approachTone(f:Flight):Tone{
  const d=f.tip.z, speed=-f.velocity.z
  const reserve=d-f.brakeDistance
  if(speed>.15 && (reserve<0 || d<1)) return 'danger'
  if(speed>.15 && reserve<Math.max(5,speed*2.7+.55)) return 'warn'
  if(speed<-.005) return 'warn'
  if(d<3 && speed>0 && speed<.06) return 'ok'
  if(speed>1.85) return 'warn'
  if(speed>=.06) return 'ok'
  return 'motion'
}

// Внутри поля показываем точную проекцию, за краем — направление поиска.
export function bearing(camera:T.PerspectiveCamera,target:T.Vector3){
  camera.updateMatrixWorld()
  target.set(0,.96,.285).applyMatrix4(camera.matrixWorldInverse)
  const radius=Math.hypot(target.x,target.y)
  const field=-target.z*Math.tan(T.MathUtils.degToRad(camera.fov/2))
  const outside=field<=0 || radius>field*.83
  const angle=radius?Math.atan2(-target.y,target.x):0
  const r=outside?83:110*radius/field
  return {outside,x:r*Math.cos(angle),y:r*Math.sin(angle),angle}
}

export function instruments(){
  const el=(id:string)=>document.getElementById(id)!
  const cells=document.querySelectorAll<HTMLElement>('.display td')
  const angles=new T.Euler()
  const target=new T.Vector3()
  const line=el('errorLine'),diamond=el('diamond')
  let next=0
  function show(node:HTMLElement,text:string,tone:Tone){
    if(node.textContent!==text) node.textContent=text
    if(node.dataset.tone!==tone) node.dataset.tone=tone
  }
  return (f:Flight,camera:T.PerspectiveCamera,force:boolean)=>{
    const {x,y,angle,outside}=bearing(camera,target)
    const chevrons=el('bearing')
    diamond.style.display=outside?'none':''
    chevrons.style.display=outside?'':'none'
    chevrons.setAttribute('transform',`translate(${x} ${y}) rotate(${deg(angle)})`)
    diamond.setAttribute('transform',`translate(${x} ${y})`)
    line.style.display=outside?'none':''
    line.setAttribute('x2',String(x))
    line.setAttribute('y2',String(y))
    const now=performance.now()
    if(!force && now<next) return
    next=now+250
    angles.setFromQuaternion(f.attitude,'YXZ')
    const p=f.position,v=f.velocity,w=f.angular
    const tone=approachTone(f)
    const d=Math.max(0,f.tip.z)
    const speed=-v.z
    show(el('distance'),number(d,d<10?2:1),d<.28?'ok':'plain')
    show(el('speed'),number(speed,Math.abs(speed)<.06 && speed!==0?3:2),tone)
    const offsets=[p.x,p.y,deg(angles.x),-deg(angles.y),-deg(angles.z)]
    const rates=[v.x,v.y,deg(w.x),-deg(w.y),-deg(w.z)]
    const limits=[.10,.10,.18,.18,.5]
    const drift=Math.hypot(v.x,v.y)
    const near=d<3
    for(let i=0;i<5;i++){
      cells[i*2].closest('tr')!.classList.remove('correct')
      const aligned=Math.abs(offsets[i])<=limits[i]
      const still=i<2?Math.abs(rates[i])<.0005:Math.abs(rates[i])<.005
      const fast=i<2?drift>.03:deg(w.length())>.5
      show(cells[i*2],number(offsets[i],i<2?2:1),aligned?'ok':near?'warn':'plain')
      const digits=i<2?3:!still && Math.abs(rates[i])<.1?2:1
      show(cells[i*2+1],number(rates[i],digits),still?'ok':fast?(near?'danger':'warn'):'motion')
    }
    if(outside || f.phase!=='approach' || tone==='danger' || tone==='warn' || el('approach').classList.contains('entering')) return
    for(const i of [2,3,4,0,1]){
      const error=offsets[i]
      if(i<2 && Math.abs(rates[i])>.0005){
        const stopping=rates[i]**2/.08+Math.abs(rates[i])*.35
        if(error*rates[i]>0 || Math.abs(error)<=stopping+.05) return
      }
      if(Math.abs(error)<=limits[i]) continue
      cells[i*2].closest('tr')!.classList.add('correct')
      return
    }
  }
}
