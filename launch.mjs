import { readFileSync } from 'node:fs'

try {
  const { current } = JSON.parse(readFileSync(new URL('./.hook-lock.json', import.meta.url), 'utf8'))
  if (!/^[a-f0-9]{64}$/.test(current.hash)) throw Error()
  await import('./snapshots/' + current.hash + '/runner.js')
} catch {
  console.error('Unable to load the active hooks. Run hooks doctor.')
  process.exitCode = 2
}
