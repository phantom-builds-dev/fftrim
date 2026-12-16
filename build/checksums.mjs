import { createHash } from 'crypto'
import { createReadStream } from 'fs'
import { readdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { pipeline } from 'stream/promises'

const DIST = 'dist'
const OUTPUT = join(DIST, 'SHA256SUMS.txt')
const ARTIFACT = /\.(exe|AppImage|zip|msi|deb)$/

// dist/ keeps the builds of earlier versions and test builds. Only the builds of
// the version in package.json are part of this release. See artifactName in
// electron-builder.yml.
const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))
const RELEASE_PREFIX = `${name}-${version}-`
const isRelease = (file) =>
    file.startsWith(RELEASE_PREFIX) && ARTIFACT.test(file) && !/-test\./.test(file)

async function sha256(filePath) {
    const hash = createHash('sha256')
    await pipeline(createReadStream(filePath), hash)
    return hash.digest('hex')
}

const entries = await readdir(DIST, { withFileTypes: true })
const artifacts = entries
    .filter((e) => e.isFile() && isRelease(e.name))
    .map((e) => e.name)
    .sort()

if (artifacts.length === 0) {
    console.error(`No release artifacts for ${version} in ${DIST}/ — run a build first.`)
    process.exit(1)
}

// Two spaces between hash and name is the sha256sum format, so the file works
// with `sha256sum -c` unmodified.
const lines = []
for (const name of artifacts) {
    const digest = await sha256(join(DIST, name))
    lines.push(`${digest}  ${name}`)
    console.log(`${digest}  ${name}`)
}

await writeFile(OUTPUT, lines.join('\n') + '\n', 'utf8')
console.log(`\nWrote ${OUTPUT}`)
