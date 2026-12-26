// Runs the API and the web app together. Ctrl-C stops both.
import { spawn } from 'node:child_process'

const children = ['@sitecord/api', '@sitecord/web'].map((name) =>
  spawn('npm', ['run', 'dev', '-w', name], { stdio: 'inherit' }),
)
const stop = () => children.forEach((c) => c.kill('SIGTERM'))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
children.forEach((c) => c.on('exit', stop))
