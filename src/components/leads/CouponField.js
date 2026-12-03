import React, { useState } from 'react';

// Remove trailing slash para evitar URL com barra dupla
const API_BASE = (process.env.REACT_APP_API_BASE_URL || 'https://api.meninadourada.shop').replace(/\/$/, '');

const ERROR_MESSAGES = {
  COUPON_NOT_FOUND: 'Cupom invalido.',
  COUPON_INACTIVE: 'Este cupom nao esta ativo.',
  COUPON_EXPIRED: 'Este cupom expirou.',
  COUPON_NOT_STARTED: 'Este cupom ainda nao esta valido.',
  USAGE_LIMIT_EXCEEDED: 'Este cupom ja foi totalmente utilizado.',
  CUSTOMER_LIMIT_EXCEEDED: 'Voce ja usou este cupom.',
  LEAD_MISMATCH: 'Este cupom e exclusivo para outro e-mail.',
  NOT_COMBINABLE: 'Este cupom nao e combinavel com outros descontos.',
};

/**
 * CouponField — campo de cupom para o checkout
 *
 * Props:
 *   cart: { subtotal, items, appliedDiscounts }
 *   customer: { id, email }
 *   onApply: (discountAmount, couponCode, newSubtotal) => void
 *   onRemove: () => void
 *   appliedCoupon: string | null
 */
export default function CouponField({ cart, customer, onApply, onRemove, appliedCoupon }) {
  const [code, setCode] = useState(appliedCoupon || '');
  const [state, setState] = useState(appliedCoupon ? 'applied' : 'idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [couponInfo, setCouponInfo] = useState(null);

  const handleApply = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setState('validating');
    setErrorMsg('');

    try {
      const res = await fetch(`${API_BASE}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed, cart, customer }),
      });
      const data = await res.json();

      if (data.valid) {
        setCouponInfo(data);
        setState('applied');
        onApply?.(data.discountAmount, trimmed, data.newSubtotal, data.couponDetails);
      } else {
        const msg =
          data.errorCode === 'MIN_ORDER_NOT_MET' && data.details
            ? `Pedido minimo de R$${data.details.required.toFixed(2).replace('.', ',')} para este cupom.`
            : ERROR_MESSAGES[data.errorCode] || data.message || 'Cupom invalido.';
        setErrorMsg(msg);
        setState('error');
      }
    } catch {
      setErrorMsg('Erro de conexao. Tente novamente.');
      setState('error');
    }
  };

  const handleRemove = () => {
    setCode('');
    setState('idle');
    setErrorMsg('');
    setCouponInfo(null);
    onRemove?.();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); handleApply(); }
  };

  return (
    <div style={{ margin: '16px 0' }}>
      <p style={{ fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 8 }}>
        Cupom de desconto
      </p>

      {state === 'applied' && couponInfo ? (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: '#d1fae5', border: '1px solid #6ee7b7', borderRadius: 8, padding: '10px 14px',
        }}>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#065f46' }}>
              {'\u2713'} {code}
            </span>
            <span style={{ fontSize: 12, color: '#047857', marginLeft: 8 }}>
              {'-'}R${couponInfo.discountAmount.toFixed(2).replace('.', ',')} aplicado
            </span>
          </div>
          <button
            onClick={handleRemove}
            style={{ background: 'none', border: 'none', color: '#065f46', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}
            aria-label="Remover cupom"
          >
            {'\u00d7'}
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={code}
              onChange={e => {
                setCode(e.target.value.toUpperCase());
                if (state === 'error') setState('idle');
              }}
              onKeyDown={handleKeyDown}
              placeholder="BEMVINDA-XXXXXXXX"
              aria-label="Codigo do cupom"
              style={{
                flex: 1, padding: '10px 14px',
                border: `1px solid ${state === 'error' ? '#fca5a5' : '#d1d5db'}`,
                borderRadius: 8, fontSize: 14, textTransform: 'uppercase', letterSpacing: 1,
              }}
            />
            <button
              onClick={handleApply}
              disabled={state === 'validating' || !code.trim()}
              style={{
                padding: '10px 18px', background: '#c9a96e', color: '#fff', border: 'none',
                borderRadius: 8,
                cursor: state === 'validating' || !code.trim() ? 'not-allowed' : 'pointer',
                fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
                opacity: state === 'validating' || !code.trim() ? 0.6 : 1,
              }}
            >
              {state === 'validating' ? '...' : 'Aplicar'}
            </button>
          </div>
          {state === 'error' && errorMsg && (
            <p style={{ color: '#dc2626', fontSize: 12, margin: '6px 0 0' }}>{errorMsg}</p>
          )}
        </>
      )}
    </div>
  );
}