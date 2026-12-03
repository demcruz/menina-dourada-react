import { renderHook, act, waitFor } from '@testing-library/react';
import useFreteCalculator from '../useFreteCalculator';

jest.setTimeout(15000);

const CART = [
  {
    ufCadastro: 'RJ',
    quantity: 1,
    variacoes: [{ peso: 0.4, dimensoes: { altura: 2, largura: 13, comprimento: 15 } }],
  },
];

const OK_BODY = {
  cepDestino: '20230014',
  shipments: [
    {
      originUF: 'RJ',
      services: [
        { service: 'PAC', company: 'Correios', price: 26.78, delivery_time: 6, delivery_range: { min: 4, max: 8 } },
        { service: 'SEDEX', company: 'Correios', price: 39.38, delivery_time: 3, delivery_range: { min: 1, max: 4 } },
      ],
    },
  ],
  combined: null,
};

// Resposta real da Lambda quando o Melhor Envio recusa o CEP
const CEP_INVALIDO_BODY = {
  message: 'Erro ao calcular frete no Melhor Envio.',
  originUF: 'RJ',
  status: 422,
  details: { errors: { postal_code: ['O campo cep_destino está invalido'] }, message: 'The given data was invalid.' },
};

const INSTAVEL_BODY = {
  message: 'Erro ao calcular frete no Melhor Envio.',
  originUF: 'RJ',
  status: 500,
  details: { message: 'Server Error' },
};

const jsonResponse = (status, body) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

describe('useFreteCalculator', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    delete global.fetch;
  });

  it.each(['20.230-014', '20230-014', ' 20230014 '])('aceita CEP formatado "%s" e envia só os dígitos', async (cep) => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete(cep, CART); });

    expect(result.current.status).toBe('success');
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).cepDestino).toBe('20230014');
  });

  it('CEP recusado pelo Melhor Envio: pede para corrigir, sem nova tentativa e sem mensagem técnica', async () => {
    global.fetch.mockImplementation(() => jsonResponse(502, CEP_INVALIDO_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('99999999', CART); });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('error');
    expect(result.current.errorType).toBe('cep');
    expect(result.current.errorMessage).toBe('Não encontramos esse CEP. Confira os números e digite novamente.');
    expect(result.current.errorMessage).not.toMatch(/Melhor Envio/);
  });

  it('falha momentânea: tenta de novo em silêncio e mostra o frete se a segunda chamada funcionar', async () => {
    global.fetch
      .mockImplementationOnce(() => jsonResponse(502, INSTAVEL_BODY))
      .mockImplementationOnce(() => jsonResponse(200, OK_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20230014', CART); });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('success');
    expect(result.current.servicoSelecionado).toBe('PAC');
  });

  it('falha persistente: mensagem amigável com opção de tentar novamente', async () => {
    global.fetch.mockImplementation(() => jsonResponse(502, INSTAVEL_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20230014', CART); });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current.errorType).toBe('temporario');
    expect(result.current.errorMessage).toBe('Não conseguimos calcular o frete agora. Tente novamente em alguns segundos.');
  });

  it('sem internet: trata como falha temporária', async () => {
    global.fetch.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20230014', CART); });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current.errorType).toBe('temporario');
  });

  it('seleciona a opção mais barata (não o PAC fixo) e marca econômica e rápida', async () => {
    // Cenário do teste em SP: PAC R$ 26,78 e Jadlog R$ 19,06
    const body = {
      shipments: [{ originUF: 'RJ', services: [
        { service: 'PAC', company: 'Correios', price: 26.78, delivery_time: 6, delivery_range: { min: 4, max: 8 } },
        { service: 'SEDEX', company: 'Correios', price: 39.38, delivery_time: 3, delivery_range: { min: 1, max: 4 } },
        { service: 'Jadlog', company: 'Jadlog', price: 19.06, delivery_time: 7, delivery_range: { min: 5, max: 9 } },
      ] }],
      combined: null,
    };
    global.fetch.mockImplementation(() => jsonResponse(200, body));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('01001000', CART); });

    expect(result.current.servicoSelecionado).toBe('Jadlog');
    expect(result.current.freteValor).toBe(19.06);
    expect(result.current.opcoesFrete.map(o => o.key)).toEqual(['Jadlog', 'PAC', 'SEDEX']);
    expect(result.current.opcoesFrete.find(o => o.isEconomica).key).toBe('Jadlog');
    expect(result.current.opcoesFrete.find(o => o.isRapida).key).toBe('SEDEX');
  });

  it('mantém a escolha do cliente ao recalcular, se o serviço continuar disponível', async () => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20230014', CART); });
    act(() => { result.current.setServico('SEDEX'); });
    await act(async () => { await result.current.calcularFrete('20230014', CART); });

    expect(result.current.servicoSelecionado).toBe('SEDEX');
    expect(result.current.freteValor).toBe(39.38);
  });

  it('mudar o CEP do endereço descarta a cotação anterior na hora', async () => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20040020', CART); });
    expect(result.current.status).toBe('success');

    act(() => { result.current.setCepDestino('01001-0'); });

    expect(result.current.status).toBe('idle');
    expect(result.current.freteValor).toBeNull();
    expect(result.current.servicoSelecionado).toBeNull();
    expect(result.current.opcoesFrete).toEqual([]);
  });

  it('o mesmo CEP (com ou sem hífen) não descarta a cotação', async () => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('20230014', CART); });
    act(() => { result.current.setCepDestino('20230-014'); });

    expect(result.current.status).toBe('success');
    expect(result.current.freteValor).toBe(26.78);
  });

  it('resposta atrasada de um CEP antigo é ignorada', async () => {
    let resolveAntiga;
    global.fetch.mockImplementationOnce((url, opts) => new Promise((resolve, reject) => {
      resolveAntiga = () => resolve({ ok: true, status: 200, json: () => Promise.resolve(OK_BODY) });
      opts.signal.addEventListener('abort', () => {
        const err = new Error('aborted'); err.name = 'AbortError'; reject(err);
      });
    }));
    const { result } = renderHook(() => useFreteCalculator());

    let pendente;
    act(() => { pendente = result.current.calcularFrete('20040020', CART); });
    expect(result.current.status).toBe('loading');

    act(() => { result.current.setCepDestino('01001000'); });
    resolveAntiga();
    await act(async () => { await pendente; });

    expect(result.current.status).toBe('idle');
    expect(result.current.freteValor).toBeNull();
  });

  it('usa peso e medidas da variação escolhida, não da primeira', async () => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));
    const cart = [{
      ufCadastro: 'GO',
      quantity: 2,
      selectedColor: 'Roxo',
      selectedSize: 'M',
      variacoes: [
        { cor: 'Marsala', tamanho: 'M', peso: 0.4, dimensoes: { altura: 12, largura: 12, comprimento: 15 } },
        { cor: 'Roxo', tamanho: 'M', peso: 0.3, dimensoes: { altura: 2, largura: 12, comprimento: 12 } },
      ],
    }];
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('01001000', cart); });

    const sent = JSON.parse(global.fetch.mock.calls[0][1].body).items[0];
    expect(sent.dimensoes).toEqual({ altura: 2, largura: 12, comprimento: 12 });
    expect(sent.peso).toBeCloseTo(0.6);
    expect(sent.ufCadastro).toBe('GO');
  });

  it('compartilha CEP e serviço escolhido entre carrinho e checkout', async () => {
    global.fetch.mockImplementation(() => jsonResponse(200, OK_BODY));

    // "Carrinho": calcula e escolhe SEDEX
    const carrinho = renderHook(() => useFreteCalculator());
    await act(async () => { await carrinho.result.current.calcularFrete('20230-014', CART); });
    act(() => { carrinho.result.current.setServico('SEDEX'); });
    expect(JSON.parse(window.localStorage.getItem('md_frete_destino'))).toEqual({ cep: '20230014', servico: 'SEDEX' });

    // "Checkout": nova instância recalcula e mantém SEDEX
    const checkout = renderHook(() => useFreteCalculator());
    await act(async () => { await checkout.result.current.calcularFrete('20230014', CART); });
    expect(checkout.result.current.servicoSelecionado).toBe('SEDEX');
  });

  it('não salva CEP quando a cotação falha', async () => {
    global.fetch.mockImplementation(() => jsonResponse(502, CEP_INVALIDO_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('99999999', CART); });

    expect(window.localStorage.getItem('md_frete_destino')).toBeNull();
  });

  it('ao corrigir o CEP depois de um erro, o aviso some', async () => {
    global.fetch.mockImplementation(() => jsonResponse(502, CEP_INVALIDO_BODY));
    const { result } = renderHook(() => useFreteCalculator());

    await act(async () => { await result.current.calcularFrete('99999999', CART); });
    expect(result.current.status).toBe('error');

    act(() => { result.current.setCepDestino('2023'); });

    await waitFor(() => expect(result.current.status).toBe('idle'));
    expect(result.current.errorMessage).toBe('');
  });
});
