/**
 * Famílias de cor usadas pelo quiz, a partir dos valores reais do campo `cor`
 * das variações (ex.: "Preto", "Verde Militar", "MULTICOLORIDO", "Rosa / Azul").
 * Termos sem acento e em minúsculas. O termo mais longo vence
 * ("verde militar" → terrosos antes de "verde" → vibrantes).
 */
export const COLOR_FAMILY_LABELS = {
  neutras: 'tons neutros',
  vibrantes: 'cores vibrantes',
  estampadas: 'estampas',
  terrosos: 'tons terrosos',
};

const TERMS = {
  neutras: ['preto e branco', 'off white', 'preto', 'branco', 'branca', 'nude', 'bege', 'cinza', 'creme'],
  vibrantes: ['azul royal', 'roxo uva', 'roxo eros', 'vermelho', 'vermelha', 'laranja', 'amarelo', 'rosa', 'roxo', 'azul', 'verde', 'pink', 'lilas', 'coral'],
  estampadas: ['multicolorido', 'multicolor', 'estampado', 'estampada', 'estampa', 'tropical', 'floral'],
  terrosos: ['verde militar', 'verde musgo', 'terracota', 'caramelo', 'castanho', 'mostarda', 'marsala', 'marrom', 'vinho', 'cafe'],
};

const ORDERED = Object.entries(TERMS)
  .flatMap(([family, terms]) => terms.map((term) => ({ term, family })))
  .sort((a, b) => b.term.length - a.term.length);

const normalizar = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Famílias presentes em um valor de cor. Um valor pode ter mais de uma
 * ("Rosa / Azul" → vibrantes; "Marrom/ castanho" → terrosos).
 * @returns {string[]}
 */
export function colorFamiliesOf(cor) {
  let resto = normalizar(cor);
  const found = new Set();
  for (const { term, family } of ORDERED) {
    if (resto.includes(term)) {
      found.add(family);
      resto = resto.split(term).join(' '); // termo usado não casa de novo como parte menor
    }
  }
  return [...found];
}
