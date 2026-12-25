import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock } from '../src/discord/activity'
import { picture, readPresence } from '../src/discord/presence'

const user = { id: '123456789012345678', avatar: 'a1b2c3d4e5f6a7b8', avatar_decoration_data: { asset: 'a_1234567890abcdef' } }
const read = (data: object) => readPresence({ discord_user: user, ...data })

test('every status Discord has, and offline for anything else', () => {
  for (const status of ['online', 'idle', 'dnd', 'offline']) assert.equal(read({ discord_status: status })?.status, status)
  assert.equal(read({ discord_status: 'online', active_on_discord_mobile: true })?.status, 'mobile')
  assert.equal(read({ discord_status: 'online', active_on_discord_mobile: true, active_on_discord_desktop: true })?.status, 'online')
  assert.equal(read({ discord_status: 'online', activities: [{ type: 1, name: 'Twitch' }] })?.status, 'streaming')
  for (const odd of [undefined, null, 7, 'away']) assert.equal(read({ discord_status: odd })?.status, 'offline')
})

test('an account Lanyard does not know shows nothing', () => {
  for (const data of [undefined, null, {}, [], 'x', { discord_user: { id: '1' } }]) assert.equal(readPresence(data), null)
})

test('a custom status is not mistaken for an activity', () => {
  const presence = read({
    activities: [
      { type: 4, name: 'Custom Status', state: 'hi' },
      { type: 0, name: 'Minecraft' },
    ],
  })
  assert.equal(presence?.custom?.text, 'hi')
  assert.equal(presence?.activity?.name, 'Minecraft')
})

test('odd and hostile values are dropped, never loaded', () => {
  for (const value of ['https://evil.example/x.png', '../../x', 'mp:external/a/../../"onerror', 'javascript:alert(1)', 5, null])
    assert.equal(picture(value, '383226320970055681'), null)
  assert.equal(picture('123', 'not an id'), null)
  const presence = readPresence({ discord_user: { ...user, avatar: '../../evil', avatar_decoration_data: { asset: 'x"y' } }, activities: 'nope' })
  assert.deepEqual([presence?.avatar, presence?.decoration, presence?.activity], [null, null, null])
  assert.equal(read({ activities: [{ type: 0, name: 'x'.repeat(5000) }] })?.activity?.name.length, 128)
})

test('the public badges and the server tag, and nothing somebody made up', () => {
  const of = (more: object) => readPresence({ discord_user: { ...user, ...more } })
  const names = (flags: unknown) => of({ public_flags: flags })?.badges.map(({ label }) => label)
  assert.deepEqual(names(128), ['HypeSquad Brilliance'])
  assert.deepEqual(names(2 ** 22 + 2 ** 17 + 2 ** 9 + 2 ** 45), ['Active Developer', 'Early Verified Bot Developer', 'Early Supporter'])
  for (const odd of [undefined, null, '128', -128, 1.5, Number.NaN, 2 ** 60]) assert.deepEqual(names(odd), [], String(odd))

  const guild = { identity_enabled: true, identity_guild_id: '234567890123456789', badge: '0123456789abcdef0123456789abcdef', tag: 'TAG' }
  assert.equal(of({ primary_guild: guild })?.tag?.text, 'TAG')
  for (const odd of [{ identity_enabled: false }, { identity_enabled: null }, { badge: '../x' }, { identity_guild_id: 'a/b' }, { tag: '' }])
    assert.equal(of({ primary_guild: { ...guild, ...odd } })?.tag, null, JSON.stringify(odd))
  assert.equal(of({})?.tag, null)
})

test('times read like Discord shows them', () => {
  assert.deepEqual([0, 5000, 65000, 3725000, -10].map(clock), ['0:00', '0:05', '1:05', '1:02:05', '0:00'])
})
