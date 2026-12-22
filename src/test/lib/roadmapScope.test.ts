import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('records both proposed roadmap decisions for review', () => {
  const readme = readFileSync('Readme.md', 'utf8')
  expect(readme).toContain('Desktop (Tauri):** Defer')
  expect(readme).toContain('CLI (stellar-cli integration):** Defer')
  expect(readme).toContain('for maintainer review')
})
