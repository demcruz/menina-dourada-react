/**
 * Estado do quiz em andamento, guardado na sessão da aba (sessionStorage).
 * Permite abrir um produto recomendado, voltar com o botão do navegador e
 * encontrar o mesmo resultado, sem responder de novo. Sem dados pessoais:
 * só ids de quiz, perguntas e respostas.
 */
const KEY = 'md_style_match_sessao';
export const SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 horas

const storage = () => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null; // Safari privado etc.
  }
};

export function readQuizSession(now = Date.now()) {
  try {
    const data = JSON.parse(storage()?.getItem(KEY) || 'null');
    if (!data?.quizId || !data.version || typeof data.answers !== 'object' || !Number.isFinite(data.savedAt)) return null;
    if (now - data.savedAt > SESSION_MAX_AGE_MS) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveQuizSession({ quizId, version, answers, step, leadSent }, now = Date.now()) {
  try {
    const prev = readQuizSession(now);
    const returnPending = prev && prev.quizId === quizId ? Boolean(prev.returnPending) : false;
    storage()?.setItem(KEY, JSON.stringify({ quizId, version, answers, step, leadSent: Boolean(leadSent), returnPending, savedAt: now }));
  } catch { /* sem armazenamento: só não restaura */ }
}

/** Marca que a cliente saiu para ver um produto (ao voltar, rola até o resultado). */
export function markReturnPending() {
  const data = readQuizSession();
  if (!data) return;
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...data, returnPending: true }));
  } catch { /* ignore */ }
}

/** Lê e limpa a marca de retorno. */
export function consumeReturnPending() {
  const data = readQuizSession();
  if (!data?.returnPending) return false;
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...data, returnPending: false }));
  } catch { /* ignore */ }
  return true;
}

export function clearQuizSession() {
  try {
    storage()?.removeItem(KEY);
  } catch { /* ignore */ }
}
