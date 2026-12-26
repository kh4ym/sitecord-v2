// Runs the API and the web app together. Ctrl-C stops both.
import { spawn } from 'node:child_process'

// The web app always uses 5180, so a PORT set by other tools must not reach the API.
const env = { ...process.env, API_PORT: process.env.API_PORT ?? '4000' }
env.PORT = env.API_PORT

const children = ['@sitecord/api', '@sitecord/web'].map((name) =>
  spawn('npm', ['run', 'dev', '-w', name], { stdio: 'inherit', env }),
)
const stop = () => children.forEach((c) => c.kill('SIGTERM'))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
children.forEach((c) => c.on('exit', stop))
