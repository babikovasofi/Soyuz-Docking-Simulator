import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Flight} from '../src/flight.ts'
import {distances,RadioCalls} from '../src/radio.ts'

const mark={x:20,y:0,outside:false}
function flight(){
  const f=new Flight()
  const calls=new RadioCalls()
  calls.reset(0)
  return {f,calls,at:(t,busy=false)=>calls.update(f,mark,t,busy)}
}

test('Дальность звучит один раз за заход и не повторяется при отходе',()=>{
  const {f,at,calls}=flight()
  f.tipSpeed.z=f.velocity.z=-.1
  let t=10
  for(const d of distances){
    f.tip.z=d
    assert.equal(at(t),'d'+d)
    f.tip.z=d+1
    at(t+1)
    f.tip.z=d
    assert.notEqual(at(t+2),'d'+d)
    assert.ok(existsSync(new URL('../public/audio/d'+d+'.mp3',import.meta.url)))
    t+=10
  }
  calls.reset(t)
  f.tip.z=140
  assert.equal(at(t+6),'d140')
})

test('Оператор видит положение мишени и докладывает фактическую скорость',()=>{
  const {f,at,calls}=flight()
  assert.equal(at(4),undefined)
  assert.equal(at(5),'visible')
  assert.equal(at(14),undefined)
  assert.equal(at(16),'right')
  f.velocity.z=-.27
  assert.equal(at(28),'v3')
  f.velocity.z=.12
  assert.equal(at(40),'away')
  assert.equal(calls.update(f,{...mark,y:-40},52,false),'up')
})

test('Занятый канал не накапливает доклады. При захвате канал свободен для экипажа',()=>{
  const {f,at}=flight()
  f.velocity.z=f.tipSpeed.z=-1
  f.tip.z=140
  assert.equal(at(10,true),undefined)
  f.tip.z=130
  assert.equal(at(14),'visible')
  f.tip.z=120
  assert.equal(at(19),'d120')
  f.tip.z=5
  assert.equal(at(23),'brake')
  f.phase='capture'
  assert.equal(at(30),undefined)
})
