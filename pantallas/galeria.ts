// Al terminar, arma `capturas/index.html`: todas las pantallas en todos los tamaños, para mirarlas de una pasada.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { MEDIDAS } from './medidas';

export default function galeria() {
  const medidas = MEDIDAS.filter((m) => existsSync(`capturas/${m.nombre}`));
  const pantallas = [...new Set(medidas.flatMap((m) => readdirSync(`capturas/${m.nombre}`)))].sort();
  const filas = pantallas.map((p) => {
    const fotos = medidas
      .filter((m) => existsSync(`capturas/${m.nombre}/${p}`))
      .map((m) => `<figure><a href="${m.nombre}/${p}"><img src="${m.nombre}/${p}" height="${m.tipo === 'celu' ? 420 : 260}" loading="lazy" alt=""></a><figcaption>${m.nombre}</figcaption></figure>`);
    return `<h2>${p.replace('.png', '')}</h2><div>${fotos.join('')}</div>`;
  });
  writeFileSync(
    'capturas/index.html',
    `<!doctype html><html lang="es-AR"><meta charset="utf-8"><title>Capturas</title><style>body{font:16px system-ui;margin:24px;background:#eee}div{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end}figure{margin:0}img{display:block;border:1px solid #999}figcaption{font-size:13px;margin-top:4px}</style><h1>Capturas de pantallas</h1>${filas.join('')}</html>`,
  );
}
