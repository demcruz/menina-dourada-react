import { useState, useCallback, useRef } from 'react';
import { lerDestinoSalvo, salvarDestino } from '../utils/freteDestino';

const FRETE_API_URL = 'https://api.meninadourada.shop/frete/calcular';

// Tipos de serviço aceitos
const SERVICOS_ACEITOS = ['PAC', 'SEDEX', 'Jadlog'];

// Mensagens mostradas ao cliente. Nunca exibir a mensagem técnica da API.
const MSG_CEP_INCOMPLETO = 'Digite os 8 números do CEP.';
const MSG_CEP_NAO_ENCONTRADO = 'Não encontramos esse CEP. Confira os números e digite novamente.';
const MSG_SEM_OPCOES = 'Não há entrega disponível para esse CEP. Confira os números ou tente outro CEP.';
const MSG_INSTABILIDADE = 'Não conseguimos calcular o frete agora. Tente novamente em alguns segundos.';
const MSG_CARRINHO_VAZIO = 'Seu carrinho está vazio.';

// Pausa antes da nova tentativa automática quando o Melhor Envio oscila
const RETRY_DELAY_MS = 1200;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Campos da cotação. Zerados sempre que o destino muda, para nunca cobrar o frete de outro CEP.
const COTACAO_VAZIA = {
  servicoSelecionado: null,
  freteValor: null,
  prazoLabel: '',
  prazoMin: null,
  prazoMax: null,
  opcoesFrete: [],
  shipmentsInfo: null,
};

/** Prazo máximo da opção (usado para achar a mais rápida). */
const prazoMaximo = (op) => {
  const n = Number(op?.delivery_range?.max ?? op?.delivery_time);
  return Number.isFinite(n) && n > 0 ? n : Infinity;
};

/**
 * Ordena do menor para o maior preço e marca a mais econômica e a mais rápida.
 * Empates: na econômica vence o menor prazo; na rápida, o menor preço.
 */
const rankOpcoes = (opcoes) => {
  const validas = opcoes.filter((op) => Number.isFinite(op.price) && op.price >= 0);
  if (validas.length === 0) return [];

  const ordenadas = [...validas].sort(
    (a, b) => a.price - b.price || prazoMaximo(a) - prazoMaximo(b)
  );
  const economica = ordenadas[0];
  const rapida = [...ordenadas].sort(
    (a, b) => prazoMaximo(a) - prazoMaximo(b) || a.price - b.price
  )[0];

  return ordenadas.map((op) => ({
    ...op,
    isEconomica: op.key === economica.key,
    isRapida: op.key === rapida.key && prazoMaximo(rapida) !== Infinity,
  }));
};

/**
 * Classifica o erro da API de frete.
 * A Lambda devolve 400 quando o CEP é mal formado e 502 quando o Melhor Envio
 * recusa a cotação (o status original vem em data.status e o motivo em data.details).
 * @returns {'cep' | 'temporario'}
 */
const classifyFreteError = (httpStatus, data) => {
  const upstreamStatus = Number(data?.status);
  const upstreamErrors = data?.details?.errors || {};
  const cepRecusado = Object.keys(upstreamErrors).some((k) => /postal_code|cep/i.test(k));

  if (httpStatus === 502 && upstreamStatus === 422 && cepRecusado) return 'cep';
  if (httpStatus === 400 && /cep/i.test(String(data?.message || ''))) return 'cep';
  return 'temporario';
};

// ============================================
// FUNÇÕES UTILITÁRIAS
// ============================================

/**
 * Normaliza CEP removendo não-dígitos
 * @param {string} cep 
 * @returns {string} CEP com 8 dígitos ou string vazia se inválido
 */
const normalizeCep = (cep) => {
  if (!cep) return '';
  const digits = cep.toString().replace(/\D/g, '');
  return digits.length === 8 ? digits : '';
};

/**
 * Formata prazo de entrega para exibição
 * @param {object} param0 - { delivery_range, delivery_time }
 * @returns {string} Label formatado ex: "4-5 dias" ou "3 dias"
 */
const formatPrazo = ({ delivery_range, delivery_time }) => {
  if (delivery_range?.min && delivery_range?.max) {
    if (delivery_range.min === delivery_range.max) {
      return `${delivery_range.min} ${delivery_range.min === 1 ? 'dia útil' : 'dias úteis'}`;
    }
    return `${delivery_range.min}-${delivery_range.max} dias úteis`;
  }
  if (delivery_time) {
    return `${delivery_time} ${delivery_time === 1 ? 'dia útil' : 'dias úteis'}`;
  }
  return 'Consultar prazo';
};

/**
 * Converte valor para número de forma segura
 * @param {any} value 
 * @returns {number}
 */
const toNumber = (value) => {
  if (typeof value === 'number' && !isNaN(value)) return value;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0 : parsed;
};

/**
 * Variação do produto que o cliente colocou no carrinho (cor + tamanho).
 * Sem correspondência exata: mesma cor; depois a primeira variação.
 */
const findCartVariation = (item) => {
  const variacoes = Array.isArray(item?.variacoes) ? item.variacoes : [];
  if (variacoes.length === 0) return item || {};

  const cor = item.selectedColor || item.cor || null;
  const tamanho = String(item.selectedSize || item.tamanho || '').toUpperCase();
  const tamanhoConfere = (v) => {
    if (!tamanho) return true;
    const t = v?.tamanho;
    if (Array.isArray(t)) return t.some((x) => String(x).toUpperCase() === tamanho);
    return String(t || '').toUpperCase() === tamanho;
  };
  const corConfere = (v) => !cor || v?.cor === cor;

  return (
    variacoes.find((v) => corConfere(v) && tamanhoConfere(v)) ||
    variacoes.find(corConfere) ||
    variacoes[0]
  );
};

/**
 * Deduplica opções Jadlog escolhendo menor preço (empate: menor prazo)
 * @param {Array} jadlogOptions 
 * @returns {object|null}
 */
const deduplicateJadlog = (jadlogOptions) => {
  if (!jadlogOptions || jadlogOptions.length === 0) return null;
  if (jadlogOptions.length === 1) return jadlogOptions[0];
  
  return jadlogOptions.reduce((best, current) => {
    const bestPrice = toNumber(best.price);
    const currentPrice = toNumber(current.price);
    
    if (currentPrice < bestPrice) return current;
    if (currentPrice === bestPrice) {
      const bestMax = best.delivery_range?.max || best.delivery_time || 999;
      const currentMax = current.delivery_range?.max || current.delivery_time || 999;
      if (currentMax < bestMax) return current;
    }
    return best;
  });
};

/**
 * Normaliza serviços de uma única origem (shipments[0].services)
 * @param {Array} services 
 * @returns {Array<ShippingOption>}
 */
const normalizeFromShipments = (services) => {
  if (!services || !Array.isArray(services)) return [];
  
  // Filtra apenas serviços aceitos
  const filtered = services.filter(s => 
    SERVICOS_ACEITOS.some(accepted => 
      s.service?.toUpperCase() === accepted.toUpperCase() ||
      s.name?.toUpperCase() === accepted.toUpperCase()
    )
  );
  
  // Agrupa por tipo de serviço
  const grouped = {
    PAC: [],
    SEDEX: [],
    Jadlog: [],
  };
  
  filtered.forEach(s => {
    const serviceName = (s.service || s.name || '').toUpperCase();
    if (serviceName.includes('PAC')) grouped.PAC.push(s);
    else if (serviceName.includes('SEDEX')) grouped.SEDEX.push(s);
    else if (serviceName.includes('JADLOG')) grouped.Jadlog.push(s);
  });
  
  const result = [];
  
  // PAC - pega o primeiro (geralmente só tem um)
  if (grouped.PAC.length > 0) {
    const pac = grouped.PAC[0];
    result.push({
      key: 'PAC',
      price: toNumber(pac.price),
      currency: pac.currency || 'BRL',
      prazoLabel: formatPrazo(pac),
      picture: pac.picture || pac.company?.picture || null,
      delivery_range: pac.delivery_range,
      delivery_time: pac.delivery_time,
      company: pac.company?.name || 'Correios',
      meta: null,
    });
  }
  
  // SEDEX - pega o primeiro
  if (grouped.SEDEX.length > 0) {
    const sedex = grouped.SEDEX[0];
    result.push({
      key: 'SEDEX',
      price: toNumber(sedex.price),
      currency: sedex.currency || 'BRL',
      prazoLabel: formatPrazo(sedex),
      picture: sedex.picture || sedex.company?.picture || null,
      delivery_range: sedex.delivery_range,
      delivery_time: sedex.delivery_time,
      company: sedex.company?.name || 'Correios',
      meta: null,
    });
  }
  
  // Jadlog - deduplica
  if (grouped.Jadlog.length > 0) {
    const jadlog = deduplicateJadlog(grouped.Jadlog);
    if (jadlog) {
      result.push({
        key: 'Jadlog',
        price: toNumber(jadlog.price),
        currency: jadlog.currency || 'BRL',
        prazoLabel: formatPrazo(jadlog),
        picture: jadlog.picture || jadlog.company?.picture || null,
        delivery_range: jadlog.delivery_range,
        delivery_time: jadlog.delivery_time,
        company: jadlog.company?.name || 'Jadlog',
        meta: null,
      });
    }
  }
  
  return result;
};

/**
 * Normaliza serviços de múltiplas origens usando combined
 * @param {object} combined - { PAC, SEDEX, Jadlog }
 * @returns {Array<ShippingOption>}
 */
const normalizeFromCombined = (combined) => {
  if (!combined) return [];
  
  const result = [];
  
  ['PAC', 'SEDEX', 'Jadlog'].forEach(key => {
    const data = combined[key];
    if (data && data.total_price !== undefined) {
      result.push({
        key,
        price: toNumber(data.total_price),
        currency: 'BRL',
        prazoLabel: formatPrazo({ delivery_range: data.delivery_range }),
        picture: null, // Combined não tem picture individual
        delivery_range: data.delivery_range,
        delivery_time: data.delivery_range?.max || null,
        company: key === 'Jadlog' ? 'Jadlog' : 'Correios',
        meta: {
          parts: data.parts,
          origins: Array.isArray(data.parts) ? data.parts.map((p) => p.originUF) : [],
        },
      });
    }
  });
  
  return result;
};

// ============================================
// HOOK PRINCIPAL
// ============================================

const useFreteCalculator = () => {
  const [freteState, setFreteState] = useState({
    cepDestino: '',
    servicoSelecionado: null, // 'PAC' | 'SEDEX' | 'Jadlog' | null
    freteValor: null,
    prazoLabel: '',
    prazoMin: null,
    prazoMax: null,
    status: 'idle', // idle | loading | success | error
    errorMessage: '',
    errorType: null, // 'cep' (cliente precisa corrigir) | 'temporario' (pode tentar de novo) | null
    opcoesFrete: [], // Array<ShippingOption>
    shipmentsInfo: null, // "2 pacotes (GO + RJ)" quando múltiplas origens
  });

  const abortControllerRef = useRef(null);
  // CEP da cotação atual (em andamento ou concluída). '' quando não há cotação válida.
  const cotacaoCepRef = useRef('');
  // Serviço escolhido pelo cliente; reaplicado na próxima cotação se continuar disponível.
  // Começa com a escolha feita no carrinho (se houver), para o checkout manter a mesma opção.
  const escolhaClienteRef = useRef(undefined);
  if (escolhaClienteRef.current === undefined) {
    escolhaClienteRef.current = lerDestinoSalvo()?.servico || null;
  }

  /**
   * Seleciona um serviço de frete (ação do cliente)
   */
  const setServico = useCallback((servicoKey) => {
    escolhaClienteRef.current = servicoKey;
    salvarDestino({ servico: servicoKey });
    setFreteState(prev => {
      const opcao = prev.opcoesFrete.find(op => op.key === servicoKey);
      if (!opcao) return prev;
      
      return {
        ...prev,
        servicoSelecionado: servicoKey,
        freteValor: opcao.price,
        prazoLabel: opcao.prazoLabel,
        prazoMin: opcao.delivery_range?.min || opcao.delivery_time,
        prazoMax: opcao.delivery_range?.max || opcao.delivery_time,
      };
    });
  }, []);

  /**
   * Atualiza CEP de destino
   */
  const setCepDestino = useCallback((cep) => {
    const digits = String(cep || '').replace(/\D/g, '');
    const destinoMudou = digits !== cotacaoCepRef.current;

    if (destinoMudou) {
      // Destino diferente do cotado: descarta a cotação e qualquer resposta atrasada
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      cotacaoCepRef.current = '';
    }

    setFreteState(prev => {
      if (destinoMudou && prev.status !== 'idle') {
        return {
          ...prev,
          ...COTACAO_VAZIA,
          cepDestino: digits,
          status: 'idle',
          errorMessage: '',
          errorType: null,
        };
      }
      return { ...prev, cepDestino: digits };
    });
  }, []);

  /**
   * Constrói payload de items para a API
   * @param {Array} cart - Itens do carrinho
   * @returns {Array}
   */
  const buildItemsPayload = useCallback((cart) => {
    if (!cart || cart.length === 0) return [];
    
    return cart.map(item => {
      // Peso e medidas da variação escolhida (cor/tamanho), não da primeira
      const variacao = findCartVariation(item);
      const qty = parseInt(item.quantity) || 1;
      const peso = toNumber(variacao.peso || item.peso || 0.3);
      const dimensoes = variacao.dimensoes || item.dimensoes || { altura: 4, largura: 12, comprimento: 17 };
      
      return {
        ufCadastro: item.ufCadastro || variacao.ufCadastro || 'GO',
        peso: peso * qty, // Multiplica peso pela quantidade
        dimensoes: {
          altura: toNumber(dimensoes.altura) || 4,
          largura: toNumber(dimensoes.largura) || 12,
          comprimento: toNumber(dimensoes.comprimento) || 17,
        },
      };
    });
  }, []);

  /**
   * Calcula frete chamando a API Lambda
   * @param {string} cepDestino 
   * @param {Array} cart - Itens do carrinho
   */
  const calcularFrete = useCallback(async (cepDestino, cart) => {
    // Aceita "20230014", "20230-014", "20.230-014" etc.: só os dígitos importam
    const cep = normalizeCep(cepDestino);

    // Falha: zera o frete anterior para não cobrar o valor de outro CEP
    const failWith = (errorType, errorMessage) => {
      cotacaoCepRef.current = '';
      setFreteState(prev => ({
        ...prev,
        ...COTACAO_VAZIA,
        status: 'error',
        errorType,
        errorMessage,
      }));
    };

    if (!cep) {
      failWith('cep', MSG_CEP_INCOMPLETO);
      return;
    }

    // Constrói items do payload
    const items = buildItemsPayload(cart);

    if (items.length === 0) {
      failWith(null, MSG_CARRINHO_VAZIO);
      return;
    }

    // Cancela requisição anterior
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    cotacaoCepRef.current = cep;

    setFreteState(prev => ({
      ...prev,
      cepDestino: cep,
      status: 'loading',
      errorMessage: '',
      errorType: null,
      opcoesFrete: [],
      shipmentsInfo: null,
    }));

    const requestFrete = async () => {
      const response = await fetch(FRETE_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          cepDestino: cep,
          items,
        }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (response.ok) return { ok: true, data: body };
      return {
        ok: false,
        type: classifyFreteError(response.status, body),
        httpStatus: response.status,
        data: body,
      };
    };

    try {
      // Falha temporária (rede, Melhor Envio fora, 429): tenta mais uma vez
      // em silêncio antes de mostrar qualquer aviso ao cliente
      let result = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          result = await requestFrete();
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          result = { ok: false, type: 'temporario', networkError: String(err?.message || err) };
        }
        if (result.ok || result.type !== 'temporario' || attempt === 2) break;
        await sleep(RETRY_DELAY_MS);
        if (controller.signal.aborted) return;
      }

      // Uma chamada mais nova já assumiu
      if (controller.signal.aborted) return;

      if (!result.ok) {
        // Detalhe técnico só no console, para diagnóstico
        console.error('Erro ao calcular frete:', {
          httpStatus: result.httpStatus,
          data: result.data,
          networkError: result.networkError,
        });
        failWith(result.type, result.type === 'cep' ? MSG_CEP_NAO_ENCONTRADO : MSG_INSTABILIDADE);
        return;
      }

      const data = result.data;
      if (!data) {
        failWith('temporario', MSG_INSTABILIDADE);
        return;
      }

      let opcoes = [];
      let shipmentsInfo = null;

      // Verifica se tem múltiplas origens
      if (data.shipments?.length === 2 && data.combined) {
        // Múltiplas origens - usa combined
        opcoes = normalizeFromCombined(data.combined);
        const ufs = data.shipments.map(s => s.originUF).join(' + ');
        shipmentsInfo = `Chega em 2 pacotes (${ufs})`;
      } else if (data.shipments?.length >= 1) {
        // Uma origem - usa services do primeiro shipment
        opcoes = normalizeFromShipments(data.shipments[0].services);
      }

      opcoes = rankOpcoes(opcoes);

      if (opcoes.length === 0) {
        failWith('cep', MSG_SEM_OPCOES);
        return;
      }

      // Mantém a escolha do cliente se ela ainda existir; senão, a mais econômica
      const escolhaAnterior = opcoes.find(op => op.key === escolhaClienteRef.current);
      const defaultOption = escolhaAnterior || opcoes.find(op => op.isEconomica) || opcoes[0];

      // CEP válido e cotado: carrinho e checkout passam a usar o mesmo destino
      salvarDestino({ cep });

      setFreteState(prev => ({
        ...prev,
        cepDestino: cep,
        status: 'success',
        errorMessage: '',
        errorType: null,
        opcoesFrete: opcoes,
        servicoSelecionado: defaultOption.key,
        freteValor: defaultOption.price,
        prazoLabel: defaultOption.prazoLabel,
        prazoMin: defaultOption.delivery_range?.min || defaultOption.delivery_time,
        prazoMax: defaultOption.delivery_range?.max || defaultOption.delivery_time,
        shipmentsInfo,
      }));

    } catch (error) {
      if (error.name === 'AbortError') return;

      console.error('Erro ao calcular frete:', error);
      failWith('temporario', MSG_INSTABILIDADE);
    }
  }, [buildItemsPayload]);

  /**
   * Reseta estado do frete
   */
  const resetFrete = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setFreteState({
      cepDestino: '',
      servicoSelecionado: null,
      freteValor: null,
      prazoLabel: '',
      prazoMin: null,
      prazoMax: null,
      status: 'idle',
      errorMessage: '',
      errorType: null,
      opcoesFrete: [],
      shipmentsInfo: null,
    });
  }, []);

  return {
    ...freteState,
    setServico,
    setCepDestino,
    calcularFrete,
    resetFrete,
  };
};

export default useFreteCalculator;
