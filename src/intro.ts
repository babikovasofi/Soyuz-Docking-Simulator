import * as T from 'three'
import { Flight } from './flight'
import { makeGagarin } from './gagarin'

export async function makeIntro(scene:T.Scene, canvas:HTMLCanvasElement, draw:()=>void, camera:T.PerspectiveCamera){
  const ship=await makeGagarin()
  const start=new Flight()
  // На внешнем плане корабль ещё смотрит на станцию.
  start.attitude.identity()
  const origin=start.position.clone()
  origin.z+=3
  const local=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyQuaternion(start.attitude).add(origin)
  ship.position.copy(local(0,0,-3-110*.0078))
  ship.quaternion.premultiply(start.attitude)
  // Условный иллюминатор связывает внешний план с круглым полем визира.
  const windowFrame=new T.Group()
  windowFrame.position.copy(local(.58,.89,1.25))
  windowFrame.lookAt(local(1.09,1.66,1.06))
  const alloy=new T.MeshStandardMaterial({color:0xc2c9d2,roughness:.36,metalness:.45})
  const gasket=new T.MeshStandardMaterial({color:0x151921})
  const pane=new T.MeshStandardMaterial({color:0x05101b,metalness:.84,roughness:.14})
  const rim=new T.Mesh(new T.CylinderGeometry(.31,.34,.15,64),alloy)
  rim.rotateX(Math.PI/2)
  rim.position.z=-.05
  windowFrame.add(rim,new T.Mesh(new T.TorusGeometry(.24,.027,12,64),gasket))
  const glassPane=new T.Mesh(new T.CircleGeometry(.225,64),pane)
  glassPane.position.z=.032
  windowFrame.add(glassPane)
  const bolt=new T.SphereGeometry(.014,8,6)
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    const screw=new T.Mesh(bolt,gasket)
    screw.position.set(.287*Math.cos(angle),.287*Math.sin(angle),.026)
    windowFrame.add(screw)
  }
  const fill=new T.HemisphereLight(0xbcdcff,0x819bc1,1.04)
  const exterior=new T.Group()
  const craft=new T.Group()
  ship.position.sub(origin)
  windowFrame.position.sub(origin)
  craft.add(ship,windowFrame)
  craft.position.copy(origin)
  exterior.add(craft,fill)
  exterior.visible=false
  scene.add(exterior)

  const screen=document.querySelector<HTMLElement>('#approach')!
  const stage=document.querySelector<HTMLElement>('#exterior')!
  const glass=canvas.parentElement!
  const skip=document.querySelector<HTMLButtonElement>('#skip')!
  // Одинаковое время между ключевыми кадрами, с замедлением у корпуса.
  const path=new T.CatmullRomCurve3([
    new T.Vector3(1,.4,3.8),new T.Vector3(4,2,9),new T.Vector3(14,6,24),
    new T.Vector3(29,12,52),new T.Vector3(45,28,118),new T.Vector3(39,26,202),
    local(14,11,16),local(7,6,4.6),local(2.1,3,1.8),local(.39,.6,1.3)
  ])
  const target=new T.CatmullRomCurve3([
    new T.Vector3(),new T.Vector3(0,0,-1),new T.Vector3(0,0,-4),
    new T.Vector3(0,0,-8),new T.Vector3(0,0,-6),new T.Vector3(0,0,28),
    local(0,0,-5),local(0,0,-1),local(.58,.89,1.25),local(.58,.89,1.25)
  ])
  const aim=new T.Vector3()
  const inside=local(0,0,1.44)
  let frame=0
  function play(ready:(reveal:boolean)=>void){
    craft.position.copy(origin)
    craft.quaternion.identity()
    stage.append(canvas)
    stage.hidden=false
    skip.hidden=false
    skip.focus({preventScroll:true})
    exterior.visible=true
    let elapsed=0, last=0
    function finish(reveal=false){
      cancelAnimationFrame(frame)
      skip.onclick=null
      exterior.visible=false
      stage.hidden=skip.hidden=true
      glass.prepend(canvas)
      camera.fov=15
      camera.updateProjectionMatrix()
      if(reveal){
        screen.animate([{filter:'brightness(0)',transform:'scale(1.32)'},{filter:'brightness(1)',transform:'scale(1)'}],{duration:650,easing:'ease-out'})
      }
      ready(reveal)
    }
    function render(now:number){
      if(last && screen.clientWidth) elapsed+=Math.min(now-last,100)
      last=now
      const t=Math.min(1,elapsed/10800)
      if(t===1) return finish(true)
      path.getPoint(t,camera.position)
      target.getPoint(t,aim)
      // Во время пересечения стекла направление взгляда сохраняется.
      aim.lerp(inside,T.MathUtils.smoothstep(t,.925,1))
      camera.lookAt(aim)
      camera.rotateZ(.1*Math.cos(Math.PI*t))
      camera.fov=37+12*T.MathUtils.smoothstep(t,.05,.4)-8*T.MathUtils.smoothstep(t,.65,1)
      camera.updateProjectionMatrix()
      stage.style.backgroundPosition=`calc(50% + ${camera.rotation.y*90}px) center`
      stage.style.opacity=String(1-T.MathUtils.smoothstep(t,.954,.988))
      draw()
      frame=requestAnimationFrame(render)
    }
    skip.onclick=()=>finish()
    frame=requestAnimationFrame(render)
    return ()=>{if(!stage.hidden) finish()}
  }

  function withdraw(f:Flight,motion:boolean,done:()=>void){
    craft.position.copy(f.position)
    craft.position.z+=3
    craft.quaternion.copy(f.attitude)
    exterior.visible=true
    stage.append(canvas)
    stage.hidden=false
    const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyQuaternion(f.attitude).add(craft.position)
    // После стягивания показываем соединение сбоку, чтобы корпус не закрывал порт.
    const docked=f.phase==='docked'
    const exit=new T.CatmullRomCurve3([
      point(.66,1.02,1.22),point(1.7,2.4,1.5),point(4,4,4),
      docked?point(8,7,5):point(7,5,8),docked?point(14,11,6):point(11,7,12)
    ])
    const focus=new T.CatmullRomCurve3([
      point(.58,.89,1.25),point(.58,.89,1.25),point(0,0,1.4),
      point(0,0,1.1),docked?point(0,0,-2.45):point(0,0,0)
    ])
    let elapsed=0,last=0
    let settled=false
    function render(now:number){
      if(last && screen.clientWidth) elapsed+=Math.min(now-last,100)
      last=now
      const t=motion?Math.min(1,elapsed/3500):1
      const u=1-(1-t)**1.55
      exit.getPoint(u,camera.position)
      camera.lookAt(focus.getPoint(u,aim))
      camera.fov=42+8*u
      const w=stage.clientWidth||1,h=stage.clientHeight||1
      camera.setViewOffset(w,h,-w*.205*T.MathUtils.smoothstep(t,.3,1),0,w,h)
      stage.style.opacity=String(T.MathUtils.smoothstep(t,0,.14))
      draw()
      if(t<1) frame=requestAnimationFrame(render)
      else if(!settled){
        settled=true
        done()
      }
    }
    const resize=new ResizeObserver(()=>{if(settled && stage.clientWidth) render(performance.now())})
    resize.observe(stage)
    render(performance.now())
    return ()=>{
      resize.disconnect()
      cancelAnimationFrame(frame)
      camera.clearViewOffset()
      camera.fov=15
      camera.updateProjectionMatrix()
      stage.hidden=true
      glass.prepend(canvas)
      exterior.visible=false
    }
  }
  return {play,withdraw}
}
