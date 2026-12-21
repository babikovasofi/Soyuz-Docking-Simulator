import {text} from './locale.ts'
import { Euler, Quaternion, Vector3, MathUtils } from 'three'

// Команды в осях корпуса. Прибор смотрит вдоль −Z.
// Первые несколько пикселей компенсируют дрожание пальца.
// Оставшийся ход плавно переходит от точной коррекции к полной тяге.
export function deflection(pixels:number,width:number){
  const travel=Math.max(55,width*.38)
  const dead=Math.max(5,travel*.10)
  const u=MathUtils.clamp((pixels-dead)/(travel-dead),0,1)
  return u*(.16+.84*u)
}

const reach=3
const latchTime=3.5
export class Flight {
  // position — положение условной осевой точки при соосном корабле.
  readonly tip=new Vector3()
  readonly tipSpeed=new Vector3()
  private arm=new Vector3()
  phase:'approach'|'capture'|'docked'|'failed'='approach'
  private captureTime=0
  private capturePosition=new Vector3()
  private captureAttitude=new Quaternion()
  private aligned=new Quaternion()
  private seated=new Vector3(0,0,-.55)
  result=''
  constructor(){
    this.measure()
  }

  private measure(){
    this.arm.set(0,0,-reach).applyQuaternion(this.attitude)
    this.tip.copy(this.position).add(this.arm)
    this.tip.z+=reach
    this.tipSpeed.copy(this.angular).applyQuaternion(this.attitude).cross(this.arm).add(this.velocity)
  }

  private fail(reason:string,hint:string){
    this.phase='failed'
    this.stop=reason
    this.result=hint
  }

  private contact(){
    const miss=Math.hypot(this.tip.x,this.tip.y)
    const drift=Math.hypot(this.tipSpeed.x,this.tipSpeed.y)
    const closing=-this.tipSpeed.z
    const angle=MathUtils.radToDeg(this.attitude.angleTo(this.aligned))
    // Учебные пределы, не паспортные допуски ССВП.
    const rate=MathUtils.radToDeg(this.angular.length())
    const fmt=(n:number,digits=2)=>n.toFixed(digits).replace('.',text(',','.'))
    if(miss>.28) this.fail(text('Штанга прошла мимо конуса','Probe missed the cone'),text(`Смещение ${fmt(miss)} м. Левой ручкой сведи X и Y к нулю, затем погаси дрейф встречной тягой.`,
      `Offset: ${fmt(miss)} m. Zero X and Y with the left stick, then use opposite thrust to stop the drift.`))
    else if(closing>.15+1e-8) this.fail(text('Слишком быстрое сближение','Approach too fast'),text(`Скорость касания — ${fmt(closing,3)} м/с. Предел — 0,15 м/с. Начни тормозить раньше кнопкой «−» или клавишей Q.`,
      `Contact speed: ${fmt(closing,3)} m/s. Limit: 0.15 m/s. Brake earlier with − or Q.`))
    else if(angle>4) this.fail(text('Корабль не выровнен','Misaligned spacecraft'),text(`Отклонение ${fmt(angle,1)}°. Правой ручкой сведи тангаж и рыскание к нулю. Убери крен кнопками ↶ и ↷.`,
      `Error: ${fmt(angle,1)}°. Use the right stick to zero pitch and yaw. Correct roll with ↶ and ↷.`))
    else if(rate>.5) this.fail(text('Корабль ещё вращался','Still rotating'),text(`При касании ${fmt(rate,2)}°/с. Отпусти правую ручку раньше и дождись остановки вращения.`,
      `Rotation at contact: ${fmt(rate,2)}°/s. Release the right stick earlier and wait for rotation to stop.`))
    else if(drift>.03) this.fail(text('Боковой снос','Lateral drift'),text(`Снос ${fmt(drift,3)} м/с. Дай встречную тягу левой ручкой и снизь снос до 0,03 м/с или меньше.`,
      `Drift: ${fmt(drift,3)} m/s. Apply opposite thrust with the left stick to reduce drift to 0.03 m/s or less.`))
    else {
      this.phase='capture'
      this.capturePosition.copy(this.position)
      this.captureAttitude.copy(this.attitude)
      this.velocity.setScalar(0)
      this.angular.setScalar(0)
    }
  }

  private pull(dt:number){
    this.captureTime+=dt
    const fraction=MathUtils.smoothstep(this.captureTime,.6,latchTime)
    this.position.lerpVectors(this.capturePosition,this.seated,fraction)
    this.attitude.slerpQuaternions(this.captureAttitude,this.aligned,fraction)
    this.measure()
    if(this.captureTime>=latchTime){
      this.phase='docked'
      this.stop=text('Стыковка завершена','Docking complete')
    }
  }

  get message(){
    if(this.phase==='capture') return this.captureTime<.6?text('Захват','Capture'):text('Стягивание','Retracting probe')
    return this.stop
  }

  get brakeDistance(){
    const speed=Math.max(0,-this.velocity.z)
    return Math.max(0,(speed*speed-.10**2)/(.08*Math.max(.1,1-this.attitude.x**2*2-this.attitude.y**2*2)))
  }

  position = new Vector3(.65,-.35,150)
  velocity = new Vector3()
  attitude = new Quaternion().setFromEuler(new Euler(.245,.19,-.12,'YXZ'))
  angular = new Vector3()
  rud = new Vector3()
  ruo = new Vector3()
  stop = ''
  private elapsed = 0
  private axis = new Vector3()
  private rotation = new Quaternion()

  // Ориентир из SoyCOM для аналогового контура, не калибровка МС.
  private rate(input:number){
    const u=Math.abs(input)
    const degrees=u<.06 ? 0 : u<.7 ? .8*(u-.06)/.64 : .8+1.6*(u-.7)/.3
    return MathUtils.degToRad(Math.sign(input)*degrees)
  }

  advance(seconds:number){
    // Дробим интервал для расчёта тяги при одновременном развороте.
    const dt=1/120
    this.elapsed+=seconds
    while(this.elapsed+1e-10>=dt && !this.stop){
      this.elapsed-=dt
      if(this.phase==='capture'){
        this.pull(dt)
        continue
      }
      for(const key of ['x','y','z'] as const){
        const limit=MathUtils.degToRad(4)*dt
        const delta=this.rate(this.ruo[key])-this.angular[key]
        this.angular[key]+=MathUtils.clamp(delta,-limit,limit)
      }
      const speed=this.angular.length()
      if(speed>0){
        this.axis.copy(this.angular).normalize()
        this.rotation.setFromAxisAngle(this.axis,speed*dt)
        this.attitude.multiply(this.rotation).normalize()
      }
      const acceleration=this.axis.copy(this.rud).multiplyScalar(.04).applyQuaternion(this.attitude)
      this.position.addScaledVector(this.velocity,dt).addScaledVector(acceleration,.5*dt*dt)
      this.velocity.addScaledVector(acceleration,dt)
      this.measure()
      if(this.tip.z<=0 && this.tipSpeed.z<0) this.contact()
      else if(this.position.length()>300) this.fail(text('Корабль удалился от МКС','Out of range'),text('До станции больше 300 м. Начни заново и проверь направление тяги.',
      `Over 300 m from the ISS. Restart and check the thrust direction.`))
    }
  }
}
