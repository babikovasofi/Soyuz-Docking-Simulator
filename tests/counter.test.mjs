import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../counter/worker.mjs'

const origin = 'https://soyuzdock.ru'
const endpoint = 'https://counter.example/view'

test('Счётчик хранит только день и число открытий. Публичный ответ не раскрывает статистику.', async () => {
  const DB = new DatabaseSync(':memory:')
  DB.exec(readFileSync(new URL('../counter/schema.sql', import.meta.url), 'utf8'))
  const post = {method:'POST', headers:{origin}}
  for (const [url, options, status] of [
    [endpoint, {}, 404],
    [endpoint + '?id=1', post, 404],
    [endpoint, {method:'POST'}, 403],
    [endpoint, {...post, headers:{origin:'https://example.com'}}, 403],
    [endpoint, {...post, body:'unexpected'}, 400],
  ]) {
    const response = await worker.fetch(new Request(url,options),{DB})
    assert.equal(response.status,status)
  }
  assert.equal(DB.prepare('SELECT total FROM summary').get().total,0)
  for (const body of [null, new Blob([]), null]) {
    const response = await worker.fetch(new Request(endpoint,{...post,body}),{DB})
    assert.equal(response.status,204)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin)
    assert.equal(response.headers.has('Set-Cookie'),false)
    assert.equal(await response.text(),'')
  }
  assert.deepEqual(DB.prepare('PRAGMA table_info(daily_views)').all().map(row=>row.name),['day','views'])
  DB.exec("INSERT INTO daily_views VALUES (date('now','+3 hours','-1 day'), 4), (date('now','+3 hours','-8 days'), 5)")
  const report=DB.prepare('SELECT * FROM summary').get()
  assert.equal(report.today,3)
  assert.equal(report.yesterday,4)
  assert.equal(report.last_7_days,7)
  assert.equal(report.total,12)
  DB.close()
})
