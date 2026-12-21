import type {Flight} from './flight'

export const distances=[140,130,120,110,100,90,80,70,60,50,40,30,20,15,12,10,8,6,5,4,3,2,1]

type Mark={x:number,y:number,outside:boolean}

function rate(speed:number){
  if(speed<-.01) return 'away'
  if(speed<=0) return 'stop'
  if(speed<.10) return 'slow'
  if(speed>2) return 'fast'
  const rounded=Math.round(speed*10)
  if(rounded<=10 || rounded===15 || rounded===20) return `v${rounded}`
  return 'closing'
}

function direction({x,y,outside}:Mark){
  if(outside) return 'outside'
  if(Math.hypot(x,y)<5) return 'center'
  if(Math.abs(x)>Math.abs(y)) return x<0?'left':'right'
  return y<0?'up':'down'
}

// Время идёт по часам аудиоконтекста, которые останавливаются на паузе.
export class RadioCalls {
  private step=0
  private next=0
  private last=new Map<string,number>()
  private turning=false
  private visible=false
  private previous=''

  reset(now:number){
    this.step=0
    this.next=now+5
    this.last.clear()
    this.turning=false
    this.visible=false
    this.previous=''
  }

  update(f:Flight,mark:Mark,now:number,busy:boolean){
    if(f.phase!=='approach') return
    const d=f.tip.z
    const speed=-f.velocity.z
    if(f.angular.length()>.005) this.turning=true
    const before=this.step
    while(this.step<distances.length && d<=distances[this.step]) this.step++
    if(busy || now<this.next || d<=0) return

    const report=(name:string,delay:number)=>{
      this.last.set(name,now)
      this.previous=name
      this.next=now+delay
      return name
    }
    const ready=(name:string,seconds:number)=>now-(this.last.get(name)??-Infinity)>=seconds
    if(speed>.15 && (d<1 || d-f.brakeDistance<Math.max(5,speed*2.7+.55)) && ready('brake',12)){
      return report('brake',4)
    }
    if(this.step>before && f.tipSpeed.z<0) return report('d'+distances[this.step-1],3)
    if(d<1 && speed>0 && !this.last.has('final')) return report('final',5)
    if(now<this.next+3 && this.previous) return
    if(!mark.outside && !this.visible){
      this.visible=true
      return report('visible',5)
    }
    if(this.turning && f.angular.length()<.0005 && ready('steady',45)){
      this.turning=false
      return report('steady',5)
    }

    const choices=[direction(mark),rate(speed)]
    if(Math.hypot(f.velocity.x,f.velocity.y)>.03) choices.unshift('drift')
    if(speed>.01) choices.push('closing')
    choices.push('manual','monitor')
    for(const name of choices){
      const cooldown=name==='manual'||name==='monitor'?65:30
      if(name!==this.previous && ready(name,cooldown)) return report(name,6)
    }
  }
}
