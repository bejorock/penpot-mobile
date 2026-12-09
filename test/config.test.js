import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readConfig } from '../server/config.js'

test('the viewer requires an explicitly configured Penpot origin', () => {
  for (const env of [{}, { PENPOT_ORIGIN: '' }, { PENPOT_ORIGIN: ' ' }]) {
    assert.throws(() => readConfig(env), /Set PENPOT_ORIGIN/)
  }
  assert.equal(readConfig({ PENPOT_ORIGIN: 'https://penpot.example.com/' }).origin, 'https://penpot.example.com')
  assert.throws(() => readConfig({ PENPOT_ORIGIN: 'https://penpot.example.com/#/workspace' }), /must be an origin/)
})
