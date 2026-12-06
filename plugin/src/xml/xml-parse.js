// Parser XML mínimo y sin dependencias, para leer los FCP XML que exporta Premiere.
// No pretende cubrir todo XML: soporta elementos, atributos, texto, comentarios,
// declaraciones y las entidades habituales. Funciona igual en Node y en UXP.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return String.fromCodePoint(n);
    }
    return ENTITIES[code] ?? m;
  });
}

// Devuelve el nodo raíz: { tag, attrs, children: [], text }.
export function parseXml(source) {
  const root = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;

  let m;
  while ((m = re.exec(source)) !== null) {
    const current = stack[stack.length - 1];
    if (m[1] !== undefined) {
      current.text += m[1];
    } else if (m[2] !== undefined) {
      if (stack.length === 1 || stack[stack.length - 1].tag !== m[2]) {
        throw new Error(`XML mal formado: cierre </${m[2]}> sin apertura`);
      }
      stack.pop();
    } else if (m[3] !== undefined) {
      const node = { tag: m[3], attrs: parseAttrs(m[4] || ''), children: [], text: '' };
      current.children.push(node);
      if (m[5] !== '/') stack.push(node);
    } else if (m[6] !== undefined) {
      current.text += decodeEntities(m[6]);
    }
    // Comentarios, declaraciones y DOCTYPE se ignoran.
  }

  if (stack.length !== 1) throw new Error(`XML mal formado: <${stack[stack.length - 1].tag}> sin cerrar`);
  return root;
}

function parseAttrs(src) {
  const attrs = {};
  const re = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(src)) !== null) attrs[m[1]] = decodeEntities(m[2] ?? m[3]);
  return attrs;
}

// Primer hijo con ese nombre, o null.
export function child(node, tag) {
  return node.children.find((c) => c.tag === tag) ?? null;
}

// Todos los descendientes con ese nombre, en orden de documento.
export function descendants(node, tag, out = []) {
  for (const c of node.children) {
    if (c.tag === tag) out.push(c);
    descendants(c, tag, out);
  }
  return out;
}

// Texto del hijo indicado (o null si no existe).
export function childText(node, tag) {
  const c = child(node, tag);
  return c ? c.text.trim() : null;
}

// Escapa texto para incluirlo en XML.
export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
