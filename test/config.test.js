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

test('the viewer listens on all IPv4 interfaces by default and honors HOST', () => {
  const env = { PENPOT_ORIGIN: 'https://penpot.example.com' }
  assert.equal(readConfig(env).host, '0.0.0.0')
  assert.equal(readConfig({ ...env, HOST: '127.0.0.1' }).host, '127.0.0.1')
})
