import React, { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'md_welcome_popup';
const RATE_LIMIT_KEY = 'md_popup_rate_limit';
// Remove trailing slash para evitar URL com barra dupla (ex: base termina em "/" + "/api/...")
const API_BASE = (process.env.REACT_APP_API_BASE_URL || 'https://api.meninadourada.shop').replace(/\/$/, '');

function getRateLimitExpiry() {
  try {
    const val = localStorage.getItem(RATE_LIMIT_KEY);
    return val ? parseInt(val, 10) : null;
  } catch { return null; }
}

function setRateLimitExpiry(ms = 60 * 60 * 1000) {
  try {
    localStorage.setItem(RATE_LIMIT_KEY, String(Date.now() + ms));
  } catch {}
}

function isRateLimited() {
  const expiry = getRateLimitExpiry();
  return expiry !== null && Date.now() < expiry;
}

function getRateLimitMinutesLeft() {
  const expiry = getRateLimitExpiry();
  if (!expiry) return 0;
  return Math.ceil((expiry - Date.now()) / 60000);
}

function getStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function setStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...getStorage(), ...data }));
  } catch {}
}

function shouldShow() {
  const s = getStorage();
  if (s.captured) return false;
  if ((s.dismissedCount || 0) >= 2) return false;
  const loc = window.location.pathname;
  if (loc.includes('/checkout') || loc.includes('/cart')) return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('utm_source') === 'email') return false;
  return true;
}

export default function WelcomePopup() {
  const [state, setState] = useState('hidden');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [couponData, setCouponData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [rateLimited, setRateLimited] = useState(false);
  const emailRef = useRef(null);
  const triggered = useRef(false);

  const trigger = useCallback(() => {
    if (triggered.current || !shouldShow()) return;
    triggered.current = true;
    setState('visible');
    // Verifica rate limit salvo de sessão anterior
    if (isRateLimited()) {
      setRateLimited(true);
      setErrorMsg(`Muitas tentativas. Tente novamente em ${getRateLimitMinutesLeft()} minuto(s).`);
    }
    setStorage({
      shownCount: (getStorage().shownCount || 0) + 1,
      lastShownAt: new Date().toISOString(),
    });
  }, []);

  // Delay: 5 segundos
  useEffect(() => {
    const timer = setTimeout(trigger, 5000);
    return () => clearTimeout(timer);
  }, [trigger]);

  // Exit intent
  useEffect(() => {
    const handleMouseLeave = (e) => { if (e.clientY <= 0) trigger(); };
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => document.removeEventListener('mouseleave', handleMouseLeave);
  }, [trigger]);

  // Scroll 50%
  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY / (document.body.scrollHeight - window.innerHeight);
      if (scrolled >= 0.5) trigger();
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [trigger]);

  // Esc + focus
  useEffect(() => {
    if (state !== 'visible' && state !== 'submitting') return;
    const handleKey = (e) => { if (e.key === 'Escape') handleDismiss(); };
    document.addEventListener('keydown', handleKey);
    if (emailRef.current) emailRef.current.focus();
    return () => document.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const handleDismiss = () => {
    setState('hidden');
    setStorage({ dismissedCount: (getStorage().dismissedCount || 0) + 1 });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rateLimited) return;
    if (!consent) { setErrorMsg('Aceite os termos para continuar.'); return; }
    if (!email.trim()) { setErrorMsg('E-mail obrigatorio.'); return; }

    setState('submitting');
    setErrorMsg('');

    try {
      const utm = Object.fromEntries(new URLSearchParams(window.location.search));
      const res = await fetch(`${API_BASE}/api/leads/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim() || undefined,
          source: 'welcome_popup',
          consentGiven: true,
          consentVersion: '2026-01-v1',
          utm: {
            source: utm.utm_source,
            medium: utm.utm_medium,
            campaign: utm.utm_campaign,
          },
          referrer: document.referrer || undefined,
          landingPage: window.location.pathname,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setCouponData(data);
        setState('success');
        setStorage({
          captured: true,
          capturedAt: new Date().toISOString(),
          couponCode: data.couponCode,
        });

        // GA4: generate_lead
        if (window.gtag) {
          window.gtag('event', 'generate_lead', {
            currency: 'BRL',
            value: 0,
            lead_source: 'welcome_popup',
            coupon: data.couponCode,
          });
        }

        // GA4 User-ID: atualiza para conectar sessão ao lead
        // usa couponCode como ID — não é PII
        if (window.__mdSetGaLeadId) {
          window.__mdSetGaLeadId(data.couponCode);
        }
      } else {
        if (data.errorCode === 'RATE_LIMIT_EMAIL' || data.errorCode === 'RATE_LIMIT_IP' || data.errorCode === 'RATE_LIMIT' || res.status === 429) {
          // Só bloqueia o botão no front se for limite por IP (afeta qualquer email)
          // Limite por email: usuário pode tentar com outro email, então não travamos o botão
          if (data.errorCode === 'RATE_LIMIT_IP' || data.errorCode === 'RATE_LIMIT') {
            setRateLimitExpiry(60 * 60 * 1000); // 1 hora
            setRateLimited(true);
          }
          const mins = data.retryAfterMinutes || getRateLimitMinutesLeft() || 60;
          const baseMsg = data.errorCode === 'RATE_LIMIT_EMAIL'
            ? `Este e-mail ja foi cadastrado recentemente. Tente outro ou aguarde ${mins} minuto(s).`
            : `Muitas tentativas nesta rede. Tente novamente em ${mins} minuto(s).`;
          setErrorMsg(baseMsg);
        } else {
          const msgs = {
            INVALID_EMAIL: 'E-mail invalido.',
            DISPOSABLE_EMAIL: 'Use um e-mail valido (nao temporario).',
            CONSENT_REQUIRED: 'Aceite os termos para continuar.',
          };
          setErrorMsg(msgs[data.errorCode] || data.message || 'Erro ao processar. Tente novamente.');
        }
        setState('visible');
      }
    } catch {
      setErrorMsg('Erro de conexao. Tente novamente.');
      setState('visible');
    }
  };

  const handleCopy = () => {
    if (couponData && couponData.couponCode) {
      navigator.clipboard.writeText(couponData.couponCode).catch(() => {});
    }
  };

  if (state === 'hidden') return null;

  const validDate = couponData
    ? new Date(couponData.validUntil).toLocaleDateString('pt-BR')
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Oferta de boas-vindas"
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) handleDismiss(); }}
    >
      <div style={{
        background: '#fff', borderRadius: 16, overflow: 'hidden',
        width: '100%', maxWidth: 520,
        boxShadow: '0 25px 60px rgba(0,0,0,0.3)',
        position: 'relative',
      }}>
        {/* Botao fechar */}
        <button
          onClick={handleDismiss}
          aria-label="Fechar"
          style={{
            position: 'absolute', top: 12, right: 12, zIndex: 1,
            width: 44, height: 44, border: 'none',
            background: 'rgba(255,255,255,0.9)',
            borderRadius: '50%', cursor: 'pointer',
            fontSize: 20, color: '#374151',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          &times;
        </button>

        {/* Header */}
        <div style={{
          background: 'linear-gradient(135deg, #c9a96e, #e8c98a)',
          padding: '32px 32px 24px', textAlign: 'center',
        }}>
          <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: 13, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: 2 }}>
            Oferta exclusiva
          </p>
          <h2 style={{ color: '#fff', fontSize: 28, fontWeight: 800, margin: '0 0 8px', lineHeight: 1.2 }}>
            10% OFF na sua<br />primeira compra
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, margin: 0 }}>
            Cadastre-se e receba seu cupom exclusivo agora
          </p>
        </div>

        {/* Body */}
        <div style={{ padding: '28px 32px 32px' }}>
          {state === 'success' && couponData ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>&#127881;</div>
              <h3 style={{ color: '#1a1a1a', margin: '0 0 8px', fontSize: 20 }}>
                Seu cupom chegou!
              </h3>
              <p style={{ color: '#6b7280', fontSize: 14, margin: '0 0 20px' }}>
                {couponData.message}
              </p>
              <div style={{
                background: '#f9f5f0', border: '2px dashed #c9a96e',
                borderRadius: 12, padding: '20px', marginBottom: 20,
              }}>
                <p style={{ color: '#9ca3af', fontSize: 11, margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Seu cupom
                </p>
                <p style={{ color: '#c9a96e', fontSize: 28, fontWeight: 800, margin: '0 0 6px', letterSpacing: 4 }}>
                  {couponData.couponCode}
                </p>
                <p style={{ color: '#9ca3af', fontSize: 12, margin: 0 }}>
                  {couponData.discount} off &bull; Pedido minimo R${couponData.minOrderValue} &bull; Valido ate {validDate}
                </p>
              </div>
              <button
                onClick={handleCopy}
                style={{
                  width: '100%', padding: '14px', background: '#c9a96e',
                  color: '#fff', border: 'none', borderRadius: 8,
                  cursor: 'pointer', fontSize: 15, fontWeight: 700, marginBottom: 12,
                }}
              >
                Copiar Cupom
              </button>
              <button
                onClick={handleDismiss}
                style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 13 }}
              >
                Continuar comprando &rarr;
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: 14 }}>
                <label
                  htmlFor="popup-name"
                  style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}
                >
                  Nome (opcional)
                </label>
                <input
                  id="popup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu primeiro nome"
                  style={{
                    width: '100%', padding: '10px 14px',
                    border: '1px solid #d1d5db', borderRadius: 8,
                    fontSize: 14, boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label
                  htmlFor="popup-email"
                  style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}
                >
                  E-mail *
                </label>
                <input
                  id="popup-email"
                  ref={emailRef}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  required
                  style={{
                    width: '100%', padding: '10px 14px',
                    border: '1px solid #d1d5db', borderRadius: 8,
                    fontSize: 14, boxSizing: 'border-box',
                  }}
                />
              </div>

              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', marginBottom: 16 }}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  style={{ marginTop: 2, flexShrink: 0, width: 16, height: 16 }}
                />
                <span style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.5 }}>
                  Concordo em receber comunicacoes da Menina Dourada e aceito a{' '}
                  <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{ color: '#c9a96e' }}>
                    Politica de Privacidade
                  </a>.
                </span>
              </label>

              {errorMsg && (
                <p style={{
                  color: '#dc2626', fontSize: 13, margin: '0 0 12px',
                  background: '#fee2e2', padding: '8px 12px', borderRadius: 6,
                }}>
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={state === 'submitting' || rateLimited}
                style={{
                  width: '100%', padding: '14px',
                  background: rateLimited ? '#9ca3af' : '#c9a96e', color: '#fff',
                  border: 'none', borderRadius: 8,
                  cursor: (state === 'submitting' || rateLimited) ? 'not-allowed' : 'pointer',
                  fontSize: 15, fontWeight: 700,
                  opacity: (state === 'submitting' || rateLimited) ? 0.7 : 1,
                }}
              >
                {state === 'submitting'
                  ? 'Gerando cupom...'
                  : rateLimited
                  ? `Aguarde ${getRateLimitMinutesLeft()} min para tentar novamente`
                  : 'Quero meu cupom de 10% OFF'}
              </button>

              <p style={{ textAlign: 'center', fontSize: 11, color: '#9ca3af', margin: '12px 0 0' }}>
                Seus dados estao seguros. Sem spam.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
