// Compiles the API, then keeps compiling and restarting it as files change.
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

const tsc = path.join(path.dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc')
const run = (...args) => spawn(process.execPath, args, { stdio: 'inherit' })

spawnSync(process.execPath, [tsc, '-b'], { stdio: 'inherit' })
const children = [
  run(tsc, '-b', '--watch', '--preserveWatchOutput'),
  run('--watch', '--enable-source-maps', '--env-file-if-exists=../../.env', 'dist/src/server.js'),
]
const stop = () => children.forEach((c) => c.kill('SIGTERM'))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
children.forEach((c) => c.on('exit', stop))
