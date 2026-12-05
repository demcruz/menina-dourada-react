import { findOption, isCompleteAnswers, resolveProfile, sizeAvailability, variationsForSize, variationSizes } from './profileCore';

export { findOption, isCompleteAnswers, resolveProfile, sizeAvailability, variationsForSize, variationSizes };

export const QUESTIONS_PER_QUIZ = 5;
const COLOR_FAMILIES = ['neutras', 'vibrantes', 'estampadas', 'terrosos'];
const MATCH_FIELDS = ['nome', 'tags', 'descricao'];
const SIZES = ['P', 'M', 'G', 'GG'];

/**
 * Valida uma configuração de quiz.
 * @returns {string[]} lista de problemas (vazia = válida)
 */
export function validateQuizConfig(quiz) {
  const errors = [];
  if (!quiz || typeof quiz !== 'object') return ['config ausente'];
  const where = `quiz ${quiz.id || '?'}`;

  if (!quiz.id) errors.push(`${where}: sem id`);
  if (!quiz.version) errors.push(`${where}: sem version`);
  if (!quiz.category) errors.push(`${where}: sem category`);
  if (!Array.isArray(quiz.profiles) || quiz.profiles.length === 0) {
    errors.push(`${where}: sem perfis`);
    return errors;
  }

  const profileIds = new Set();
  for (const p of quiz.profiles) {
    if (!p.id || profileIds.has(p.id)) errors.push(`${where}: perfil sem id ou repetido (${p.id})`);
    profileIds.add(p.id);
    if (!p.title || !p.description) errors.push(`${where}: perfil ${p.id} sem título/descrição`);
    if (!Array.isArray(p.tips) || p.tips.length === 0) errors.push(`${where}: perfil ${p.id} sem dicas`);
  }

  if (!Array.isArray(quiz.questions) || quiz.questions.length !== QUESTIONS_PER_QUIZ) {
    errors.push(`${where}: precisa de exatamente ${QUESTIONS_PER_QUIZ} perguntas`);
    return errors;
  }

  const questionIds = new Set();
  for (const q of quiz.questions) {
    if (!q.id || questionIds.has(q.id)) errors.push(`${where}: pergunta sem id ou repetida (${q.id})`);
    questionIds.add(q.id);
    if (!q.title) errors.push(`${where}: pergunta ${q.id} sem título`);
    if (!Array.isArray(q.options) || q.options.length < 2) {
      errors.push(`${where}: pergunta ${q.id} com menos de 2 opções`);
      continue;
    }
    const optionIds = new Set();
    for (const o of q.options) {
      if (!o.id || optionIds.has(o.id)) errors.push(`${where}: ${q.id} com opção sem id ou repetida (${o.id})`);
      optionIds.add(o.id);
      if (!o.label) errors.push(`${where}: ${q.id}.${o.id} sem rótulo`);
      for (const pid of Object.keys(o.profileWeights || {})) {
        if (!profileIds.has(pid)) errors.push(`${where}: ${q.id}.${o.id} aponta para perfil inexistente (${pid})`);
      }
      const m = o.match || {};
      if (m.colorFamily && !COLOR_FAMILIES.includes(m.colorFamily)) errors.push(`${where}: ${q.id}.${o.id} colorFamily inválida`);
      if (m.size && !SIZES.includes(m.size)) errors.push(`${where}: ${q.id}.${o.id} size inválido`);
      if (m.fields && !m.fields.every((f) => MATCH_FIELDS.includes(f))) errors.push(`${where}: ${q.id}.${o.id} fields inválidos`);
      if (m.keywords && (!Array.isArray(m.keywords) || m.keywords.some((k) => typeof k !== 'string' || !k))) {
        errors.push(`${where}: ${q.id}.${o.id} keywords inválidas`);
      }
    }
  }

  if (quiz.sizeQuestionId != null && !questionIds.has(quiz.sizeQuestionId)) {
    errors.push(`${where}: sizeQuestionId aponta para pergunta inexistente`);
  }
  return errors;
}

/** Pares { question, option } das respostas dadas, na ordem das perguntas. */
export function selectedOptions(quiz, answers) {
  return quiz.questions
    .map((question) => ({ question, option: findOption(question, answers[question.id]) }))
    .filter(({ option }) => option !== null);
}

// ── Estado do quiz ─────────────────────────────────────────────────────────────
// step 0..4 = perguntas; step 5 = resultado

export const RESULT_STEP = QUESTIONS_PER_QUIZ;

export function initQuizState(quiz) {
  return { quizId: quiz.id, version: quiz.version, step: 0, answers: {}, direction: 'forward' };
}

export function createQuizReducer(quiz) {
  return function quizReducer(state, action) {
    switch (action.type) {
      case 'SELECT': {
        const question = quiz.questions.find((q) => q.id === action.questionId);
        if (!findOption(question, action.optionId)) return state;
        return { ...state, answers: { ...state.answers, [action.questionId]: action.optionId } };
      }
      case 'NEXT': {
        if (state.step >= RESULT_STEP) return state;
        const current = quiz.questions[state.step];
        if (!findOption(current, state.answers[current.id])) return state; // sem resposta não avança
        return { ...state, step: state.step + 1, direction: 'forward' };
      }
      case 'BACK': {
        if (state.step === 0) return state; // o componente trata a saída para os cards
        return { ...state, step: state.step - 1, direction: 'back' };
      }
      case 'RESTART':
        return initQuizState(quiz);
      default:
        return state;
    }
  };
}
