import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { trackEvent } from '../../utils/analytics';
import { selectedOptions } from '../../utils/styleMatch/quizEngine';
import { recommend, crossSell, sizeAnswerOf } from '../../utils/styleMatch/recommender';
import { getSizeGuide, HOW_TO_MEASURE, SIZE_DISCLAIMER } from '../../utils/styleMatch/sizeGuide';
import { displayPrice } from './ProductRecommendation';
import ProductRecommendation from './ProductRecommendation';
import LeadCaptureForm, { EMAIL_INPUT_ID } from './LeadCaptureForm';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const toGaItem = (item, index) => ({
  item_id: item.product.id,
  item_name: item.product.nome,
  index,
  price: displayPrice(item.displayVariation).price ?? undefined,
});

/** Seções do guia completo que valem para as respostas dadas. */
export function guideSectionsFor(quiz, answers) {
  return (quiz.fullGuide?.sections || []).filter(
    (s) => !s.showWhen || s.showWhen.some((c) => c.optionIds.includes(answers[c.questionId]))
  );
}

function SizeGuide({ guide }) {
  if (!guide) return null;
  return (
    <div className="sm-bloco">
      <h4 className="sm-bloco-titulo">Orientação de tamanho</h4>
      <div className="sm-tabela-wrap">
        <table className="sm-tabela">
          <caption className="sm-sr-only">Medidas de referência em centímetros</caption>
          <thead>
            <tr><th scope="col">Tamanho</th><th scope="col">Busto</th><th scope="col">Cintura</th><th scope="col">Quadril</th></tr>
          </thead>
          <tbody>
            {guide.rows.map((r) => (
              <tr key={r.size} className={r.highlight ? 'sm-tabela-destaque' : undefined}>
                <th scope="row">{r.size}{r.highlight ? ' (o seu)' : ''}</th>
                <td>{r.busto}</td><td>{r.cintura}</td><td>{r.quadril}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sm-nota">Medidas em centímetros.</p>
      {guide.showHowToMeasure && (
        <ul className="sm-lista">{HOW_TO_MEASURE.map((t) => <li key={t}>{t}</li>)}</ul>
      )}
      <p className="sm-nota">{SIZE_DISCLAIMER}</p>
    </div>
  );
}

export default function QuizResult({
  quiz, answers, profileId, catalog, onRetryCatalog, onRestart, onExit, titleRef, startedAt, runKey,
  restored = false, leadSent = false, onLeadSent, onProductOpen,
}) {
  const [fullOpen, setFullOpen] = useState(false);
  const fullRef = useRef(null);
  const leadRef = useRef(null);
  // Ao voltar de um produto, a vista não conta de novo no GA4
  const recViewSent = useRef(restored);

  const profile = quiz.profiles.find((p) => p.id === profileId) || quiz.profiles[0];
  const picks = selectedOptions(quiz, answers);
  const answerTips = picks.map(({ option }) => option.tip).filter(Boolean);
  const sizeAnswer = sizeAnswerOf(quiz, answers);
  const sizeChosen = ['P', 'M', 'G', 'GG'].includes(sizeAnswer) ? sizeAnswer : null;
  const sizeGuide = sizeAnswer ? getSizeGuide(sizeAnswer) : null;
  const sections = guideSectionsFor(quiz, answers);

  const products = catalog?.status === 'ready' ? catalog.products : null;
  const rec = useMemo(() => (products ? recommend({ quiz, answers, products }) : null), [products, quiz, answers]);
  const extra = useMemo(
    () => (products && rec
      ? crossSell({ quiz, answers, products, excludeIds: [...rec.items, ...rec.toConfirm].map((i) => i.product.id) })
      : []),
    [products, rec, quiz, answers]
  );
  const matched = rec ? rec.items.filter((i) => i.matched) : [];
  const others = rec ? rec.items.filter((i) => !i.matched) : [];
  const toConfirm = rec ? rec.toConfirm : [];
  const listId = `style_match_${quiz.id}`;
  const base = { quiz_id: quiz.id, quiz_version: quiz.version, profile_id: profile.id };

  // recommendation_view: uma vez por resultado, quando os produtos aparecem
  useEffect(() => {
    if (!rec || recViewSent.current) return;
    recViewSent.current = true;
    trackEvent('recommendation_view', {
      ...base,
      item_list_id: listId,
      items: rec.items.map(toGaItem),
      recommendation_count: rec.items.length,
      to_confirm_count: rec.toConfirm.length,
      fallback: rec.fallback,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);

  const onRecClick = (item, index) => {
    onProductOpen?.();
    trackEvent('recommendation_click', { ...base, item_list_id: listId, items: [toGaItem(item, index)] });
  };
  const onCrossClick = (item, index) => {
    onProductOpen?.();
    trackEvent('cross_sell_click', { ...base, item_list_id: `${listId}_cross`, items: [toGaItem(item, index)] });
  };

  const toggleFull = () => {
    setFullOpen((open) => {
      if (!open) setTimeout(() => fullRef.current?.focus({ preventScroll: false }), 0);
      return !open;
    });
  };

  // Atalho: leva direto ao formulário de e-mail (no celular ele fica bem abaixo)
  const goToEmail = () => {
    leadRef.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => document.getElementById(EMAIL_INPUT_ID)?.focus({ preventScroll: true }), prefersReducedMotion() ? 0 : 350);
  };

  const productList = (list, offset, withBadge) => (
    <ul className="sm-produtos">
      {list.map((item, i) => (
        <ProductRecommendation
          key={item.product.id}
          item={item}
          size={sizeChosen}
          position={offset + i}
          badge={withBadge && i === 0 ? 'Mais combina com você' : null}
          onSelect={onRecClick}
        />
      ))}
    </ul>
  );

  const confirmBlock = toConfirm.length > 0 && (
    <>
      <h4 className="sm-bloco-titulo">Têm {sizeChosen} na grade, mas confirme o tamanho</h4>
      <p className="sm-nota sm-nota--antes">
        Nestas peças, um único estoque vale para vários tamanhos. Abra o produto para conferir se o {sizeChosen} está disponível.
      </p>
      {productList(toConfirm, matched.length + others.length, false)}
    </>
  );

  let vitrine;
  if (catalog?.status === 'error') {
    vitrine = (
      <div className="sm-aviso" role="alert">
        <p>Não conseguimos carregar os produtos agora. Suas dicas continuam aqui.</p>
        <button type="button" className="sm-link" onClick={onRetryCatalog}>Tentar de novo</button>
      </div>
    );
  } else if (!rec) {
    vitrine = (
      <ul className="sm-produtos" aria-busy="true" aria-label="Carregando produtos">
        {[0, 1, 2].map((i) => <li key={i} className="sm-produto-item"><span className="sm-produto sm-produto--carregando" /></li>)}
      </ul>
    );
  } else if (rec.fallback) {
    vitrine = (
      <>
        <div className="sm-aviso">
          <p>
            Ainda não temos {quiz.categoryLabel} com estoque confirmado{sizeChosen ? ` no tamanho ${sizeChosen}` : ''} para o que você escolheu.
            As dicas desta consultoria continuam valendo para a sua próxima escolha.
          </p>
          <Link to={quiz.categoryUrl} className="sm-link">Ver todos os {quiz.categoryLabel} da loja →</Link>
        </div>
        {confirmBlock}
      </>
    );
  } else {
    vitrine = (
      <>
        {matched.length > 0 && (
          <>
            <h4 className="sm-bloco-titulo">{quiz.recommendationsTitle}</h4>
            {productList(matched, 0, true)}
          </>
        )}
        {others.length > 0 && (
          <>
            <h4 className="sm-bloco-titulo">{matched.length > 0 ? 'Também disponíveis' : 'Disponíveis'}{sizeChosen ? ` no tamanho ${sizeChosen}` : ' agora'}</h4>
            {productList(others, matched.length, false)}
          </>
        )}
        {confirmBlock}
      </>
    );
  }

  return (
    <div className="sm-painel sm-resultado">
      <span className="sm-selo">Seu resultado</span>
      <h3 className="sm-resultado-titulo" ref={titleRef} tabIndex={-1}>
        <span aria-hidden="true">{profile.emoji} </span>{profile.title}
      </h3>
      <p className="sm-resultado-texto">{profile.description}</p>

      {leadSent ? (
        <p className="sm-atalho-ok">✓ Resultado enviado por e-mail</p>
      ) : (
        <button type="button" className="sm-botao-sec sm-atalho-email" onClick={goToEmail}>
          <span aria-hidden="true">✉️</span> Enviar meu resultado por e-mail
        </button>
      )}

      <div className="sm-bloco">
        <h4 className="sm-bloco-titulo">Dicas para você</h4>
        <ul className="sm-lista">{profile.tips.slice(0, 3).map((t) => <li key={t}>{t}</li>)}</ul>
      </div>

      <div className="sm-bloco">{vitrine}</div>

      {extra.length > 0 && (
        <div className="sm-bloco">
          <h4 className="sm-bloco-titulo">{quiz.crossSell.title}</h4>
          <ul className="sm-produtos sm-produtos--extra">
            {extra.map((item, i) => (
              <ProductRecommendation key={item.product.id} item={item} size={sizeChosen} position={i} onSelect={onCrossClick} />
            ))}
          </ul>
        </div>
      )}

      <div ref={leadRef}>
        <LeadCaptureForm
          quiz={quiz}
          answers={answers}
          profileId={profile.id}
          recommendedIds={rec ? rec.items.map((i) => i.product.id) : []}
          crossSellIds={extra.map((x) => x.product.id)}
          startedAt={startedAt}
          fullOpen={fullOpen}
          onShowFull={toggleFull}
          alreadySent={leadSent}
          suppressViewEvent={restored}
          onSent={onLeadSent}
          key={runKey}
        />
      </div>

      <div id="sm-completa" className="sm-completa" hidden={!fullOpen} ref={fullRef} tabIndex={-1}>
        <h4 className="sm-completa-titulo">Sua consultoria completa</h4>
        {profile.tips.length > 3 && (
          <div className="sm-bloco">
            <h5 className="sm-bloco-subtitulo">Mais dicas do seu perfil</h5>
            <ul className="sm-lista">{profile.tips.slice(3).map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        {answerTips.length > 0 && (
          <div className="sm-bloco">
            <h5 className="sm-bloco-subtitulo">Dicas para as suas respostas</h5>
            <ul className="sm-lista">{answerTips.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <SizeGuide guide={sizeGuide} />
        {sections.map((s) => (
          <div className="sm-bloco" key={s.title}>
            <h5 className="sm-bloco-subtitulo">{s.title}</h5>
            <ol className="sm-lista sm-lista--passos">{s.items.map((t) => <li key={t}>{t}</li>)}</ol>
          </div>
        ))}
        <Link to={quiz.categoryUrl} className="sm-link">Ver todos os {quiz.categoryLabel} da loja →</Link>
      </div>

      <div className="sm-acoes">
        <button type="button" className="sm-botao-sec" onClick={onRestart}>Refazer</button>
        <button type="button" className="sm-botao-sec" onClick={onExit}>Escolher outra categoria</button>
      </div>
    </div>
  );
}
