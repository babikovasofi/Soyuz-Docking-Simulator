import {makeGrips} from './grips'
import * as T from 'three'
import {Flight,deflection} from './flight'


export function pilot(camera:T.PerspectiveCamera,draw:()=>void){
  const el=(id:string)=>document.getElementById(id)!
  const screen=el('approach')
  const offset=new T.Vector3(), angles=new T.Euler()
  const sticks=[el('rud'),el('ruo')]
  const tilt=makeGrips(sticks)
  const rockers=[...screen.querySelectorAll<HTMLButtonElement>('[data-code]')]
  const axes=[new T.Vector2(),new T.Vector2()]
  const held=new Set<string>()
  const pointers=new Map<number,HTMLElement>()
  const keys=['KeyA','KeyD','KeyS','KeyW','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyE','KeyQ','KeyZ','KeyX']
  let flight=new Flight()
  let last=0, frame=0
  const brake=el('brake') as HTMLButtonElement
  const cells=screen.querySelectorAll<HTMLTableCellElement>('.display td')
  const started=new Map<string,number>()
  const slow=(speed:number)=>Math.abs(speed)<.0005?'0.000':speed.toFixed(3)
  function ramp(code:string){
    const time=started.get(code)
    return time===undefined ? 0 : .18+.82*Math.min(1,(performance.now()-time)/650)
  }

  function paint(){
    camera.quaternion.copy(flight.attitude)
    camera.position.copy(flight.position)
    camera.position.z+=3
    camera.position.add(offset.set(0,.96,0).applyQuaternion(flight.attitude))
    const {position:p,velocity:v,angular:w}=flight
    angles.setFromQuaternion(flight.attitude,'YXZ')
    const deg=T.MathUtils.radToDeg
    const n=(x:number)=>Math.abs(x)<.005?'0.00':x.toFixed(2)
    brake.setAttribute('aria-pressed',String(flight.braking))
    brake.textContent=flight.braking?'Гашение…':'Гасить дрейф'
    brake.disabled=flight.phase!=='approach'
    const hint=flight.brakeDistance+.4>=flight.tip.z && -v.z>.15 ? 'Тормозите · −'
      : flight.tip.z<3 && -v.z<.06?'Добавьте тягу · +'
      : flight.tip.z<3?'Контакт: 0,06–0,15 м/с':'ВСК-4   /   ПРИЧАЛ'
    el('guidance').textContent=flight.phase==='approach'?hint:'ССВП'
    el('distance').textContent=n(Math.max(0,flight.tip.z))
    el('speed').textContent=slow(-v.z)
    const readings=[
      n(p.x),slow(v.x),n(p.y),slow(v.y),
      n(deg(angles.x)),n(deg(w.x)),
      n(-deg(angles.y)),n(-deg(w.y)),
      n(-deg(angles.z)),n(-deg(w.z))
    ]
    readings.forEach((value,i)=>{
      if(cells[i].textContent!==value) cells[i].textContent=value
    })
    el('status').textContent=flight.message+(flight.stop?'\n'+flight.result:'')
    draw()
  }
  function active(){
    return !screen.hidden && !screen.matches('.waiting,.entering') && !document.hidden && screen.clientWidth>0
  }
  function advance(){
    const now=performance.now()
    if(last && active() && !flight.stop) flight.advance((now-last)/1000)
    last=now
  }
  function tick(){
    frame=0
    if(!active()) return
    advance()
    paint()
    if(flight.stop){clear();return}
    if(flight.phase==='approach' && started.size) sync()
    if(flight.phase==='capture' || flight.braking || [flight.velocity,flight.angular,flight.rud,flight.ruo].some(v=>v.lengthSq()>1e-12)){
      frame=requestAnimationFrame(tick)
    }
  }
  function sync(){
    const pressed=(code:string)=>Number(held.has(code)||[...pointers.values()].some(p=>p.dataset.code===code))
    for(const code of keys){
      if(!pressed(code)) started.delete(code)
      else if(!started.has(code)) started.set(code,performance.now())
    }
    const pair=(pos:number,neg:number)=>ramp(keys[pos])-ramp(keys[neg])
    sticks.forEach((stick,i)=>{
      const input=axes[i].clone().add(new T.Vector2(pair(i*4+1,i*4),pair(i*4+3,i*4+2))).clampLength(0,1)
      tilt(i,input,i===0?pair(9,8):pair(10,11))
      stick.classList.toggle('moving',input.lengthSq()>0)
      if(i===0){
        if(input.lengthSq()>0) flight.braking=false
        flight.rud.set(input.x,input.y,pair(9,8))
      }
      else flight.ruo.set(input.y,-input.x,pair(10,11))
    })
    for(const button of rockers) button.classList.toggle('down',!!pressed(button.dataset.code!))
  }
  function change(action:()=>void){
    if(!active() || flight.phase!=='approach') return
    advance()
    action()
    sync()
    if(!frame) frame=requestAnimationFrame(tick)
  }
  function clear(){
    held.clear()
    pointers.clear()
    axes.forEach(a=>a.set(0,0))
    last=0
    sync()
  }
  for(const control of [...sticks,...rockers]){
    const i=sticks.indexOf(control)
    let x=0,y=0
    control.onpointerdown=e=>{
      if(e.button!==0 || !active() || flight.stop || [...pointers.values()].includes(control)) return
      control.setPointerCapture(e.pointerId)
      x=e.clientX
      y=e.clientY
      change(()=>pointers.set(e.pointerId,control))
    }
    control.onpointermove=e=>{
      if(i<0 || pointers.get(e.pointerId)!==control) return
      change(()=>{
        const axis=axes[i].set(e.clientX-x,y-e.clientY)
        axis.setLength(deflection(axis.length(),control.clientWidth))
      })
    }
    const release=(e:PointerEvent)=>{
      if(pointers.get(e.pointerId)!==control) return
      change(()=>{
        pointers.delete(e.pointerId)
        if(i>=0) axes[i].set(0,0)
      })
    }
    control.onpointerup=control.onpointercancel=control.onlostpointercapture=release
  }
  brake.onclick=()=>change(()=>{flight.braking=!flight.braking})
  function key(e:KeyboardEvent){
    if(e.code==='KeyB' && active() && e.type==='keydown' && !e.repeat && !e.ctrlKey && !e.metaKey){
      brake.click()
      return
    }
    const code=(e.code==='Space'||e.code==='Enter') && e.target instanceof HTMLButtonElement
      ? e.target.dataset.code : e.code
    if(!code || !keys.includes(code) || !active() || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if(!e.repeat) change(()=>e.type==='keydown'?held.add(code):held.delete(code))
  }
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',key)
  window.addEventListener('blur',clear)
  function resume(){
    clear()
    if(active() && !frame) frame=requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange',resume)
  new ResizeObserver(resume).observe(screen)
  function reset(){
    flight=new Flight()
    clear()
    paint()
  }
  el('reset').onclick=reset
  return reset
}
