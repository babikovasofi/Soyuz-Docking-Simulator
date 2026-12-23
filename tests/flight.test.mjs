import {PerspectiveCamera,Vector3} from 'three'
import {approachTone,bearing} from '../src/instruments.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,deflection} from '../src/flight.ts'

test('РУД: разгон, свободный дрейф и встречное торможение по каждой оси',()=>{
  for(const key of ['x','y','z']){
    const f=new Flight()
    const start=f.position.clone()
    f.rud[key]=-1
    f.advance(10)
    assert.ok(Math.abs(f.velocity.length()-.4)<1e-9)
    assert.ok(Math.abs(start.distanceTo(f.position)-2)<1e-9)
    f.rud[key]=0
    f.advance(1)
    assert.ok(Math.abs(start.distanceTo(f.position)-2.4)<1e-9)
    f.rud[key]=1
    f.advance(10)
    assert.ok(f.velocity.length()<1e-9)
  }
})
test('РУО: удержание, плавное торможение и стабилизация нового положения',()=>{
  for(const key of ['x','y','z']){
    const f=new Flight()
    const origin=f.attitude.clone()
    f.ruo[key]=1
    f.advance(2.1)
    assert.ok(Math.abs(f.angular[key]*180/Math.PI-2.4)<1e-8)
    f.ruo[key]=0
    f.advance(.1)
    assert.ok(f.angular[key]>0)
    f.advance(3)
    assert.equal(f.angular[key],0)
    const stop=f.attitude.clone()
    f.advance(5)
    assert.ok(f.attitude.angleTo(stop)<1e-6 && origin.angleTo(stop)>.02)
  }
})
test('РУО: после полного хода игровой ручки корабль доворачивает и останавливается без сноса',()=>{
  for(const axis of ['x','y','z']) for(const sign of [-1,1]){
    const f=new Flight()
    f.ruo[axis]=sign*.74
    f.advance(2)
    const release=f.attitude.clone()
    f.ruo[axis]=0
    f.advance(.8)
    assert.ok(f.angular[axis]*sign>0)
    f.advance(.2)
    assert.ok(Math.abs(f.angular[axis]*sign*180/Math.PI-.05)<1e-8)
    const coast=f.attitude.clone()
    f.advance(.7)
    assert.ok(Math.abs(coast.angleTo(f.attitude)*180/Math.PI-.035)<1e-6)
    f.advance(.2)
    assert.equal(f.angular[axis],0)
    const degrees=release.angleTo(f.attitude)*180/Math.PI
    assert.ok(degrees>.47 && degrees<.48)
    assert.equal(f.velocity.lengthSq(),0)
  }
})
test('РУО: короткое нажатие не вызывает долгого дрейфа, встречная команда прерывает свободный ход',()=>{
  const f=new Flight()
  f.ruo.x=.74
  f.advance(.05)
  f.ruo.x=0
  f.advance(.13)
  assert.equal(f.angular.x,0)
  f.ruo.y=.74
  f.advance(2)
  f.ruo.y=.02
  f.advance(1)
  assert.ok(f.angular.y>0)
  f.ruo.y=-.74
  f.advance(.06)
  assert.ok(f.angular.y<0)
  f.ruo.y=0
  f.advance(.1)
  assert.equal(f.angular.lengthSq(),0)
})
test('После поворота тяга направлена вдоль носа, дрейф не поворачивается',()=>{
  const f=new Flight()
  f.attitude.setFromAxisAngle(f.ruo.set(0,1,0),Math.PI/2)
  f.ruo.setScalar(0)
  f.rud.z=-1
  f.advance(1)
  f.rud.z=0
  f.ruo.y=1
  f.advance(10)
  assert.ok(Math.abs(f.position.x-.23)<1e-8)
})
test('Частота кадров не меняет траекторию',()=>{
  function run(fps){
    const f=new Flight()
    f.rud.z=-1
    f.ruo.x=.7
    f.ruo.z=.2
    for(let i=0;i<fps*10;i++) f.advance(1/fps)
    f.ruo.setScalar(0)
    for(let i=0;i<fps;i++) f.advance(1/fps)
    assert.ok(f.angular.x>0 && f.angular.z===0)
    return f
  }
  const a=run(30),b=run(144)
  assert.ok(a.position.distanceTo(b.position)<1e-5)
  assert.ok(a.attitude.angleTo(b.attitude)<1e-6)
})
test('Мягкая зона у центра и сохранение полной тяги',()=>{
  assert.equal(deflection(4,125),0)
  assert.ok(deflection(10,125)<.04)
  assert.equal(deflection(60,125),1)
})
test('После отпускания РУД боковой дрейф сохраняется по инерции',()=>{
  const f=new Flight()
  f.rud.x=1
  f.advance(1)
  f.rud.x=0
  const drift=f.velocity.x
  assert.ok(drift>.03)
  f.advance(10)
  assert.ok(Math.abs(f.velocity.x-drift)<1e-9)
  assert.ok(f.position.x>.65)
})
function inbound(){
  const f=new Flight()
  f.position.set(0,0,.1)
  f.attitude.identity()
  f.velocity.z=-.1
  return f
}
test('Сближение с 20 метров, захват и стягивание',()=>{
  const f=inbound()
  f.position.z=20
  f.advance(171)
  assert.equal(f.phase,'approach')
  f.advance(29.1)
  assert.equal(f.phase,'capture')
  f.advance(4)
  assert.equal(f.phase,'docked')
})
test('Проверяются скорость, снос, угол и попадание головки, а не только камеры',()=>{
  for(const [setup,reason] of [
    [f=>f.position.x=.31,'мимо'],
    [f=>f.velocity.z=-.18,'быстро'],
    [f=>f.velocity.x=.04,'снос'],
    [f=>f.attitude.setFromAxisAngle(f.ruo.set(0,0,1),.1),'выровнен'],
    [f=>{f.attitude.setFromAxisAngle(f.ruo.set(0,1,0),.11);f.ruo.setScalar(0)},'мимо']
  ]){
    const f=inbound()
    setup(f)
    f.advance(6)
    assert.equal(f.phase,'failed')
    assert.ok(f.stop.includes(reason),f.stop)
  }
})

test('Полный заход со 150 м с ручными коррекциями и торможением по цвету скорости',()=>{
  const f=new Flight()
  assert.equal(f.position.z,150)
  // Начальная ориентация YXZ. Гасим крен, затем тангаж и рыскание.
  for(const [axis,angle] of [['z',.12],['x',-.245],['y',-.19]]){
    f.ruo[axis]=Math.sign(angle)*.7
    f.advance(Math.abs(angle)*180/Math.PI/.8)
    f.ruo[axis]=0
    f.advance(1.6)
    assert.equal(f.angular[axis],0)
  }
  for(const axis of ['x','y']){
    const direction=-Math.sign(f.position[axis])
    const duration=Math.sqrt(Math.abs(f.position[axis])/.04)
    f.rud[axis]=direction
    f.advance(duration)
    f.rud[axis]=-direction
    f.advance(duration)
    f.rud[axis]=0
  }
  f.rud.z=-1
  f.advance(45)
  f.rud.z=0
  for(let i=0;i<240 && approachTone(f)==='ok';i++) f.advance(.25)
  assert.equal(approachTone(f),'warn')
  f.advance(1.5)
  f.rud.z=1
  f.advance(42)
  f.rud.z=0
  assert.equal(approachTone(f),'ok')
  f.advance(60)
  assert.equal(f.phase,'docked',f.stop)
})

test('Оранжевое предупреждение предшествует опасной скорости',()=>{
  const f=inbound()
  f.velocity.z=-.5
  f.position.z=7
  f.advance(.1)
  assert.equal(approachTone(f),'warn')
  f.advance(9)
  assert.equal(approachTone(f),'danger')
})

test('При поиске видна стрелка вниз и вправо, при наведении — точная проекция мишени',()=>{
  const f=new Flight()
  const camera=new PerspectiveCamera(15,1,.04,300)
  camera.position.set(0,.96,153)
  camera.quaternion.copy(f.attitude)
  const edge=bearing(camera,new Vector3())
  assert.ok(edge.outside && edge.x>0 && edge.y>0)
  assert.ok(Math.abs(Math.hypot(edge.x,edge.y)-83)<1e-8)
  camera.quaternion.identity()
  const center=bearing(camera,new Vector3())
  assert.ok(!center.outside && Math.hypot(center.x,center.y)<1e-8)
  camera.position.x=2
  const side=bearing(camera,new Vector3())
  assert.ok(!side.outside && side.x<0)
})

test('У каждой причины неудачи есть действие для следующего захода',()=>{
  for(const [setup,hint] of [
    [f=>f.position.x=.31,/X и Y/],
    [f=>f.velocity.z=-.18,/тормозить/],
    [f=>f.velocity.x=.04,/снизь/],
    [f=>f.attitude.setFromAxisAngle(new Vector3(0,0,1),.1),/Правой/],
    [f=>{f.position.z=.0001;f.angular.z=.02},/вращения/],
    [f=>f.position.z=301,/заново/]
  ]){
    const f=inbound()
    setup(f)
    f.advance(6)
    assert.equal(f.phase,'failed')
    assert.match(f.result,hint)
  }
})

test('Мягкое касание на 0,013 м/с ведёт к захвату и стягиванию',()=>{
  const f=inbound()
  f.position.set(.01,-.01,.013)
  f.velocity.z=-.013
  f.advance(.5)
  assert.equal(approachTone(f),'ok')
  f.advance(.6)
  assert.equal(f.phase,'capture')
  f.advance(4)
  assert.equal(f.phase,'docked')
})

test('Остановка и удаление у конуса не вызывают захват',()=>{
  for(const speed of [0,.02]){
    const f=inbound()
    f.position.z=0
    f.velocity.z=speed
    f.advance(1)
    assert.equal(f.phase,'approach')
  }
})
