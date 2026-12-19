import * as T from 'three'
import { Flight } from './flight'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function makeIntro(scene:T.Scene, canvas:HTMLCanvasElement, draw:()=>void, camera:T.PerspectiveCamera){
  const {scene:ship}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(import.meta.env.BASE_URL+'soyuz-ms.glb')
  const start=new Flight()
  const origin=start.position.clone()
  origin.z+=3
  const local=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyQuaternion(start.attitude).add(origin)
  // Нос модели направлен вдоль +Z. Совмещаем конец штанги с расчётной точкой контакта.
  ship.position.copy(local(0,0,.74))
  ship.quaternion.copy(start.attitude)
  ship.rotateY(Math.PI)
  // Условный иллюминатор связывает внешний план с круглым полем визира.
  const windowFrame=new T.Group()
  windowFrame.position.copy(local(.55,.84,1.25))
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
  const fill=new T.HemisphereLight(0xbcdcff,0x5979ad,.64)
  const exterior=new T.Group()
  exterior.add(ship,windowFrame,fill)
  exterior.visible=false
  scene.add(exterior)

  const screen=document.querySelector<HTMLElement>('#approach')!
  const stage=document.querySelector<HTMLElement>('#exterior')!
  const glass=canvas.parentElement!
  const skip=document.querySelector<HTMLButtonElement>('#skip')!
  // Одинаковое время между ключевыми кадрами, с замедлением у корпуса.
  const path=new T.CatmullRomCurve3([
    new T.Vector3(1,.4,3.8),new T.Vector3(4,2,9),new T.Vector3(14,6,24),
    new T.Vector3(29,12,52),new T.Vector3(31,16,76),new T.Vector3(20,14,68),
    local(11,8,22),local(6,4.5,8),local(2.1,3,2.1),local(.39,.6,1.3)
  ])
  const target=new T.CatmullRomCurve3([
    new T.Vector3(),new T.Vector3(0,0,-1),new T.Vector3(0,0,-4),
    new T.Vector3(0,0,-8),new T.Vector3(0,0,-6),new T.Vector3(0,0,3),
    local(0,0,-5),local(0,0,-1),local(.55,.84,1.25),local(.55,.84,1.25)
  ])
  const aim=new T.Vector3()
  const inside=local(0,0,1.44)
  let frame=0
  return (ready:()=>void)=>{
    stage.append(canvas)
    stage.hidden=false
    skip.hidden=false
    skip.focus()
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
        screen.classList.add('entering')
        const transition=screen.animate([{filter:'brightness(0)',transform:'scale(1.32)'},{filter:'brightness(1)',transform:'scale(1)'}],{duration:650,easing:'ease-out'})
        transition.onfinish=transition.oncancel=()=>screen.classList.remove('entering')
      }
      ready()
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
    return ()=>finish()
  }
}
