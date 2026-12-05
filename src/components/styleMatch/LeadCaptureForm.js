import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { submitQuizLead } from '../../api/axiosInstance';
import { trackEvent } from '../../utils/analytics';
import { pixelLead } from '../../utils/metaPixel';
import { LEAD_SOURCE } from '../../config/styleMatch/cards';

export const PROMO_CONSENT_VERSION = '2026-12-style-match-v1';
export const EMAIL_INPUT_ID = 'sm-email';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function utmAtual() {
  const params = new URLSearchParams(window.location.search);
  const utm = {};
  for (const k of ['source', 'medium', 'campaign', 'term', 'content']) {
    const v = params.get(`utm_${k}`);
    if (v) utm[k] = v.slice(0, 100);
  }
  return utm;
}

/** Mensagem amigável para cada erro do endpoint (o resultado continua na tela). */
export function leadErrorMessage(err) {
  const code = err?.data?.errorCode;
  if (err?.status === 429 || code === 'RATE_LIMIT') {
    return { general: 'Você já pediu várias consultorias por agora. Tente novamente mais tarde.' };
  }
  if (code === 'INVALID_EMAIL') return { field: 'Confira o e-mail digitado.' };
  if (code === 'DISPOSABLE_EMAIL') return { field: 'Use um e-mail que você acessa normalmente (não temporário).' };
  return { general: 'Não conseguimos enviar agora. Seu resultado continua aqui, tente de novo em instantes.' };
}

/**
 * Pedido da consultoria por e-mail. E-mail obrigatório só para o envio;
 * consentimento promocional separado, opcional e desmarcado.
 */
export default function LeadCaptureForm({
  quiz, answers, profileId, recommendedIds, crossSellIds, startedAt, onShowFull, fullOpen,
  alreadySent = false, suppressViewEvent = false, onSent,
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [promo, setPromo] = useState(false);
  const [website, setWebsite] = useState(''); // isca para robôs
  // Voltando de um produto depois de enviar: mostra o envio já feito, sem pedir de novo
  const [status, setStatus] = useState(alreadySent ? 'success' : 'idle'); // idle | sending | success
  const [fieldError, setFieldError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const cardRef = useRef(null);
  const viewSent = useRef(suppressViewEvent);
  const emailRef = useRef(null);

  const base = { quiz_id: quiz.id, quiz_version: quiz.version, profile_id: profileId };

  // lead_capture_view: uma vez por resultado, com o formulário 50% visível
  useEffect(() => {
    const el = cardRef.current;
    const send = () => {
      if (viewSent.current) return;
      viewSent.current = true;
      trackEvent('lead_capture_view', base);
    };
    if (!el || typeof IntersectionObserver === 'undefined') { send(); return undefined; }
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { send(); obs.disconnect(); }
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setFieldError('Confira o e-mail digitado.');
      emailRef.current?.focus();
      return;
    }
    setFieldError('');
    setGeneralError('');
    setStatus('sending');
    try {
      const res = await submitQuizLead({
        email: cleanEmail,
        name: name.trim().slice(0, 60) || undefined,
        quizId: quiz.id,
        quizVersion: quiz.version,
        answers,
        profileId,
        recommendedProductIds: recommendedIds,
        crossSellProductIds: crossSellIds,
        promoConsent: promo,
        promoConsentVersion: promo ? PROMO_CONSENT_VERSION : null,
        utm: utmAtual(),
        landingPage: window.location.pathname.slice(0, 200),
        referrer: document.referrer ? document.referrer.slice(0, 300) : undefined,
        elapsedMs: Date.now() - startedAt,
        website,
      });
      if (!res?.ok) {
        const err = new Error('Resposta inesperada');
        err.data = res;
        throw err;
      }
      setDuplicate(Boolean(res.duplicate));
      setStatus('success');
      onSent?.();
      if (!res.duplicate) {
        // Sem e-mail, nome ou leadId no GA4/Pixel
        trackEvent('generate_lead', { ...base, lead_source: LEAD_SOURCE, promo_consent: promo, currency: 'BRL', value: 0 });
        pixelLead({ content_name: LEAD_SOURCE, content_category: quiz.id });
      }
    } catch (err) {
      const msg = leadErrorMessage(err);
      setStatus('idle');
      if (msg.field) {
        setFieldError(msg.field);
        emailRef.current?.focus();
      } else {
        setGeneralError(msg.general);
      }
    }
  };

  const fullButton = (
    <button
      type="button"
      className="sm-link"
      aria-expanded={fullOpen}
      aria-controls="sm-completa"
      onClick={onShowFull}
    >
      {fullOpen ? 'Ocultar consultoria completa' : 'Ver consultoria completa aqui'}
    </button>
  );

  if (status === 'success') {
    return (
      <div className="sm-lead sm-lead--sucesso" ref={cardRef} role="status">
        <p className="sm-lead-titulo">{duplicate ? 'Você já pediu esta consultoria hoje' : 'Pronto! Sua consultoria está a caminho'}</p>
        <p className="sm-lead-texto">
          {duplicate || !email.trim()
            ? 'Confira sua caixa de entrada e também a pasta de spam ou promoções.'
            : `Enviamos para ${email.trim()}. Se não chegar em alguns minutos, confira a pasta de spam ou promoções.`}
        </p>
        {fullButton}
      </div>
    );
  }

  const sending = status === 'sending';
  return (
    <form className="sm-lead" ref={cardRef} onSubmit={submit} noValidate>
      <p className="sm-lead-titulo">Receba sua consultoria completa por e-mail</p>
      <p className="sm-lead-texto">Grátis. Você recebe o resultado, as dicas e os produtos para consultar quando quiser.</p>

      <div className="sm-lead-campos">
        <label className="sm-campo">
          <span>Nome <small>(opcional)</small></span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            autoComplete="given-name"
            placeholder="Seu primeiro nome"
            disabled={sending}
          />
        </label>
        <label className="sm-campo">
          <span>E-mail</span>
          <input
            ref={emailRef}
            id={EMAIL_INPUT_ID}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (fieldError) setFieldError(''); }}
            maxLength={254}
            autoComplete="email"
            placeholder="seu@email.com"
            required
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'sm-email-erro' : 'sm-email-uso'}
            disabled={sending}
          />
          {fieldError && <span id="sm-email-erro" className="sm-campo-erro" role="alert">{fieldError}</span>}
        </label>
      </div>

      <p id="sm-email-uso" className="sm-lead-uso">
        Usamos seu e-mail só para enviar esta consultoria. Ofertas, apenas se você marcar a opção abaixo.
        Veja a <Link to="/privacidade">Política de Privacidade</Link>.
      </p>

      <label className="sm-aceite">
        <input type="checkbox" checked={promo} onChange={(e) => setPromo(e.target.checked)} disabled={sending} />
        <span>Quero receber novidades e ofertas da Menina Dourada por e-mail (opcional).</span>
      </label>

      {/* Isca: invisível para pessoas e leitores de tela */}
      <div className="sm-isca" aria-hidden="true">
        <label>
          Site
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      {generalError && <p className="sm-erro" role="alert">{generalError}</p>}

      <button type="submit" className="sm-botao sm-lead-botao" disabled={sending} aria-busy={sending}>
        {sending ? 'Enviando…' : 'Quero receber por e-mail'}
      </button>
      <div className="sm-lead-alt">{fullButton}</div>
    </form>
  );
}
