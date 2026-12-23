import { build } from 'esbuild'
import fs from 'node:fs'
const js = (
  await build({ entryPoints: ['client.ts'], bundle: true, write: false, minify: true, target: 'es2022' })
).outputFiles[0].text
const font = (name, style) =>
  fs
    .readFileSync('node_modules/@fontsource/' + name + '/files/' + name + '-latin-' + style + '.woff2')
    .toString('base64')
const page = fs
  .readFileSync('screen.html', 'utf8')
  .replace('/*STYLE*/', () => fs.readFileSync('hud/style.css', 'utf8'))
  .replace(
    'PREVIEWS',
    Array.from(
      { length: 8 },
      (_, i) =>
        '.arena[data-map="' +
        i +
        '"] .thumb{background-image:url(data:image/jpeg;base64,' +
        fs.readFileSync('arenas/previews/arena' + i + '.jpg').toString('base64') +
        ')}',
    ).join(''),
  )
  .replace('COVER', fs.readFileSync('title.jpg').toString('base64'))
  .replace('TITLEFONT', font('barlow-condensed', '900-italic'))
  .replace('BODYFONT', font('barlow', '700-normal'))
  .replace('/*GAME*/', () => js.replace(/<\/script/gi, '<\\/script'))
fs.writeFileSync('index.html', page)
await build({
  entryPoints: ['network/server.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  external: ['ws', 'cannon-es'],
  outfile: 'server.mjs',
})
