import {track} from './analytics'
import {text} from './locale.ts'
import {introRadio} from './sound'
import { makeIntro } from './intro'
import { pilot } from './pilot'
import { stationLights } from './light'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { stationBytes } from './stationAsset'
import { makeStarfield } from './stars'
import { makePort } from './port'

// Резерв для демонстрации при недоступности большого файла станции.
// Расположение порта, мишень и расчёт контакта остаются прежними.
function simpleStation(){
  const scene=new T.Group()
  const hull=new T.MeshStandardMaterial({color:0xc2c9cc})
  const cells=new T.MeshStandardMaterial({color:0x334a71})
  const module=new T.Mesh(new T.CylinderGeometry(1,1.3,6,36),hull)
  module.name='Rassvet'
  scene.add(module)
  function box(x:number,y:number,z:number,w:number,h:number,d:number,material=hull){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    part.position.set(x,y,z)
    scene.add(part)
  }
  box(0,5,0,19,4,4)
  box(0,8,0,3,6,3)
  box(0,11,0,83,2,2)
  for(const side of [-1,1]){
    for(const x of [18,25,34,41]){
      for(let j=0;j<12;j++) box(x*side,11,(j-5.5)*4,6,.45,3.88,cells)
    }
  }
  return {scene}
}

export async function loadStation(){
  const [{scene:model},port] = await Promise.all([
    stationBytes().then(data=>new GLTFLoader().parseAsync(data,'')).catch(error=>{
      console.warn('Используем упрощённую модель МКС',error)
      return simpleStation()
    }),makePort()
  ])
  const module = model.getObjectsByProperty('isObject3D',true).find(node=>node.name.includes('Rassvet'))
  if(!module) throw new Error('В модели не найден МРМ-1.')
  const scene = new T.Scene()
  model.rotation.x=-Math.PI/2
  model.updateMatrixWorld(true)
  const center=module.localToWorld(new T.Vector3(0,-3.08,0))
  model.position.sub(center)
  // Со стороны надира видна оборотная сторона крыльев, а не shiny_panel.
  // Осветляем тёмные ячейки, сохраняя светлые края ферм и реакцию на свет.
  const wingMaterials = new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>()
  model.traverse(node=>{
    if(!(node instanceof T.Mesh) || !/Truss_0[12]/.test(node.parent?.name ?? '')) return
    const base = node.material
    if(base.name !== 'ISS_02_dull' && base.name !== 'shiny_panel') return
    if(!wingMaterials.has(base)){
      const wing = base.clone()
      wing.onBeforeCompile = (shader:T.WebGLProgramParametersWithUniforms)=>{
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.61, 0.57, 0.54));
        `)
      }
      wingMaterials.set(base,wing)
    }
    node.material = wingMaterials.get(base)!
  })
  const stars=makeStarfield()
  scene.add(model,port,stars)
  model.traverse(node=>{
    if(node instanceof T.Mesh){
      node.castShadow=node.receiveShadow=true
    }
  })
  const canvas=document.querySelector<HTMLCanvasElement>('#view')!
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  // Экспозиция визира не зависит от расстояния до порта.
  renderer.toneMapping = T.LinearToneMapping
  renderer.toneMappingExposure = .65
  const updateShadows=stationLights(scene,renderer)
  const camera=new T.PerspectiveCamera(15,1,.04,300)
  let width=0, height=0
  function draw(){
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w || !h) return
    if(w!==width || h!==height){
      width=w
      height=h
      renderer.setPixelRatio(Math.min(canvas.parentElement?.id==="exterior" ? 1 : 1.5,devicePixelRatio))
      renderer.setSize(w,h,false)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
    }
    stars.visible=canvas.parentElement?.id!=='exterior'
    stars.material.uniforms.pixelRatio.value=renderer.getPixelRatio()
    updateShadows(camera.position.length())
    renderer.render(scene,camera)
  }
  const ticks=[]
  for(let i=-9;i<=9;i++){
    if(i===0) continue
    const n=i*10, r=i%3===0?4:2
    ticks.push(`M${n} ${-r}v${2*r}M${-r} ${n}h${2*r}`)
  }
  document.querySelector('#ticks')!.setAttribute('d',ticks.join(''))
  const rim=document.querySelector<HTMLElement>('.screws')!
  for(let i=0;i<12;i++){
    const screw=document.createElement('i')
    screw.style.transform=`rotate(${15+i*30}deg) translateY(-46.6cqw)`
    rim.append(screw)
  }
  const screen=document.querySelector<HTMLElement>('#approach')!
  const cinema=await makeIntro(scene,canvas,draw,camera).catch(error=>{
    console.warn('Пролёт недоступен',error)
  })
  const outcome=document.querySelector<HTMLElement>('#outcome')!
  const retry=document.querySelector<HTMLButtonElement>('#retry')!
  let finishShot:(()=>void)|undefined
  let motion=false
  const reset=pilot(camera,draw,f=>{
    screen.classList.add('waiting','ending')
    document.querySelector('#status')!.textContent=''
    const docked=f.phase==='docked'
    track(docked?'docking_success':'docking_failure')
    outcome.classList.toggle('docked',docked)
    outcome.querySelector('#reason')!.textContent=docked?f.stop:text('Стыковка не состоялась','Docking failed')
    const advice=outcome.querySelector<HTMLElement>('#advice')!
    advice.hidden=docked
    advice.textContent=docked?'':`${f.stop}. ${f.result}`
    function show(){
      outcome.hidden=false
      if(motion) outcome.animate([{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:420})
      retry.focus({preventScroll:true})
    }
    if(cinema) finishShot=cinema.withdraw(f,motion,show)
    else show()
  })
  function dismiss(){
    finishShot?.()
    finishShot=undefined
    outcome.hidden=true
    screen.classList.remove('ending')
  }
  function ready(reveal=false){
    if(screen.hidden) return
    screen.classList.remove('waiting')
    screen.focus({preventScroll:true})
    reset(reveal)
  }
  retry.onclick=()=>{
    dismiss()
    ready()
  }
  return (animated:boolean)=>{
    motion=animated
    const cancel=motion && cinema?cinema.play(ready):undefined
    if(cancel) introRadio()
    else ready()
    return ()=>{
      dismiss()
      cancel?.()
    }
  }
}
