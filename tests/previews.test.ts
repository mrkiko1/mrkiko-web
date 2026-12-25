import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { content } from '@me/content'
import { folder as own } from '../scripts/folder'

const folder = new URL('previews/', own)
const names = content.sections.flatMap(({ projects }) => projects.map(({ preview }) => preview.file))

test('every preview has a picture and both films, and nothing is left over', () => {
  assert.deepEqual(readdirSync(folder).sort(), names.flatMap((name) => ['av1.mp4', 'avif', 'hevc.mp4'].map((kind) => `${name}.${kind}`)).sort())
})

test('previews stay light', () => {
  const kilobytes = (file: string) => statSync(new URL(file, folder)).size / 1024
  for (const name of names) {
    assert.ok(kilobytes(`${name}.avif`) < 80, `${name}'s picture is ${kilobytes(`${name}.avif`).toFixed(0)} KB`)
    for (const kind of ['av1', 'hevc'])
      assert.ok(kilobytes(`${name}.${kind}.mp4`) < 1400, `${name}'s ${kind} film is ${kilobytes(`${name}.${kind}.mp4`).toFixed(0)} KB`)
  }
})

test('a film has the colours of its picture', () => {
  for (const name of names)
    for (const kind of ['avif', 'av1.mp4', 'hevc.mp4']) {
      const file = readFileSync(new URL(`${name}.${kind}`, folder))
      // primaries, transfer and matrix: 13 is sRGB. With 1 there, Apple shows the darks of a film darker than those of a picture.
      const at = file.indexOf('nclx')
      assert.deepEqual(
        [4, 6, 8].map((skip) => file.readUInt16BE(at + skip)),
        [1, 13, 1],
        `${name}.${kind}`,
      )
    }
})

test("Apple's hardware can play every film", () => {
  for (const name of names) {
    const film = readFileSync(new URL(`${name}.hevc.mp4`, folder))
    // the second byte of the decoder's configuration ends in the profile: 1 and 2 are Main and Main 10, 4 needs software
    const profile = (film[film.indexOf('hvcC') + 5] ?? 0) & 0x1f
    assert.ok(profile === 1 || profile === 2, `${name} is encoded with profile ${profile}`)
  }
})
