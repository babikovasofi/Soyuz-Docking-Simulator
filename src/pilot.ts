import {flightSound,setScene,telemetryRadio} from './sound'
import {bearing,instruments} from './instruments'
import {makeGrips} from './grips'
import * as T from 'three'
import {Flight,deflection} from './flight'


export function pilot(camera:T.PerspectiveCamera,draw:()=>void,onFinish:(f:Flight)=>void){
  const el=(id:string)=>document.getElementById(id)!
  const screen=el('approach')
  const offset=new T.Vector3()
  const indicate=instruments()
  const sticks=[el('rud'),el('ruo')]
  const tilt=makeGrips(sticks)
  const rockers=[...screen.querySelectorAll<HTMLButtonElement>('[data-code]')]
  const axes=[new T.Vector2(),new T.Vector2()]
  const held=new Set<string>()
  const pointers=new Map<number,HTMLElement>()
  const keys=['KeyA','KeyD','KeyS','KeyW','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyE','KeyQ','KeyZ','KeyX']
  let flight=new Flight()
  let last=0, frame=0
  const started=new Map<string,number>()
  function ramp(code:string){
    const time=started.get(code)
    if(time===undefined) return 0
    const t=Math.min(1,(performance.now()-time)/1250)
    return .14+.86*t*t*(3-2*t)
  }

  function paint(force=false){
    flightSound(flight)
    if(flight.phase==='failed' || flight.phase==='docked'){
      if(!screen.classList.contains('waiting')) onFinish(flight)
      return
    }
    camera.quaternion.copy(flight.attitude)
    camera.position.copy(flight.position)
    camera.position.z+=3
    camera.position.add(offset.set(0,.96,0).applyQuaternion(flight.attitude))
    indicate(flight,camera,force)
    el('status').textContent=flight.message+(flight.stop?'\n'+flight.result:'')
    draw()
  }
  function active(){
    return !screen.hidden && !screen.matches('.waiting,.entering') && !document.hidden && screen.clientWidth>0 && !document.querySelector('dialog[open]')
  }
  // Когда корабль неподвижен, отрисовка спит, но связь с ЦУПом остаётся.
  const mark=new T.Vector3()
  window.setInterval(()=>{
    if(active() && !flight.stop) telemetryRadio(flight,bearing(camera,mark))
  },200)
  function advance(){
    const now=performance.now()
    if(last && active() && !flight.stop) flight.advance((now-last)/1000)
    last=now
  }
  function tick(){
    frame=0
    if(!active()) return
    advance()
    const moving=flight.phase==='capture' || [flight.velocity,flight.angular,flight.rud,flight.ruo].some(v=>v.lengthSq()>1e-12)
    paint(!moving || !!flight.stop)
    if(flight.stop){clear();return}
    if(flight.phase==='approach' && started.size) sync()
    if(moving){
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
      if(i===0) flight.rud.set(input.x,input.y,pair(9,8))
      else flight.ruo.set(input.y,-input.x,pair(10,11)).multiplyScalar(.74)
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
  function key(e:KeyboardEvent){
    const code=(e.code==='Space'||e.code==='Enter') && e.target instanceof HTMLButtonElement
      ? e.target.dataset.code : e.code
    if(!code || !keys.includes(code) || !active() || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if(!e.repeat) change(()=>e.type==='keydown'?held.add(code):held.delete(code))
  }
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',key)
  window.addEventListener('blur',clear)
  function redraw(){
    if(active() && !frame) frame=requestAnimationFrame(tick)
  }
  function resume(){
    clear()
    redraw()
  }
  document.addEventListener('visibilitychange',resume)
  // Панель браузера может менять высоту окна прямо во время удержания ручки.
  new ResizeObserver(redraw).observe(screen)
  document.querySelector('dialog')!.addEventListener('close',resume)
  let departure=0
  function reset(reveal=false){
    cancelAnimationFrame(departure)
    screen.classList.remove('entering')
    flight=new Flight()
    setScene('flight')
    clear()
    if(!reveal) return paint(true)
    screen.classList.add('entering')
    const end=flight.attitude.clone()
    const begin=performance.now()
    let lastFrame=begin, elapsed=0
    function swing(now:number){
      if(screen.hidden || !screen.classList.contains('entering')) return
      if(!document.hidden && !document.querySelector('dialog[open]')) elapsed+=Math.min(100,now-lastFrame)
      lastFrame=now
      const t=T.MathUtils.smootherstep(elapsed,950,2600)
      flight.attitude.identity().slerp(end,t)
      if(t===1) screen.classList.remove('entering')
      paint(t===0 || t===1)
      if(t<1) departure=requestAnimationFrame(swing)
    }
    swing(begin)
  }
  el('reset').onclick=()=>reset()
  return reset
}
