import {initAnalytics} from './analytics'
import {text} from './locale.ts'
import {setScene} from './sound'
import './cockpit.css'
import './tutorial.css'
import { preloadStation, watchStationLoad } from './stationAsset'
import { makeSoyuz } from './ship'
import * as T from 'three'


import './controls'

const canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true})
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(36,1,.1,100)
camera.position.z = 19.5
const light = new T.DirectionalLight(0xfff3dd,2.1)
light.position.set(6,5,3)
scene.add(light, new T.HemisphereLight(0xe2edff,0xf3f7ff,3.0))
const pivot = new T.Group()
scene.add(pivot)
const approach = document.querySelector<HTMLElement>('#approach')!
initAnalytics()
const home = [...document.querySelectorAll<HTMLElement>('main > :not(#approach)')]
const status = document.querySelector<HTMLElement>('#status')!
let station: ReturnType<typeof import('./station').loadStation> | undefined
let cancelIntro:(()=>void)|undefined
let session=0
document.addEventListener('approach',async ()=>{
  setScene('intro')
  const id=++session
  approach.getAnimations().forEach(animation=>animation.cancel())
  approach.classList.remove('entering')
  approach.classList.add('waiting')
  renderer.setAnimationLoop(null)
  home.forEach(el=>el.inert = true)
  approach.hidden = false
  approach.focus({preventScroll:true})
  watchStationLoad(text=>{status.textContent=text})
  try {
    station ??= import('./station').then(module=>module.loadStation())
    const begin = await station
    if(id!==session) return
    watchStationLoad()
    status.textContent = ''
    cancelIntro=begin(!reduced.matches)
  } catch(error) {
    if(id!==session) return
    watchStationLoad()
    console.error(error)
    station = undefined
    status.textContent = text('МКС не загрузилась. Обновите страницу и повторите попытку.','Unable to load the ISS. Reload the page and try again.')
  }
})
function leave(){
  if(approach.hidden) return
  setScene('home')
  session++
  watchStationLoad()
  approach.hidden = true
  cancelIntro?.()
  cancelIntro=undefined
  home.forEach(el=>el.inert = false)
  document.querySelector<HTMLButtonElement>('#start')!.focus()
  update()
}
window.addEventListener('keydown',e=>{if(e.key==='Escape' && !document.querySelector('dialog[open]')) leave()})

const pointer = new T.Vector2()
const smooth = new T.Vector2()
window.addEventListener('pointermove', e=>pointer.set(e.clientX/innerWidth-.5,e.clientY/innerHeight-.5))
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function render(ms:number){
  const t = reduced.matches ? 0 : ms/1000
  smooth.lerp(pointer,.035)
  if(reduced.matches) smooth.set(0,0)
  pivot.rotation.set(.055*Math.sin(t*.43)+smooth.y*.12,.14*Math.sin(t*.35)+smooth.x*.32,.055*Math.cos(t*.49))
  pivot.position.set(0,.24*Math.sin(t*.63)-smooth.y*.35,.46*Math.cos(t*.38))
  renderer.render(scene,camera)
}
function update(){
  renderer.setAnimationLoop(reduced.matches || !approach.hidden ? null : render)
  render(0)
}
new ResizeObserver(()=>{
  const size=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2))
  renderer.setSize(size,size,false)
  render(performance.now())
}).observe(canvas)
function applyMotion(){
  document.querySelector<HTMLElement>('.earth')!.style.animationPlayState = !reduced.matches ? 'running' : 'paused'
  update()
}
reduced.addEventListener('change',applyMotion)
applyMotion()

// Сначала запрашиваем текстуру заставки. При экономии трафика ждём нажатия.
const titleShip=makeSoyuz()
const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection
if(!connection?.saveData) preloadStation()
pivot.add(await titleShip)
update()
