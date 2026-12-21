import {RadioCalls} from './radio'
import type { Flight } from './flight'

const button=document.querySelector<HTMLButtonElement>('#sound')!
const dialog=document.querySelector('dialog')!
const calls=new RadioCalls()
const clips=new Map<string,Promise<AudioBuffer>>()
let context:AudioContext | undefined
let muted=false
let scene:'home'|'intro'|'flight'|'end'='home'
let phase:Flight['phase']='approach'
let generation=0
let radio:AudioBufferSourceNode | undefined
let latch:AudioBufferSourceNode | undefined
let loop:ReturnType<typeof play> | undefined
let jets:GainNode | undefined
let firing=false

function load(name:string){
  const audio=context!
  if(!clips.has(name)){
    const request=fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`)
      .then(response=>{
        if(!response.ok) throw Error(name)
        return response.arrayBuffer()
      }).then(data=>audio.decodeAudioData(data))
    clips.set(name,request)
    request.catch(()=>clips.delete(name))
  }
  return clips.get(name)!
}

function play(buffer:AudioBuffer,volume:number,repeat=false){
  const audio=context!
  const source=audio.createBufferSource()
  const gain=audio.createGain()
  gain.gain.value=volume
  source.buffer=buffer
  source.loop=repeat
  source.connect(gain).connect(audio.destination)
  source.start()
  return {source,gain}
}

function level(node:GainNode|undefined,value:number,time=.04){
  if(node && context) node.gain.setTargetAtTime(value,context.currentTime,time)
}

function interrupt(){
  generation++
  if(radio){
    radio.onended=null
    radio.stop()
    radio=undefined
  }
}

// Не проигрываем запоздалый доклад поверх более свежего события.
function say(name:string,reply?:string){
  interrupt()
  if(!context || muted) return
  const id=generation
  const start=context.currentTime
  void load(name).then(buffer=>{
    if(id!==generation || context!.currentTime-start>2) return
    radio=play(buffer,.76).source
    radio.onended=()=>{
      radio=undefined
      if(reply) say(reply)
    }
  }).catch(()=>{})
}

function background(){
  if(!context || muted) return
  const home=scene==='home'
  void load(home?'orbit':'cabin').then(buffer=>{
    if(home!==(scene==='home') || loop || muted) return
    loop=play(buffer,0,true)
    level(loop.gain,home ? .17 : .115,.45)
  }).catch(()=>{})
  if(!home && !jets){
    void load('jets').then(buffer=>{
      if(!jets && !muted) jets=play(buffer,firing ? .22 : 0,true).gain
    }).catch(()=>{})
  }
}

function pause(){
  if(!context) return
  if(document.hidden || dialog.open || muted) void context.suspend().catch(()=>{})
  else void context.resume().catch(()=>{})
}

function enable(){
  if(muted || !window.AudioContext) return
  if(!context){
    try { context=new AudioContext() } catch { return }
  }
  pause()
  background()
  button.setAttribute('aria-pressed','true')
  button.title='Выключить звук'
}

button.onclick=()=>{
  if(!context || muted){
    muted=false
    enable()
  } else {
    muted=true
    interrupt()
    latch?.stop()
    pause()
    button.setAttribute('aria-pressed','false')
    button.title='Включить звук'
  }
}
document.addEventListener('visibilitychange',pause)
new MutationObserver(pause).observe(dialog,{attributes:true,attributeFilter:['open']})
// Браузер разрешает запуск музыки после действия пользователя.
for(const event of ['pointerdown','keydown']){
  document.addEventListener(event,e=>{
    if(!context && !button.contains(e.target as Node)) enable()
  },true)
}

export function setScene(next:typeof scene){
  interrupt()
  latch?.stop()
  latch=undefined
  firing=false
  level(jets,0)
  if((scene==='home')!==(next==='home')){
    if(loop){
      level(loop.gain,0,.15)
      loop.source.stop(loop.source.context.currentTime+1)
      loop=undefined
    }
  }
  scene=next
  if(next==='intro') enable()
  else background()
  if(next==='intro' && context && !muted){
    for(const name of ['moscow','reply','start']) void load(name).catch(()=>{})
  }
  if(next==='flight'){
    phase='approach'
    calls.reset(context?.currentTime??0)
    say('start')
    if(context && !muted){
      for(const name of ['d140','outside','visible','latch','contact','confirmed']) void load(name).catch(()=>{})
    }
  }
}

export function introRadio(){
  say('moscow','reply')
}

export function flightSound(f:Flight){
  if(scene!=='flight') return
  const thrust=f.phase==='approach' && (f.rud.lengthSq()>0 || f.ruo.lengthSq()>0)
  if(firing!==thrust){
    firing=thrust
    level(jets,firing ? .22 : 0)
  }
  if(phase!==f.phase){
    phase=f.phase
    if(phase==='capture'){
      say('contact')
      const id=generation
      if(context && !muted) void load('latch').then(buffer=>{
        if(id===generation) latch=play(buffer,.58).source
      }).catch(()=>{})
    } else {
      setScene('end')
      if(phase==='docked') say('confirmed')
    }
    return
  }
}

export function telemetryRadio(f:Flight,mark:{x:number,y:number,outside:boolean}){
  if(scene!=='flight' || !context || context.state!=='running' || muted) return
  const name=calls.update(f,mark,context.currentTime,!!radio)
  if(name) say(name)
}
