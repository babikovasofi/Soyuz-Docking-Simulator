import { makeIntro } from './intro'
import { pilot } from './pilot'
import { stationLights } from './light'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { makePort } from './port'

export async function loadStation(){
  const [{scene:model},port] = await Promise.all([
    new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}station.glb`),makePort()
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
  scene.add(model,port)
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
  const play=await makeIntro(scene,canvas,draw,camera).catch(error=>{
    console.warn('Пролёт недоступен',error)
  })
  const reset=pilot(camera,draw)
  return (motion:boolean)=>{
    function ready(){
      if(screen.hidden) return
      screen.classList.remove('waiting')
      document.querySelector<HTMLButtonElement>('#leave')!.focus()
      reset()
    }
    if(motion && play) return play(ready)
    ready()
  }
}
