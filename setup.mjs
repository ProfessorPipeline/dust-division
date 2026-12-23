import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
if (!existsSync('node_modules/.package-lock.json')) {
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, 'install', '--include=dev', '--no-audit', '--no-fund'],
    { stdio: 'inherit' },
  )
}
