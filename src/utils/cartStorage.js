/**
 * Persistência do carrinho no localStorage.
 *
 * Objetivos:
 *  - Não perder o carrinho ao recarregar a página ou voltar depois (recupera vendas).
 *  - Ser seguro para o react-snap (pré-render): acessa window/localStorage só quando existem.
 *  - Expirar após alguns dias para não restaurar itens com preços defasados.
 */

const CART_KEY = 'md_cart_v1';

// Após esse período, o carrinho salvo é descartado (preços podem ter mudado).
const CART_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

// Detecta ambiente com localStorage utilizável (evita quebrar no SSR/react-snap
// e no modo privado restrito onde o acesso lança exceção).
function hasStorage() {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

/**
 * Lê o carrinho salvo. Retorna [] se não houver, estiver expirado ou corrompido.
 * @returns {Array}
 */
export function loadCart() {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return [];

    // Descarta carrinho expirado
    if (parsed.savedAt && Date.now() - parsed.savedAt > CART_TTL_MS) {
      clearCart();
      return [];
    }

    return parsed.items;
  } catch {
    return [];
  }
}

/**
 * Salva o carrinho com timestamp. Silencioso em caso de falha (cota/modo privado).
 * @param {Array} items
 */
export function saveCart(items) {
  if (!hasStorage()) return;
  try {
    if (!Array.isArray(items) || items.length === 0) {
      window.localStorage.removeItem(CART_KEY);
      return;
    }
    const payload = JSON.stringify({ items, savedAt: Date.now() });
    window.localStorage.setItem(CART_KEY, payload);
  } catch {
    // Ignora: cota estourada ou storage bloqueado não devem quebrar a UI.
  }
}

/**
 * Remove o carrinho salvo (usado após finalizar a compra).
 */
export function clearCart() {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(CART_KEY);
  } catch {
    // Ignora.
  }
}
