import * as T from 'three'
import type {Flight} from './flight'

const deg=T.MathUtils.radToDeg
const number=(n:number,digits:number)=> (Math.abs(n)<.5*10**-digits?0:n).toFixed(digits)
type Tone='ok'|'motion'|'warn'|'danger'|'plain'

// Запас на реакцию пилота и плавное нарастание встречной тяги.
export function approachCue(f:Flight):[string,Tone]{
  const d=f.tip.z, speed=-f.velocity.z
  const reserve=d-f.brakeDistance
  if(speed>.15 && (reserve<0 || d<1)) return ['Опасная скорость · держите −','danger']
  if(speed>.15 && reserve<Math.max(5,speed*2.7+.55)) return ['Тормозите · − до 0.12 м/с','warn']
  if(speed<-.005) return ['Удаление · нажмите +','warn']
  if(d<3 && speed>0 && speed<.06) return ['Медленное сближение · держи курс','ok']
  if(speed>1.85) return ['Снизьте до 1.80 м/с · −','warn']
  if(speed>=.06) return ['Сближение · отпустите тягу','ok']
  return ['Для сближения удерживайте +','motion']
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
    const arrow=el('bearing'),name=el('targetName')
    diamond.style.display=outside?'none':''
    arrow.style.display=outside?'':'none'
    arrow.setAttribute('transform',`translate(${x} ${y}) rotate(${deg(angle)})`)
    diamond.setAttribute('transform',`translate(${x} ${y})`)
    name.setAttribute('x',String(x*.83))
    name.setAttribute('y',String(y+(y>0?-17:21)))
    name.style.display=!outside && Math.hypot(x,y)<18?'none':''
    line.setAttribute('x2',String(x))
    line.setAttribute('y2',String(y))
    const now=performance.now()
    if(!force && now<next) return
    next=now+250
    angles.setFromQuaternion(f.attitude,'YXZ')
    const p=f.position,v=f.velocity,w=f.angular
    const [cue,tone]=approachCue(f)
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
      const still=i<2?Math.abs(rates[i])<.0005:Math.abs(rates[i])<.05
      const fast=i<2?drift>.03:deg(w.length())>.5
      show(cells[i*2],number(offsets[i],i<2?2:1),aligned?'ok':near?'warn':'plain')
      show(cells[i*2+1],number(rates[i],i<2?3:1),still?'ok':fast?(near?'danger':'warn'):'motion')
    }
    const guide=(s:string,t:Tone='plain')=>show(el('guidance'),s,t)
    if(el('approach').classList.contains('entering')) return guide('Следите за мишенью МКС','ok')
    if(f.phase!=='approach') return guide(f.message,f.phase==='failed'?'danger':'ok')
    if(tone==='danger'||tone==='warn') return guide(cue,tone)
    if(outside){
      const arrows=['→','↘','↓','↙','←','↖','↑','↗']
      const direction=arrows[(Math.round(angle*4/Math.PI)+8)%8]
      return guide(`Найдите МКС · правая ручка ${direction}`,'ok')
    }
    const names=['X','Y','Тангаж','Рыскание','Крен']
    const directions=[['←','→'],['↓','↑'],['↓','↑'],['←','→'],['↶','↷']]
    for(const i of [2,3,4,0,1]){
      const error=offsets[i]
      if(i<2 && Math.abs(rates[i])>.0005){
        const stopping=rates[i]**2/.08+Math.abs(rates[i])*.35
        const counter=i===0?(rates[i]>0?'A':'D'):(rates[i]>0?'S':'W')
        if(error*rates[i]>0 || Math.abs(error)<=stopping+.05) return guide(`Гасите дрейф ${names[i]} · ${counter}`,'warn')
      }
      if(Math.abs(error)<=limits[i]) continue
      cells[i*2].closest('tr')!.classList.add('correct')
      const side=i<2?'Левая':'Правая'
      const direction=directions[i][error>0?0:1]
      if(i===4) return guide(`Крен к 0° · кнопка ${direction}`)
      return guide(`${names[i]} к 0 · ${side} ручка ${direction}`)
    }
    if(d>60 && speed<1.78) return guide('Держите + до 1.80 м/с','motion')
    if(d>10 && speed<.35) return guide('Держите + до 0.50 м/с','motion')
    if(speed>=.06 && speed<=.15 && d<3) return guide('Контакт · 0.06–0.15 м/с','ok')
    guide(cue,tone)
  }
}
