/**
 * Núcleo do Style Match compartilhado entre o site e a leads-coupons-lambda.
 * ATENÇÃO: este arquivo é copiado sem alteração para
 * meninadourada_backend_lambda/leads-coupons-lambda/style-match/profile-core.mjs
 * pelo script scripts/sync-style-match-config.mjs. Não use imports aqui.
 */

// ─── Tamanho por variante ────────────────────────────────────────────────────
const STANDARD_SIZES = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG'];

const upperNoAccents = (s) =>
  String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

/** Tamanhos de uma variação, normalizados ("Único - 1.90cm" → "UNICO"). */
export function variationSizes(v) {
  const raw = Array.isArray(v && v.tamanho) ? v.tamanho : v && v.tamanho != null ? [v.tamanho] : [];
  return raw
    .map(upperNoAccents)
    .filter(Boolean)
    .map((t) => (t.startsWith('UNICO') ? 'UNICO' : t));
}

const inStock = (v) => (Number(v && v.estoque) || 0) > 0;

/**
 * Disponibilidade de um tamanho no produto, validada por variante:
 *  - 'confirmed': existe variante com estoque só desse tamanho (estoque é dele);
 *  - 'shared':    o tamanho está numa variante com vários tamanhos e um estoque só
 *                 (não dá para garantir que a peça em estoque é desse tamanho);
 *  - 'agnostic':  o produto não tem grade P–XXG (ex.: "Único", medidas de canga);
 *  - 'none':      o tamanho não está em nenhuma variante com estoque.
 * Sem tamanho pedido: 'any' se houver estoque, senão 'none'.
 */
export function sizeAvailability(product, size) {
  const variations = (Array.isArray(product && product.variacoes) ? product.variacoes : []).filter(inStock);
  if (!size) return variations.length ? 'any' : 'none';
  let shared = false;
  let hasGrade = false;
  for (const v of variations) {
    const grade = variationSizes(v).filter((s) => STANDARD_SIZES.includes(s));
    if (grade.length) hasGrade = true;
    if (grade.length === 1 && grade[0] === size) return 'confirmed';
    if (grade.includes(size)) shared = true;
  }
  if (shared) return 'shared';
  return hasGrade || variations.length === 0 ? 'none' : 'agnostic';
}

/** Variantes com estoque que atendem ao tamanho no nível de disponibilidade dado. */
export function variationsForSize(product, size, level) {
  const variations = (Array.isArray(product && product.variacoes) ? product.variacoes : []).filter(inStock);
  if (!size || level === 'any' || level === 'agnostic') return variations;
  return variations.filter((v) => {
    const grade = variationSizes(v).filter((s) => STANDARD_SIZES.includes(s));
    return level === 'confirmed' ? grade.length === 1 && grade[0] === size : grade.includes(size);
  });
}

/** Opção escolhida para uma pergunta (ou null). */
export function findOption(question, optionId) {
  if (!question || !Array.isArray(question.options)) return null;
  return question.options.find((o) => o.id === optionId) || null;
}

/** Todas as perguntas respondidas com uma opção válida da própria pergunta. */
export function isCompleteAnswers(quiz, answers) {
  if (!quiz || !answers || typeof answers !== 'object') return false;
  return quiz.questions.every((q) => findOption(q, answers[q.id]) !== null);
}

/**
 * Perfil determinístico: soma os pesos das opções escolhidas.
 * Empate: vale a pergunta de maior tieBreakPriority que favoreça só parte dos
 * empatados; persistindo, a ordem de quiz.profiles.
 * @returns {string} id de um perfil existente
 */
export function resolveProfile(quiz, answers) {
  const ids = quiz.profiles.map((p) => p.id);
  const scores = Object.fromEntries(ids.map((id) => [id, 0]));

  for (const q of quiz.questions) {
    const opt = findOption(q, answers ? answers[q.id] : undefined);
    const weights = (opt && opt.profileWeights) || {};
    for (const id of Object.keys(weights)) {
      if (id in scores) scores[id] += Number(weights[id]) || 0;
    }
  }

  const max = Math.max(...ids.map((id) => scores[id]));
  let tied = ids.filter((id) => scores[id] === max);
  if (tied.length === 1) return tied[0];

  const byPriority = quiz.questions
    .map((q, index) => ({ q, index }))
    .sort((a, b) => (b.q.tieBreakPriority || 0) - (a.q.tieBreakPriority || 0) || a.index - b.index)
    .map(({ q }) => q);

  for (const q of byPriority) {
    const opt = findOption(q, answers ? answers[q.id] : undefined);
    const weights = (opt && opt.profileWeights) || {};
    const favored = tied.filter((id) => (Number(weights[id]) || 0) > 0);
    if (favored.length === 1) return favored[0];
    if (favored.length > 1) tied = favored;
  }
  return tied[0];
}
