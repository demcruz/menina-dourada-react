import { getProductCategory } from '../productCategory';
import { colorFamiliesOf } from '../../config/styleMatch/colorFamilies';
import { findOption, selectedOptions, sizeAvailability, variationsForSize, variationSizes } from './quizEngine';

export { variationSizes };

/**
 * Motor de recomendação do Style Match — determinístico, sem IA.
 * Só usa atributos reais do catálogo (nome, tags, descrição, cor, tamanho e
 * estoque por variante) e só devolve motivos para sinais que de fato casaram.
 *
 * Regras de validação:
 *  - Menção negada ("sem bojo", "não tem bojo") não conta como atributo; se for a
 *    única menção a algo que a cliente pediu, o produto sai da recomendação.
 *  - A mesma evidência (mesmo termo) conta uma vez só, mesmo que duas respostas a peçam.
 *  - Com tamanho informado, só entra como recomendação o produto com variante em
 *    estoque daquele tamanho. Variante com vários tamanhos e um estoque só vai para
 *    "confirme o tamanho"; "Único" não é tratado como o tamanho pedido.
 */

const FIELD_POINTS = { nome: 3, tags: 2, descricao: 1 };
const FIELD_LABEL = { nome: 'no nome', tags: 'nas características', descricao: 'na descrição' };
const COLOR_POINTS = 2;
const INFERIOR_TERMS = ['legging', 'short', 'bermuda', 'calca'];
// Palavra de negação até duas palavras antes do termo: "sem bojo", "não tem bojo", "(sem bojo)"
const NEGATION_RE = /(?:^|[^a-z0-9])(?:sem|nao|nenhum|nenhuma|livre de)(?:\s+[a-z0-9]+){0,2}\s*[([]?\s*$/;

/** Texto sem acento e minúsculo, com mapa de posição para o texto original. */
function normalizeWithMap(text) {
  const original = String(text ?? '');
  let norm = '';
  const map = [];
  for (let i = 0; i < original.length; i++) {
    const piece = original[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (let k = 0; k < piece.length; k++) {
      norm += piece[k];
      map.push(i);
    }
  }
  return { original, norm, map };
}

export const normalizar = (s) => normalizeWithMap(s).norm;

const isWordChar = (ch) => /[\p{L}\p{N}]/u.test(ch || '');

/**
 * Procura o radical `keyword` (sem acento) no campo.
 * @returns {{ term: string } | { negated: true } | null}
 *   term: palavra original da primeira menção afirmativa (ex.: "sustentação");
 *   negated: só existem menções negadas ("sem bojo").
 */
export function findTerm(field, keyword) {
  const kw = normalizar(keyword).trim();
  if (!kw) return null;
  let from = 0;
  let negated = false;
  while (from <= field.norm.length) {
    const pos = field.norm.indexOf(kw, from);
    if (pos < 0) break;
    from = pos + 1;
    if (isWordChar(field.norm[pos - 1])) continue; // "top" não casa com "laptop"
    if (NEGATION_RE.test(field.norm.slice(Math.max(0, pos - 30), pos))) {
      negated = true;
      continue;
    }
    let start = field.map[pos];
    let end = field.map[pos + kw.length - 1] + 1;
    while (start > 0 && isWordChar(field.original[start - 1])) start--;
    while (end < field.original.length && isWordChar(field.original[end])) end++;
    return { term: field.original.slice(start, end).trim() };
  }
  return negated ? { negated: true } : null;
}

const hasStock = (v) => (Number(v?.estoque) || 0) > 0;
export const stockVariations = (p) => (Array.isArray(p?.variacoes) ? p.variacoes.filter(hasStock) : []);
export const isAvailable = (p) => Boolean(p) && p.ativo !== false && stockVariations(p).length > 0;
const totalStock = (p) => stockVariations(p).reduce((s, v) => s + (Number(v.estoque) || 0), 0);
const priceOf = (v) => {
  const n = Number(v?.precoVenda);
  return Number.isFinite(n) ? n : Infinity;
};

function productFields(p) {
  return {
    nome: normalizeWithMap(p.nome),
    tags: normalizeWithMap(Array.isArray(p.tags) ? p.tags.join(' · ') : p.tags),
    descricao: normalizeWithMap(p.descricao),
  };
}

/** Sinais das respostas: palavras-chave por opção, família de cor e tamanho. */
export function collectSignals(quiz, answers) {
  const keywordGroups = [];
  let colorFamily = null;
  let size = null;
  for (const { question, option } of selectedOptions(quiz, answers)) {
    const m = option.match || {};
    if (Array.isArray(m.keywords) && m.keywords.length > 0) {
      keywordGroups.push({ questionId: question.id, optionId: option.id, keywords: m.keywords, fields: m.fields || ['nome', 'tags', 'descricao'] });
    }
    if (m.colorFamily && !colorFamily) colorFamily = m.colorFamily;
    if (m.size && question.id === quiz.sizeQuestionId) size = m.size;
  }
  return { keywordGroups, colorFamily, size };
}

/**
 * Pontua um produto. Cada evidência (termo) conta uma vez; menção negada não conta.
 * @returns {{ score, reasons, conflict }} conflict = o produto nega algo que a cliente pediu
 */
export function scoreProduct(product, signals, variations, sizeStatus) {
  const fields = productFields(product);
  let score = 0;
  const reasons = [];
  const usedTerms = new Set();
  let conflict = false;

  for (const group of signals.keywordGroups) {
    let best = null;
    let negatedOnly = false;
    for (const kw of group.keywords) {
      for (const f of group.fields) {
        const hit = findTerm(fields[f], kw);
        if (!hit) continue;
        if (hit.negated) { negatedOnly = true; continue; }
        if (!best || FIELD_POINTS[f] > best.points) best = { term: hit.term, field: f, points: FIELD_POINTS[f] };
      }
    }
    if (best) {
      const key = normalizar(best.term);
      if (usedTerms.has(key)) continue; // mesma evidência já contada por outra resposta
      usedTerms.add(key);
      score += best.points;
      reasons.push({ type: 'keyword', optionId: group.optionId, term: best.term, field: best.field, text: `${capitalize(best.term)} (${FIELD_LABEL[best.field]})` });
    } else if (negatedOnly) {
      conflict = true; // ex.: pediu sustentação e a ficha diz "sem bojo"
    }
  }

  if (signals.colorFamily) {
    const v = variations.find((x) => colorFamiliesOf(x.cor).includes(signals.colorFamily));
    if (v) {
      score += COLOR_POINTS;
      reasons.push({ type: 'color', cor: v.cor, text: `Cor: ${v.cor}` });
    }
  }

  if (signals.size && sizeStatus === 'confirmed') {
    reasons.push({ type: 'size', size: signals.size, text: `Tamanho ${signals.size} disponível` });
  }

  return { score, reasons, conflict };
}

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** Variação a exibir: a que casa com a cor; senão a mais barata (entre as já filtradas por tamanho). */
export function pickDisplayVariation(variations, { colorFamily } = {}) {
  const byColor = colorFamily ? variations.filter((v) => colorFamiliesOf(v.cor).includes(colorFamily)) : [];
  const candidates = byColor.length ? byColor : variations;
  return [...candidates].sort((a, b) => priceOf(a) - priceOf(b))[0] || null;
}

const sortRanked = (list) => list.sort((a, b) => b.score - a.score || b.stock - a.stock || a.order - b.order);
const strip = ({ stock, order, ...item }) => item;

/**
 * @returns {{
 *   items: Array<{product, score, matched, reasons, displayVariation, sizeStatus}>,  // validados
 *   toConfirm: Array<...>,  // têm o tamanho na grade, com estoque compartilhado entre tamanhos
 *   fallback: boolean       // nenhum produto validado
 * }}
 */
export function recommend({ quiz, answers, products, limit = 3, confirmLimit = 2 }) {
  if (!quiz || !Array.isArray(products)) return { items: [], toConfirm: [], fallback: true };
  const signals = collectSignals(quiz, answers || {});

  const validated = [];
  const shared = [];
  const seen = new Set();
  products.forEach((product, order) => {
    if (!isAvailable(product) || getProductCategory(product) !== quiz.category) return;
    const key = product.id || product.nome;
    if (seen.has(key)) return;
    seen.add(key);

    const status = sizeAvailability(product, signals.size);
    if (status === 'none') return;
    if (signals.size && status === 'agnostic') return; // "Único" não é o tamanho pedido
    const variations = variationsForSize(product, signals.size, status);
    if (variations.length === 0) return;

    const { score, reasons, conflict } = scoreProduct(product, signals, variations, status);
    if (conflict) return; // a ficha nega algo que a cliente pediu
    const entry = {
      product,
      score,
      matched: score > 0,
      reasons,
      displayVariation: pickDisplayVariation(variations, signals),
      sizeStatus: signals.size ? status : null,
      stock: totalStock(product),
      order,
    };
    (status === 'shared' ? shared : validated).push(entry);
  });

  const items = sortRanked(validated).slice(0, limit).map(strip);
  const toConfirm = sortRanked(shared).slice(0, confirmLimit).map(strip);
  return { items, toConfirm, fallback: items.length === 0 };
}

/** Categorias da venda complementar: as da resposta (canga) ou as do quiz. */
function crossSellCategories(quiz, answers) {
  const fromAnswers = [];
  for (const { option } of selectedOptions(quiz, answers)) {
    for (const c of option.match?.crossSellCategories || []) if (!fromAnswers.includes(c)) fromAnswers.push(c);
  }
  return fromAnswers.length ? fromAnswers : quiz.crossSell?.categories || [];
}

const isInferiorPiece = (p) => {
  const nome = normalizar(p.nome);
  return !nome.includes('conjunto') && INFERIOR_TERMS.some((t) => nome.includes(t));
};

/**
 * Sugestões para completar o look, sempre de produtos disponíveis e diferentes
 * dos recomendados. Com tamanho informado, a peça precisa ter o tamanho validado
 * na variante, ou não ter grade de tamanho (ex.: canga). Volta vazia quando a
 * regra não tem produto.
 */
export function crossSell({ quiz, answers, products, excludeIds = [], limit }) {
  if (!quiz?.crossSell || !Array.isArray(products)) return [];
  const max = limit ?? quiz.crossSell.max ?? 2;
  const signals = collectSignals(quiz, answers || {});
  const exclude = new Set(excludeIds);

  const levelOf = (p) => sizeAvailability(p, signals.size);
  const eligible = (p) => {
    if (!isAvailable(p) || exclude.has(p.id)) return false;
    const level = levelOf(p);
    return signals.size ? level === 'confirmed' || level === 'agnostic' : level !== 'none';
  };
  const toItem = (p) => {
    const level = levelOf(p);
    const variations = variationsForSize(p, signals.size, level);
    return { product: p, displayVariation: pickDisplayVariation(variations, signals), sizeStatus: signals.size ? level : null };
  };
  const sortByStock = (list) =>
    list
      .map((p, order) => ({ p, order, stock: totalStock(p) }))
      .sort((a, b) => b.stock - a.stock || a.order - b.order)
      .map(({ p }) => p);

  if (quiz.crossSell.productType === 'inferior') {
    const pool = sortByStock(products.filter((p) => eligible(p) && getProductCategory(p) === quiz.category && isInferiorPiece(p)));
    return pool.slice(0, max).map(toItem);
  }

  // Uma fila por categoria; alterna entre elas ("Ambos" → biquíni, maiô, biquíni...)
  const queues = crossSellCategories(quiz, answers || {}).map((cat) =>
    sortByStock(products.filter((p) => eligible(p) && getProductCategory(p) === cat))
  );
  const result = [];
  const used = new Set();
  let added = true;
  while (result.length < max && added) {
    added = false;
    for (const q of queues) {
      while (q.length && used.has(q[0].id)) q.shift();
      if (q.length && result.length < max) {
        const p = q.shift();
        used.add(p.id);
        result.push(toItem(p));
        added = true;
      }
    }
  }
  return result;
}

/** Resposta de tamanho dada no quiz (P/M/G/GG), "duvida" ou null. */
export function sizeAnswerOf(quiz, answers) {
  if (!quiz?.sizeQuestionId) return null;
  const q = quiz.questions.find((x) => x.id === quiz.sizeQuestionId);
  const opt = findOption(q, answers?.[quiz.sizeQuestionId]);
  return opt ? opt.id : null;
}
