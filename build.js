import {build} from 'esbuild'
import fs from 'node:fs'
const js=(await build({entryPoints:['game.js'],bundle:true,write:false,minify:true})).outputFiles[0].text
const font=(name,style)=>fs.readFileSync('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+style+'.woff2').toString('base64')
fs.writeFileSync('index.html',fs.readFileSync('screen.html','utf8').replace('COVER',fs.readFileSync('title.jpg').toString('base64')).replace('LEVELS',fs.readFileSync('levels.png').toString('base64')).replace('TITLEFONT',font('barlow-condensed','900-italic')).replace('BODYFONT',font('barlow','700-normal')).replace('/*GAME*/',()=>js.replaceAll('</script','<\\/script')))
