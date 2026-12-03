/**
 * Destino do frete compartilhado entre carrinho e checkout.
 * Guarda só o CEP e o serviço escolhido pelo cliente (nada de dados pessoais),
 * para o checkout abrir com o mesmo CEP e a mesma opção calculados no carrinho.
 */
const STORAGE_KEY = 'md_frete_destino';

export const lerDestinoSalvo = () => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (!data || !/^\d{8}$/.test(String(data.cep || ''))) return null;
    return { cep: data.cep, servico: typeof data.servico === 'string' ? data.servico : null };
  } catch {
    return null; // modo privado do Safari, JSON inválido etc.
  }
};

export const salvarDestino = (patch) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const atual = lerDestinoSalvo() || {};
    const proximo = { ...atual, ...patch };
    if (!/^\d{8}$/.test(String(proximo.cep || ''))) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(proximo));
  } catch {
    // sem armazenamento: o cliente só precisa digitar o CEP de novo
  }
};

/** "20230014" → "20230-014" */
export const formatarCep = (cep) => {
  const d = String(cep || '').replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};
