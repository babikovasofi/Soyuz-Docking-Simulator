import {RadioCalls} from './radio'
import type { Flight } from './flight'

const button=document.querySelector<HTMLButtonElement>('#sound')!
const dialog=document.querySelector('dialog')!
const calls=new RadioCalls()
const clips=new Map<string,Promise<AudioBuffer>>()
let context:AudioContext | undefined
let flightBus:GainNode | undefined
let ambience:GainNode | undefined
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
    const request=fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3?v=7`)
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
  source.connect(gain).connect(repeat ? ambience! : flightBus!)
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
    level(ambience,1,.18)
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
    // На время доклада приглушаем кабину и двигатели, но не сам голос.
    level(ambience,.45,.025)
    radio.onended=()=>{
      radio=undefined
      level(ambience,1,.18)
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

function updateSoundButton(){
  const playing=!muted && context?.state==='running'
  button.setAttribute('aria-pressed',String(playing))
  button.title=playing?'Выключить звук':'Включить звук'
}

// В Safari стандартный режим auto может заглушать Web Audio на телефоне.
function playbackSession(){
  const session=(navigator as Navigator & {audioSession?:{type:string}}).audioSession
  try {
    if(session && session.type==='auto') session.type='playback'
  } catch {
    // Без Audio Session API продолжаем использовать обычный Web Audio.
  }
}

function pause(){
  if(!context) return
  if(document.hidden || muted){
    void context.suspend().catch(updateSoundButton)
    return
  }
  // Меню и полёт делят один аудиовыход. В обучении слышны только кнопки.
  level(flightBus,dialog.open?0:1,.01)
  if(context.state!=='running') void context.resume().catch(updateSoundButton)
}

function enable(){
  if(muted || document.hidden || !window.AudioContext) return
  playbackSession()
  if(!context){
    try { context=new AudioContext() } catch { return }
    flightBus=context.createGain()
    flightBus.connect(context.destination)
    ambience=context.createGain()
    ambience.connect(flightBus)
    context.onstatechange=updateSoundButton
  }
  pause()
  background()
  updateSoundButton()
}

button.onclick=()=>{
  if(!context || muted || context.state!=='running'){
    muted=false
    enable()
    clickSound()
  } else {
    stopSlide()
    muted=true
    interrupt()
    latch?.stop()
    pause()
    updateSoundButton()
  }
}
document.addEventListener('visibilitychange',pause)
window.addEventListener('pageshow',pause)
window.addEventListener('focus',pause)
new MutationObserver(pause).observe(dialog,{attributes:true,attributeFilter:['open']})
// Браузер разрешает запуск музыки после действия пользователя.
for(const event of ['pointerdown','pointerup','touchend','keydown']){
  document.addEventListener(event,e=>{
    if(button.contains(e.target as Node) || muted) return
    if(!context) enable()
    else if(context.state!=='running') enable()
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

let slide:{tone:OscillatorNode,gain:GainNode} | undefined

function uiAudio(){
  if(!muted && !document.hidden) return context
}

function clickSound(){
  const audio=uiAudio()
  if(!audio) return
  const t=audio.currentTime
  const tone=audio.createOscillator()
  const gain=audio.createGain()
  tone.type='triangle'
  tone.frequency.setValueAtTime(1160,t)
  tone.frequency.exponentialRampToValueAtTime(310,t+.033)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.12,t+.002)
  gain.gain.exponentialRampToValueAtTime(.0001,t+.055)
  tone.connect(gain).connect(audio.destination)
  tone.start()
  tone.stop(t+.06)
}

export function slideSound(progress:number){
  const audio=uiAudio()
  if(!audio) return
  const t=audio.currentTime
  const frequency=210*2**(progress*1.6)
  if(!slide){
    const tone=audio.createOscillator()
    const gain=audio.createGain()
    gain.gain.value=0
    tone.frequency.value=frequency
    tone.connect(gain).connect(audio.destination)
    tone.start()
    slide={tone,gain}
  }
  slide.tone.frequency.setTargetAtTime(frequency,t,.035)
  const volume=slide.gain.gain
  volume.cancelScheduledValues(t)
  volume.setTargetAtTime(.045,t,.012)
  volume.setTargetAtTime(0,t+.045,.045)
}

export function stopSlide(){
  if(!slide || !context) return
  const t=context.currentTime
  slide.gain.gain.cancelScheduledValues(t)
  slide.gain.gain.setTargetAtTime(0,t,.015)
  slide.tone.stop(t+.09)
  slide=undefined
}

document.addEventListener('pointerdown',e=>{
  if(e.button===0 && e.target instanceof Element && e.target.closest('button:enabled:not(#sound)')) clickSound()
},true)
document.addEventListener('click',e=>{
  // Клавиатура и экранные дикторы могут активировать кнопку без pointerdown.
  if(e.detail===0 && e.target instanceof Element && e.target.closest('button:enabled:not(#sound)')) clickSound()
},true)
