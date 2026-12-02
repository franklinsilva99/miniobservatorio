/** Descarga de un gráfico SVG como imagen PNG, con título, como el ícono de descarga del observatorio. */

const PROPIEDADES = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'paint-order',
  'font-family', 'font-size', 'font-weight', 'text-transform'];

/** Copia del SVG con los estilos ya aplicados (las clases del portal no viajan con el archivo). */
function conEstilos(svg: SVGSVGElement): SVGSVGElement {
  const clon = svg.cloneNode(true) as SVGSVGElement;
  const orig = svg.querySelectorAll<SVGElement>('*'), copia = clon.querySelectorAll<SVGElement>('*');
  orig.forEach((el, k) => {
    const cs = getComputedStyle(el);
    PROPIEDADES.forEach(p => copia[k].style.setProperty(p, cs.getPropertyValue(p)));
    if (el instanceof SVGTextElement && cs.textTransform === 'uppercase') copia[k].textContent = (el.textContent ?? '').toUpperCase();
  });
  return clon;
}

export function descargarPng(svg: SVGSVGElement, nombre: string, titulo: string, subtitulo = '', escala = 2): void {
  const vb = svg.viewBox.baseVal, raiz = getComputedStyle(document.documentElement);
  const fondo = raiz.getPropertyValue('--surface').trim() || '#ffffff';
  const tinta = raiz.getPropertyValue('--ink').trim() || '#1e293b';
  const fuente = raiz.getPropertyValue('--font').trim() || 'sans-serif';
  const clon = conEstilos(svg);
  clon.setAttribute('width', String(vb.width));
  clon.setAttribute('height', String(vb.height));
  clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const img = new Image();
  img.onload = () => {
    const cab = subtitulo ? 52 : 34, m = 12;
    const lienzo = document.createElement('canvas');
    lienzo.width = (vb.width + 2 * m) * escala;
    lienzo.height = (vb.height + cab + m) * escala;
    const ctx = lienzo.getContext('2d');
    if (!ctx) return;
    ctx.scale(escala, escala);
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, vb.width + 2 * m, vb.height + cab + m);
    ctx.fillStyle = tinta;
    ctx.font = `800 15px ${fuente}`;
    ctx.fillText(titulo, m, 24);
    if (subtitulo) { ctx.font = `400 12px ${fuente}`; ctx.fillText(subtitulo, m, 42); }
    ctx.drawImage(img, m, cab, vb.width, vb.height);
    lienzo.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = nombre;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clon));
}
