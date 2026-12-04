/**
 * Núcleo do Style Match compartilhado entre o site e a leads-coupons-lambda.
 * ATENÇÃO: este arquivo é copiado sem alteração para
 * meninadourada_backend_lambda/leads-coupons-lambda/style-match/profile-core.mjs
 * pelo script scripts/sync-style-match-config.mjs. Não use imports aqui.
 */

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
