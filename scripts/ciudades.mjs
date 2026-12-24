// Genera public/ciudades.tsv a partir de los volcados de GeoNames (CC BY 4.0).
// Uso: node scripts/ciudades.mjs cities5000.txt admin1CodesASCII.txt
// Columnas: nombre, región, país (ISO), latitud, longitud, zona IANA, población, otros nombres.
import { readFileSync, writeFileSync } from 'node:fs'

const [ciudades, regiones] = process.argv.slice(2)
const filas = (ruta) => readFileSync(ruta, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'))
const region = new Map(filas(regiones).map(([codigo, nombre]) => [codigo, nombre]))
const latino = /^[\p{Script=Latin}\s.'’-]+$/u

const salida = filas(ciudades)
  .filter((c) => c[17] && !['PPLX', 'PPLH', 'PPLQ', 'PPLW'].includes(c[7]))
  .map((c) => {
    const poblacion = Number(c[14])
    // Los otros nombres permiten buscar «Londres» o «Pekín»; solo en ciudades grandes, por tamaño.
    const otros = poblacion >= 200_000 ? c[3].split(',').filter((n) => latino.test(n) && n !== c[1]) : []
    return [c[1], region.get(`${c[8]}.${c[10]}`) ?? '', c[8], (+c[4]).toFixed(4), (+c[5]).toFixed(4), c[17], poblacion, otros.join('|')]
  })
  .sort((a, b) => b[6] - a[6])

writeFileSync('public/ciudades.tsv', salida.map((f) => f.join('\t')).join('\n'))
console.log(`${salida.length} ciudades`)
