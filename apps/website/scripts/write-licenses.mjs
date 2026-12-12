// @ts-check
// Writes public/licenses.txt, served at /licenses.txt: the license texts of the fonts the site ships.
// The output is generated and gitignored; `pnpm sync` runs this before dev, build and typecheck.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'https://github.com/ahmedsabryfr/LaQta'

const FONTS = ['@fontsource/jetbrains-mono', '@fontsource-variable/schibsted-grotesk']

const parts = [
  `laqta.org is open source under the Apache License 2.0.
See ${REPO}/blob/HEAD/LICENSE, ${REPO}/blob/HEAD/NOTICE
and ${REPO}/blob/HEAD/THIRD_PARTY_NOTICES.md.

The fonts served by this site are third-party software under the SIL Open Font License 1.1:`,
]

for (const name of FONTS) {
  const pkgJsonPath = require.resolve(`${name}/package.json`)
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'))
  const licensePath = path.join(path.dirname(pkgJsonPath), 'LICENSE')
  let text
  try {
    text = readFileSync(licensePath, 'utf8').replace(/\r\n/g, '\n').trim()
  } catch {
    console.error(`write-licenses: no LICENSE file for ${name} at ${licensePath}`)
    process.exit(1)
  }
  const source = pkg.homepage ?? pkg.repository?.url ?? ''
  parts.push(`${'='.repeat(72)}\n${name} ${pkg.version}\nLicense: ${pkg.license}\nSource: ${source}\n${'='.repeat(72)}\n\n${text}`)
}

writeFileSync(path.join(root, 'public/licenses.txt'), `${parts.join('\n\n')}\n`)
console.log('licenses.txt written')
