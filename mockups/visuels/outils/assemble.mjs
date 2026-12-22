// Bundles the mock-up into classic scripts, so that it opens from disk. From the repository root:
//   node mockups/visuels/outils/assemble.mjs
import { build } from 'vite'
import { writeFile } from 'node:fs/promises'
const result = await build({ configFile: false, logLevel: 'warn', build: { target: 'es2022', write: false,
  lib: { entry: 'mockups/visuels/src/maquette.js', name: 'Maquette', formats: ['iife'] } } })
await writeFile('mockups/visuels/maquette.js', '// Built by outils/assemble.mjs from src/. Do not edit.\n' + result[0].output[0].code)
