import {english,text} from './locale.ts'

type Goal='flight_start'|'tutorial_open'|'flight_retry'|'docking_success'|'docking_failure'|'github_click'|'effective_click'
type Queue=((...args:unknown[])=>void)&{a?:unknown[][],l?:number}
const browser=window as Window & {ym?:Queue,dataLayer?:unknown[],gtag?:Queue}
const id:string=english?import.meta.env.VITE_GA_ID:import.meta.env.VITE_YM_ID
let send:((goal:Goal)=>void)|undefined

function script(src:string){
  const tag=document.createElement('script')
  tag.async=true
  tag.src=src
  document.head.append(tag)
}

function start(){
  if(english){
    browser.dataLayer ??= []
    browser.gtag=function(){browser.dataLayer!.push(arguments)}
    browser.gtag('js',new Date())
    browser.gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false})
    send=goal=>browser.gtag?.('event',goal)
    script(`https://www.googletagmanager.com/gtag/js?id=${id}`)
  } else {
    const ym:Queue=(...args)=>{(ym.a??=[]).push(args)}
    ym.l=Date.now()
    browser.ym=ym
    ym(Number(id),'init',{webvisor:false,clickmap:false,trackLinks:false})
    send=goal=>browser.ym?.(Number(id),'reachGoal',goal)
    script(`https://mc.yandex.ru/metrika/tag.js?id=${id}`)
  }
}

export function track(goal:Goal){
  send?.(goal)
}

export function initAnalytics(){
  if(!id || !(english?/^G-[A-Z0-9]+$/:/^[1-9]\d+$/).test(id)) return
  const key=`soyuz.analytics.${id}`
  let saved:string|null=null
  try {saved=localStorage.getItem(key)} catch {return}

  const main=document.querySelector('main')!
  const settings=document.createElement('button')
  settings.className='privacy'
  settings.textContent=text('Аналитика','Analytics')
  const panel=document.createElement('div')
  panel.className='consent'
  panel.setAttribute('role','group')
  panel.setAttribute('aria-label',settings.textContent)
  const policy=document.createElement('a')
  policy.href=english?'https://policies.google.com/privacy':'https://yandex.ru/legal/confidential/'
  policy.target='_blank'
  policy.rel='noopener noreferrer'
  policy.textContent=text('Политика Яндекса','Google Privacy Policy')
  panel.append(text(
    'Разрешить Яндекс Метрике использовать cookies для статистики посещений и действий в игре? Можно играть без аналитики. ',
    'Allow Google Analytics to use cookies to measure visits and game events? You can play without analytics. '
  ),policy)
  for(const allow of [false,true]){
    const choice=document.createElement('button')
    choice.textContent=allow?text('Разрешить','Allow'):text('Отказаться','Decline')
    choice.onclick=()=>{
      try {localStorage.setItem(key,allow?'yes':'no')} catch {panel.hidden=true;return}
      panel.hidden=true
      if(allow && !send) start()
      if(!allow && send) location.reload()
    }
    panel.append(choice)
  }
  settings.onclick=()=>{panel.hidden=!panel.hidden}
  main.append(settings,panel)
  panel.hidden=saved!==null
  if(saved==='yes') start()

  document.addEventListener('approach',()=>track('flight_start'))
  for(const [selector,goal] of [
    ['#help','tutorial_open'],['#retry','flight_retry'],['#reset','flight_retry'],
    ['.source:not(.effective)','github_click'],['.effective','effective_click']
  ] as const){
    document.querySelector(selector)?.addEventListener('click',()=>track(goal))
  }
}
