import { setUserProperties } from '../analytics';

/**
 * Atribuição do Style Match no GA4, sem dados pessoais.
 * Guarda o último quiz concluído por 30 dias e repassa como propriedades de
 * usuário, para que add_to_cart e purchase fiquem segmentáveis por quiz.
 */
const KEY = 'md_style_match';
export const ATTRIBUTION_DAYS = 30;

export function saveAttribution({ quizId, quizVersion, profileId }, now = Date.now()) {
  const data = { quizId, quizVersion, profileId, at: now };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* sem armazenamento: só a sessão atual fica atribuída */ }
  setUserProperties({ style_match_quiz: quizId, style_match_version: quizVersion });
  return data;
}

export function readAttribution(now = Date.now()) {
  try {
    const data = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    if (!data?.quizId || !Number.isFinite(data.at)) return null;
    if (now - data.at > ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

/** Chamado na inicialização do GA4: redefine as propriedades se a atribuição vale. */
export function restoreAttribution(now = Date.now()) {
  const data = readAttribution(now);
  if (data) setUserProperties({ style_match_quiz: data.quizId, style_match_version: data.quizVersion });
  return data;
}
