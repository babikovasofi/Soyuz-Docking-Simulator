import {slideSound,stopSlide} from './sound'
import {initTutorial} from './tutorial'

const dialog = document.querySelector<HTMLDialogElement>('dialog')!
function openTutorial(){
  dialog.showModal()
  document.querySelector<HTMLElement>('.tut')!.focus({preventScroll:true})
}
document.querySelector('#help')!.addEventListener('click',openTutorial)
document.querySelector('#back')!.addEventListener('click',()=>dialog.close())
initTutorial()

const start = document.querySelector<HTMLButtonElement>('#start')!
const track = document.querySelector('nav')!
let drag: {id:number, origin:number, limit:number, offset:number} | undefined
let moved = false

function launch(){
  document.dispatchEvent(new Event('approach'))
}
function reset(){
  stopSlide()
  drag = undefined
  track.classList.remove('holding')
  track.style.removeProperty('--progress')
  start.style.removeProperty('--offset')
}
start.addEventListener('pointerdown', e=>{
  if(drag || e.button !== 0 || !e.isPrimary) return
  moved = false
  start.setPointerCapture(e.pointerId)
  const style = getComputedStyle(track)
  const inset = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
  const limit = Math.max(0, track.getBoundingClientRect().width - inset - start.getBoundingClientRect().width)
  drag = {id:e.pointerId, origin:e.clientX, limit, offset:0}
  track.classList.add('holding')
})
start.addEventListener('pointermove', e=>{
  if(!drag || drag.id !== e.pointerId) return
  const dx = e.clientX - drag.origin
  if(Math.abs(dx)>6) moved = true
  const offset = Math.max(0,Math.min(dx,drag.limit))
  const progress=offset / (drag.limit || 1)
  if(moved && offset!==drag.offset) slideSound(progress)
  drag.offset=offset
  track.style.setProperty('--progress',String(progress))
  start.style.setProperty('--offset',`${drag.offset}px`)
})
start.addEventListener('pointerup', e=>{
  if(!drag || drag.id !== e.pointerId) return
  const complete = moved && drag.limit > 0 && drag.offset >= drag.limit*.75
  reset()
  if(complete) launch()
})
new ResizeObserver(()=>{
  if(drag){
    moved = true
    reset()
  }
}).observe(track)
start.addEventListener('lostpointercapture',reset)
start.addEventListener('pointercancel',reset)
start.addEventListener('click', e=>{
  // После перетаскивания браузер также может отправить click.
  if(!moved || e.detail === 0) launch()
})
