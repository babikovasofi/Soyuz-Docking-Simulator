import {initTutorial,resetTutorial} from './tutorial'

const dialog = document.querySelector<HTMLDialogElement>('dialog')!
function show(title:string, panel:string) {
  dialog.dataset.panel = panel
  dialog.querySelector('h2')!.textContent = title
  dialog.querySelectorAll('section').forEach(section => section.hidden = section.id !== panel)
  if(!dialog.open) dialog.showModal()
  if(panel==='rules') resetTutorial()
}
function openTutorial(){
  show('Как стыковаться','rules')
  document.querySelector<HTMLElement>('.tut')!.focus({preventScroll:true})
}
document.querySelector('#settings')!.addEventListener('click',()=>show('Настройки','options'))
document.querySelector('#learn')!.addEventListener('click',openTutorial)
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
  drag = undefined
  track.classList.remove('holding')
  start.style.removeProperty('--offset')
}
start.addEventListener('pointerdown', e=>{
  if(drag || e.button !== 0 || !e.isPrimary) return
  moved = false
  start.setPointerCapture(e.pointerId)
  const limit = track.clientWidth - start.offsetWidth - 10
  drag = {id:e.pointerId, origin:e.clientX, limit, offset:0}
  track.classList.add('holding')
})
start.addEventListener('pointermove', e=>{
  if(!drag || drag.id !== e.pointerId) return
  const dx = e.clientX - drag.origin
  if(Math.abs(dx)>6) moved = true
  drag.offset = Math.max(0,Math.min(dx,drag.limit))
  start.style.setProperty('--offset',`${drag.offset}px`)
})
start.addEventListener('pointerup', e=>{
  if(!drag || drag.id !== e.pointerId) return
  const complete = drag.offset >= drag.limit*.75
  reset()
  if(complete) launch()
})
start.addEventListener('lostpointercapture',reset)
start.addEventListener('pointercancel',reset)
start.addEventListener('click', e=>{
  // После перетаскивания браузер также может отправить click.
  if(!moved || e.detail === 0) launch()
})
