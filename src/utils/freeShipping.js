import { BUSINESS } from '../config/business';

/**
 * Regra única de frete grátis da loja (definida com o Diego em 02/12/2026):
 *  - vale para todo o Brasil;
 *  - base = valor dos produtos DEPOIS do cupom (subtotal − desconto);
 *  - R$ 250,00 exatos já qualificam (base >= 250);
 *  - fica grátis a opção mais econômica; as outras mantêm o preço da transportadora;
 *  - cupom do tipo "free_shipping" libera o mesmo benefício sem valor mínimo.
 *
 * Quando o backend passar a recalcular o total do pedido, ele precisa aplicar
 * exatamente esta regra para o valor cobrado bater com o que o cliente viu.
 */
export const FREE_SHIPPING_MIN = BUSINESS.freeShipping;

const round2 = (n) => Math.round(Number(n) * 100) / 100;

/** Base usada na regra: produtos − cupom, arredondada em centavos. */
export const baseFreteGratis = (subtotal, couponDiscount = 0) =>
  Math.max(0, round2((Number(subtotal) || 0) - (Number(couponDiscount) || 0)));

export const isFreteGratisElegivel = ({ subtotal, couponDiscount = 0, cupomFreteGratis = false }) =>
  cupomFreteGratis || baseFreteGratis(subtotal, couponDiscount) >= FREE_SHIPPING_MIN;

/**
 * Zera o preço da opção mais econômica quando o pedido tem direito ao frete grátis.
 * Guarda o preço da transportadora em originalPrice para exibição.
 */
export const aplicarFreteGratis = (opcoes, elegivel) => {
  if (!Array.isArray(opcoes) || opcoes.length === 0) return [];
  if (!elegivel) return opcoes;

  const economica =
    opcoes.find((o) => o.isEconomica) ||
    [...opcoes].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0))[0];

  return opcoes.map((o) =>
    o.key === economica.key
      ? { ...o, price: 0, originalPrice: o.price, freteGratis: true }
      : o
  );
};
