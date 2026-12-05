import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { getAllProductsCached } from '../../api/axiosInstance';
import { trackEvent } from '../../utils/analytics';
import { STYLE_MATCH_CARDS, STYLE_MATCH_SECTION_ID, LEAD_SOURCE } from '../../config/styleMatch/cards';
import { readQuizSession, consumeReturnPending, clearQuizSession } from '../../utils/styleMatch/session';
import StyleMatchCard from './StyleMatchCard';
import './StyleMatch.css';

// Motor + configurações só são baixados quando a visitante abre um card
const QuizRunner = lazy(() => import(/* webpackChunkName: "style-match-quiz" */ './QuizRunner'));

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Seção "Descubra o que combina com você" (substitui a newsletter da home).
 * Estado inicial estático: nada é buscado na API até a visitante interagir,
 * para a pré-renderização (react-snap) gerar o HTML completo.
 */
export default function StyleMatchSection() {
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [restore, setRestore] = useState({ initial: null, scroll: false });
  const [catalog, setCatalog] = useState({ status: 'idle', products: null });
  const sectionRef = useRef(null);
  const lastCardRef = useRef(null);
  const abortRef = useRef(null);
  const viewSent = useRef(false);

  // WhatsApp flutuante: some no celular/tablet enquanto o quiz está na tela
  // (cobria opções como "Saída de praia")
  useEffect(() => {
    const root = document.documentElement;
    const el = sectionRef.current;
    if (!activeQuiz || !el || typeof IntersectionObserver === 'undefined') {
      root.removeAttribute('data-quiz-ativo');
      return undefined;
    }
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) root.setAttribute('data-quiz-ativo', 'true');
      else root.removeAttribute('data-quiz-ativo');
    }, { threshold: 0 });
    obs.observe(el);
    return () => { obs.disconnect(); root.removeAttribute('data-quiz-ativo'); };
  }, [activeQuiz]);

  // lead_magnet_view: uma vez por carregamento, com a seção 50% visível
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver((entries) => {
      if (!viewSent.current && entries.some((e) => e.isIntersecting)) {
        viewSent.current = true;
        trackEvent('lead_magnet_view', { lead_source: LEAD_SOURCE });
        obs.disconnect();
      }
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const loadCatalog = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCatalog((c) => ({ status: 'loading', products: c.products }));
    getAllProductsCached({ signal: controller.signal })
      .then((list) => setCatalog({ status: 'ready', products: Array.isArray(list) ? list : [] }))
      .catch((err) => {
        if (err?.isCanceled || err?.name === 'CanceledError') return;
        setCatalog((c) => ({ status: 'error', products: c.products }));
      });
  }, []);

  const scrollToSection = () => {
    sectionRef.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  // Voltando de um produto (botão Voltar do navegador): reabre o mesmo quiz, na mesma
  // etapa ou no mesmo resultado. Roda depois do 1º render para não divergir da página
  // pré-renderizada (que mostra os cards).
  useEffect(() => {
    const saved = readQuizSession();
    if (!saved || !STYLE_MATCH_CARDS.some((c) => c.quizId === saved.quizId)) return;
    lastCardRef.current = saved.quizId;
    setRestore({ initial: saved, scroll: consumeReturnPending() });
    setActiveQuiz(saved.quizId);
    loadCatalog();
  }, [loadCatalog]);

  const openQuiz = (card, buttonEl) => {
    lastCardRef.current = card.quizId;
    trackEvent('quiz_category_selected', { quiz_id: card.quizId, lead_source: LEAD_SOURCE });
    clearQuizSession();
    setRestore({ initial: null, scroll: false });
    setActiveQuiz(card.quizId);
    if (catalog.status !== 'ready' && catalog.status !== 'loading') loadCatalog(); // pré-carrega enquanto ela responde
    scrollToSection();
    buttonEl?.blur?.();
  };

  const closeQuiz = useCallback(() => {
    const quizId = lastCardRef.current;
    clearQuizSession();
    setRestore({ initial: null, scroll: false });
    setActiveQuiz(null);
    scrollToSection();
    // Devolve o foco ao botão do card de onde a visitante saiu
    setTimeout(() => {
      document.querySelector(`[data-sm-card="${quizId}"]`)?.focus();
    }, 0);
  }, []);

  return (
    <section
      id={STYLE_MATCH_SECTION_ID}
      ref={sectionRef}
      className="sm-section"
      aria-labelledby="sm-titulo"
    >
      <div className="sm-container">
        <header className="sm-header">
          <span className="sm-selo">Consultoria gratuita</span>
          <h2 id="sm-titulo" className="sm-titulo" tabIndex={-1}>
            Descubra o que combina com você
          </h2>
          <p className="sm-subtitulo">
            Seu estilo é único. Encontre suas peças favoritas com nossa consultoria personalizada e gratuita.
          </p>
        </header>

        {activeQuiz ? (
          <Suspense
            fallback={<div className="sm-painel sm-carregando" role="status">Preparando sua consultoria…</div>}
          >
            <QuizRunner
              key={`${activeQuiz}-${restore.initial ? restore.initial.savedAt : 'novo'}`}
              quizId={activeQuiz}
              onExit={closeQuiz}
              catalog={catalog}
              onRetryCatalog={loadCatalog}
              initial={restore.initial}
              scrollOnMount={restore.scroll}
            />
          </Suspense>
        ) : (
          <ul className="sm-cards">
            {STYLE_MATCH_CARDS.map((card) => (
              <li key={card.quizId}>
                <StyleMatchCard card={card} onStart={openQuiz} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
