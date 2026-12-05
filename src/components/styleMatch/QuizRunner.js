import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import config from '../../config/styleMatch/quizzes.v1.json';
import { trackEvent } from '../../utils/analytics';
import { saveAttribution } from '../../utils/styleMatch/attribution';
import { saveQuizSession, markReturnPending } from '../../utils/styleMatch/session';
import {
  createQuizReducer,
  initQuizState,
  resolveProfile,
  findOption,
  RESULT_STEP,
  QUESTIONS_PER_QUIZ,
} from '../../utils/styleMatch/quizEngine';
import QuizResult from './QuizResult';

export const getQuizConfig = (quizId) => config.quizzes.find((q) => q.id === quizId) || null;

/**
 * Estado restaurado da sessão, validado contra a config atual: respostas
 * desconhecidas são descartadas e a etapa nunca passa da última pergunta respondida.
 */
export function restoreQuizState(quiz, initial) {
  if (!quiz || !initial || initial.quizId !== quiz.id || initial.version !== quiz.version) return null;
  const answers = {};
  let answeredInOrder = 0;
  for (const q of quiz.questions) {
    if (!findOption(q, initial.answers?.[q.id])) break;
    answers[q.id] = initial.answers[q.id];
    answeredInOrder++;
  }
  const step = Math.max(0, Math.min(Number(initial.step) || 0, answeredInOrder, RESULT_STEP));
  return { quizId: quiz.id, version: quiz.version, step, answers, direction: 'forward' };
}

/**
 * Motor de quiz genérico: qualquer quiz de quizzes.v1.json roda aqui,
 * sem código específico por categoria.
 */
export default function QuizRunner({ quizId, onExit, catalog, onRetryCatalog, initial = null, scrollOnMount = false }) {
  const quiz = getQuizConfig(quizId);
  const reducer = useMemo(() => (quiz ? createQuizReducer(quiz) : (s) => s), [quiz]);
  const restoredState = useMemo(() => restoreQuizState(quiz, initial), [quiz, initial]);
  const restored = Boolean(restoredState);
  const [state, dispatch] = useReducer(reducer, null, () => restoredState || (quiz ? initQuizState(quiz) : null));
  const [runKey, setRunKey] = useState(0); // conta reinícios: eventos uma vez por passada
  const [leadSent, setLeadSent] = useState(restored && Boolean(initial?.leadSent));
  const titleRef = useRef(null);
  const startedAt = useRef(Date.now());

  const base = quiz ? { quiz_id: quiz.id, quiz_version: quiz.version } : {};
  const isRestoredRun = restored && runKey === 0;

  // quiz_started ao abrir e a cada "Refazer" (não conta de novo ao voltar de um produto)
  useEffect(() => {
    if (!quiz || isRestoredRun) return;
    startedAt.current = Date.now();
    trackEvent('quiz_started', base);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz?.id, runKey]);

  // Foco no título de cada etapa (teclado e leitor de tela acompanham a troca)
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [state?.step]);

  // Voltando de um produto: leva a cliente direto ao ponto em que estava
  useEffect(() => {
    if (!scrollOnMount) return undefined;
    const go = () => titleRef.current?.scrollIntoView?.({ block: 'start' });
    go();
    const t = setTimeout(go, 500); // a grade de produtos acima pode terminar de carregar e empurrar a página
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guarda o progresso na sessão da aba (para o botão Voltar do navegador)
  useEffect(() => {
    if (!quiz || !state) return;
    saveQuizSession({ quizId: quiz.id, version: quiz.version, answers: state.answers, step: state.step, leadSent });
  }, [quiz, state, leadSent]);

  // Conclusão: evento, atribuição (sem dados pessoais)
  const completedRun = useRef(isRestoredRun && state?.step === RESULT_STEP ? 0 : -1);
  const profileId = state && state.step === RESULT_STEP ? resolveProfile(quiz, state.answers) : null;
  useEffect(() => {
    if (!profileId || completedRun.current === runKey) return;
    completedRun.current = runKey;
    trackEvent('quiz_completed', { ...base, profile_id: profileId });
    saveAttribution({ quizId: quiz.id, quizVersion: quiz.version, profileId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, runKey]);

  if (!quiz || !state) {
    return (
      <div className="sm-painel" role="alert">
        <p>Não conseguimos abrir esta consultoria agora.</p>
        <button type="button" className="sm-link" onClick={onExit}>Voltar para as categorias</button>
      </div>
    );
  }

  const restart = () => {
    setRunKey((k) => k + 1);
    setLeadSent(false);
    dispatch({ type: 'RESTART' });
  };

  if (state.step === RESULT_STEP) {
    return (
      <QuizResult
        quiz={quiz}
        answers={state.answers}
        profileId={profileId}
        catalog={catalog}
        onRetryCatalog={onRetryCatalog}
        onRestart={restart}
        onExit={onExit}
        titleRef={titleRef}
        startedAt={startedAt.current}
        runKey={runKey}
        restored={isRestoredRun}
        leadSent={leadSent}
        onLeadSent={() => setLeadSent(true)}
        onProductOpen={markReturnPending}
      />
    );
  }

  const question = quiz.questions[state.step];
  const selected = state.answers[question.id];
  const stepNumber = state.step + 1;
  const isLast = stepNumber === QUESTIONS_PER_QUIZ;
  const titleId = `sm-q-${quiz.id}-${question.id}`;

  const next = (e) => {
    e?.preventDefault();
    const option = findOption(question, selected);
    if (!option) return;
    trackEvent('quiz_question_answered', { ...base, step: stepNumber, question_id: question.id, answer_id: option.id });
    dispatch({ type: 'NEXT' });
  };

  const back = () => {
    if (state.step === 0) onExit();
    else dispatch({ type: 'BACK' });
  };

  return (
    <div className="sm-painel sm-quiz">
      <div className="sm-quiz-topo">
        <span className="sm-quiz-nome">{quiz.title}</span>
        <span className="sm-contador" aria-hidden="true">Pergunta {stepNumber} de {QUESTIONS_PER_QUIZ}</span>
      </div>
      <div
        className="sm-progresso"
        role="progressbar"
        aria-label="Progresso da consultoria"
        aria-valuemin={1}
        aria-valuemax={QUESTIONS_PER_QUIZ}
        aria-valuenow={stepNumber}
        aria-valuetext={`Pergunta ${stepNumber} de ${QUESTIONS_PER_QUIZ}`}
      >
        <span style={{ width: `${(stepNumber / QUESTIONS_PER_QUIZ) * 100}%` }} />
      </div>
      <p className="sm-sr-only" aria-live="polite">Pergunta {stepNumber} de {QUESTIONS_PER_QUIZ}</p>

      <form
        key={question.id}
        className={`sm-etapa sm-etapa--${state.direction}`}
        onSubmit={next}
        noValidate
      >
        <fieldset className="sm-fieldset" aria-labelledby={titleId}>
          <h3 id={titleId} className="sm-pergunta" ref={titleRef} tabIndex={-1}>
            {question.title}
          </h3>
          <div className="sm-opcoes">
            {question.options.map((option) => {
              const inputId = `${titleId}-${option.id}`;
              const checked = selected === option.id;
              return (
                <div key={option.id} className="sm-opcao-wrap">
                  <input
                    type="radio"
                    id={inputId}
                    className="sm-radio"
                    name={titleId}
                    value={option.id}
                    checked={checked}
                    onChange={() => dispatch({ type: 'SELECT', questionId: question.id, optionId: option.id })}
                  />
                  <label htmlFor={inputId} className={`sm-opcao${checked ? ' sm-opcao--selecionada' : ''}`}>
                    {option.emoji && <span className="sm-opcao-emoji" aria-hidden="true">{option.emoji}</span>}
                    <span className="sm-opcao-texto">{option.label}</span>
                    <span className="sm-opcao-check" aria-hidden="true" />
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="sm-navegacao">
          <button type="button" className="sm-botao-sec" onClick={back}>
            ← {state.step === 0 ? 'Categorias' : 'Voltar'}
          </button>
          <button type="submit" className="sm-botao" disabled={!selected}>
            {isLast ? 'Ver meu resultado' : 'Próxima'}
          </button>
        </div>
      </form>
    </div>
  );
}
