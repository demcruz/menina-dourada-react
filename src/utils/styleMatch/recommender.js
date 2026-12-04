import { getProductCategory } from '../productCategory';
import { colorFamiliesOf } from '../../config/styleMatch/colorFamilies';
import { findOption, selectedOptions } from './quizEngine';

/**
 * Motor de recomendação do Style Match — determinístico, sem IA.
 * Só usa atributos reais do catálogo (nome, tags, descrição, cor, tamanho, estoque)
 * e só devolve motivos para sinais que de fato casaram.
 */

const FIELD_POINTS = { nome: 3, tags: 2, descricao: 1 };
const FIELD_LABEL = { nome: 'no nome', tags: 'nas características', descricao: 'na descrição' };
const COLOR_POINTS = 2;
const INFERIOR_TERMS = ['legging', 'short', 'bermuda', 'calca'];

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
 * Procura o radical `keyword` (já sem acento) e devolve a palavra original
 * encontrada (ex.: "sustentacao" → "sustentação"), ou null.
 */
function findTerm(field, keyword) {
  const kw = normalizar(keyword).trim();
  if (!kw) return null;
  let from = 0;
  while (from <= field.norm.length) {
    const pos = field.norm.indexOf(kw, from);
    if (pos < 0) return null;
    const before = field.norm[pos - 1];
    // O radical precisa começar no início de uma palavra ("top" não casa com "laptop")
    if (!isWordChar(before)) {
      let start = field.map[pos];
      let end = field.map[pos + kw.length - 1] + 1;
      while (start > 0 && isWordChar(field.original[start - 1])) start--;
      while (end < field.original.length && isWordChar(field.original[end])) end++;
      return field.original.slice(start, end).trim();
    }
    from = pos + 1;
  }
  return null;
}

/** Tamanhos de uma variação, normalizados ("Único - 1.90cm" → "UNICO"). */
export function variationSizes(v) {
  const raw = Array.isArray(v?.tamanho) ? v.tamanho : v?.tamanho != null ? [v.tamanho] : [];
  return raw
    .map((t) => normalizar(t).toUpperCase().trim())
    .filter(Boolean)
    .map((t) => (t.startsWith('UNICO') ? 'UNICO' : t));
}

const hasStock = (v) => (Number(v?.estoque) || 0) > 0;
export const stockVariations = (p) => (Array.isArray(p?.variacoes) ? p.variacoes.filter(hasStock) : []);
export const isAvailable = (p) => Boolean(p) && p.ativo !== false && stockVariations(p).length > 0;
const totalStock = (p) => stockVariations(p).reduce((s, v) => s + (Number(v.estoque) || 0), 0);
const priceOf = (v) => {
  const n = Number(v?.precoVenda);
  return Number.isFinite(n) ? n : Infinity;
};

const variationFitsSize = (v, size) => {
  if (!size) return true;
  const sizes = variationSizes(v);
  return sizes.includes(size) || sizes.includes('UNICO');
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

/** Pontua um produto. Cada opção conta uma vez (pelo melhor campo). */
export function scoreProduct(product, signals, variations) {
  const fields = productFields(product);
  let score = 0;
  const reasons = [];

  for (const group of signals.keywordGroups) {
    let best = null;
    for (const kw of group.keywords) {
      for (const f of group.fields) {
        const term = findTerm(fields[f], kw);
        if (term && (!best || FIELD_POINTS[f] > best.points)) best = { term, field: f, points: FIELD_POINTS[f], keyword: kw };
      }
    }
    if (best) {
      score += best.points;
      reasons.push({ type: 'keyword', optionId: group.optionId, term: best.term, field: best.field, text: `${capitalize(best.term)} (${FIELD_LABEL[best.field]})` });
    }
  }

  if (signals.colorFamily) {
    const v = variations.find((x) => colorFamiliesOf(x.cor).includes(signals.colorFamily));
    if (v) {
      score += COLOR_POINTS;
      reasons.push({ type: 'color', cor: v.cor, text: `Cor: ${v.cor}` });
    }
  }

  if (signals.size && variations.some((v) => variationSizes(v).includes(signals.size))) {
    reasons.push({ type: 'size', size: signals.size, text: `Tamanho ${signals.size} na grade` });
  }

  return { score, reasons };
}

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** Variação a exibir: a que casa com cor e tamanho; senão a mais barata em estoque. */
export function pickDisplayVariation(variations, { colorFamily, size } = {}) {
  const bySize = variations.filter((v) => variationFitsSize(v, size));
  const pool = bySize.length ? bySize : variations;
  const byColor = colorFamily ? pool.filter((v) => colorFamiliesOf(v.cor).includes(colorFamily)) : [];
  const candidates = byColor.length ? byColor : pool;
  return [...candidates].sort((a, b) => priceOf(a) - priceOf(b))[0] || null;
}

/**
 * Até `limit` produtos da categoria do quiz.
 * @returns {{ items: Array<{product, score, matched, reasons, displayVariation, sizeNeedsCheck}>, fallback: boolean }}
 */
export function recommend({ quiz, answers, products, limit = 3 }) {
  if (!quiz || !Array.isArray(products)) return { items: [], fallback: true };
  const signals = collectSignals(quiz, answers || {});

  const ranked = [];
  products.forEach((product, order) => {
    if (!isAvailable(product) || getProductCategory(product) !== quiz.category) return;
    const variations = stockVariations(product).filter((v) => variationFitsSize(v, signals.size));
    if (variations.length === 0) return; // tamanho pedido sem estoque
    const { score, reasons } = scoreProduct(product, signals, variations);
    const displayVariation = pickDisplayVariation(variations, signals);
    ranked.push({
      product,
      score,
      matched: score > 0,
      reasons,
      displayVariation,
      sizeNeedsCheck: Boolean(signals.size) && variationSizes(displayVariation).length > 1,
      stock: totalStock(product),
      order,
    });
  });

  ranked.sort((a, b) => b.score - a.score || b.stock - a.stock || a.order - b.order);
  const seen = new Set();
  const items = [];
  for (const r of ranked) {
    const key = r.product.id || r.product.nome;
    if (seen.has(key)) continue;
    seen.add(key);
    const { stock, order, ...item } = r;
    items.push(item);
    if (items.length >= limit) break;
  }
  return { items, fallback: items.length === 0 };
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
 * Sugestões para completar o look, sempre de produtos disponíveis e
 * diferentes dos recomendados. Volta vazia quando a regra não tem produto.
 */
export function crossSell({ quiz, answers, products, excludeIds = [], limit }) {
  if (!quiz?.crossSell || !Array.isArray(products)) return [];
  const max = limit ?? quiz.crossSell.max ?? 2;
  const signals = collectSignals(quiz, answers || {});
  const exclude = new Set(excludeIds);

  const eligible = (p) => isAvailable(p) && !exclude.has(p.id) && stockVariations(p).some((v) => variationFitsSize(v, signals.size));
  const toItem = (p) => {
    const variations = stockVariations(p).filter((v) => variationFitsSize(v, signals.size));
    return { product: p, displayVariation: pickDisplayVariation(variations, signals) };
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
