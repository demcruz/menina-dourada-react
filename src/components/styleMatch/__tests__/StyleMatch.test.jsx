import React from 'react';
import { render, screen, fireEvent, waitFor, within, configure } from '@testing-library/react';
import '@testing-library/jest-dom';
import StyleMatchSection from '../StyleMatchSection';

// Fluxos longos com chunk lazy: com a suíte inteira em paralelo, 1 s de espera não basta
configure({ asyncUtilTimeout: 5000 });
import { getAllProductsCached, submitQuizLead } from '../../../api/axiosInstance';
import { trackEvent } from '../../../utils/analytics';
import { pixelLead } from '../../../utils/metaPixel';
import config from '../../../config/styleMatch/quizzes.v1.json';
import catalogo from '../../../utils/styleMatch/__fixtures__/catalogo-2026-12-03.json';
import { STYLE_MATCH_CARDS } from '../../../config/styleMatch/cards';

// Jest 27 (CRA) não resolve o pacote do react-router-dom 7; o Link basta como <a>
jest.mock('react-router-dom', () => {
  const React = require('react');
  return { Link: ({ to, children, ...rest }) => React.createElement('a', { href: to, ...rest }, children) };
}, { virtual: true });
// axios é ESM e o Jest do CRA não transforma node_modules
jest.mock('../../../api/axiosInstance', () => ({ getAllProductsCached: jest.fn(), submitQuizLead: jest.fn() }));
jest.mock('../../../utils/analytics', () => ({ trackEvent: jest.fn(), setUserProperties: jest.fn() }));
jest.mock('../../../utils/metaPixel', () => ({ pixelLead: jest.fn() }));

jest.setTimeout(20000);

const quizzes = Object.fromEntries(config.quizzes.map((q) => [q.id, q]));
const EMAIL = 'ana.teste@exemplo.com';

const FLOWS = {
  biquini: ['cortininha', 'marquinha', 'praia', 'neutras', 'P'],
  maio: ['descobrir', 'elegancia', 'resort', 'neutras', 'duvida'],
  fitness: ['musculacao', 'conjunto', 'sustentacao', 'colorido', 'M'],
  canga: ['saia', 'tropical', 'ambos', 'praia', 'amarracoes'],
};

const events = (name) => trackEvent.mock.calls.filter(([n]) => n === name).map(([, p]) => p);

async function completeQuiz(container, quizId) {
  fireEvent.click(container.querySelector(`[data-sm-card="${quizId}"]`));
  const quiz = quizzes[quizId];
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    await screen.findByRole('heading', { name: q.title });
    const next = screen.getByRole('button', { name: i === 4 ? 'Ver meu resultado' : 'Próxima' });
    expect(next).toBeDisabled();
    const option = q.options.find((o) => o.id === FLOWS[quizId][i]);
    fireEvent.click(screen.getByRole('radio', { name: option.label }));
    expect(next).toBeEnabled();
    fireEvent.click(next);
  }
  return quiz;
}

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear(); // a sessão do quiz de um teste não pode vazar para o próximo
  document.documentElement.removeAttribute('data-quiz-ativo');
  getAllProductsCached.mockResolvedValue(catalogo);
});

describe('StyleMatchSection', () => {
  it('renderiza título, subtítulo e os 4 cards sem chamar a API', () => {
    render(<StyleMatchSection />);
    expect(screen.getByRole('heading', { level: 2, name: 'Descubra o que combina com você' })).toBeInTheDocument();
    expect(screen.getByText(/Seu estilo é único\. Encontre suas peças favoritas/)).toBeInTheDocument();
    for (const card of STYLE_MATCH_CARDS) {
      expect(screen.getByRole('heading', { level: 3, name: card.title })).toBeInTheDocument();
      expect(quizzes[card.quizId]).toBeDefined();
    }
    expect(screen.getAllByRole('img')).toHaveLength(4);
    expect(getAllProductsCached).not.toHaveBeenCalled();
  });

  it.each(Object.keys(FLOWS))('fluxo completo: %s', async (quizId) => {
    const { container } = render(<StyleMatchSection />);
    const quiz = await completeQuiz(container, quizId);

    // Resultado com perfil e produtos reais
    const result = container.querySelector('.sm-resultado');
    await waitFor(() => expect(result.querySelectorAll('.sm-produto[href^="/produto/"]').length).toBeGreaterThan(0));
    const profile = quiz.profiles.find((p) => within(result).queryByRole('heading', { level: 3, name: new RegExp(p.title) }));
    expect(profile).toBeDefined();

    // Eventos do funil, uma vez cada, sem dados pessoais
    expect(events('quiz_category_selected')).toEqual([{ quiz_id: quizId, lead_source: 'style_match' }]);
    expect(events('quiz_started')).toHaveLength(1);
    expect(events('quiz_question_answered')).toHaveLength(5);
    expect(events('quiz_completed')).toEqual([{ quiz_id: quizId, quiz_version: quiz.version, profile_id: profile.id }]);
    await waitFor(() => expect(events('recommendation_view')).toHaveLength(1));

    // Consultoria completa visível sem e-mail
    fireEvent.click(screen.getByRole('button', { name: 'Ver consultoria completa aqui' }));
    const completa = container.querySelector('#sm-completa');
    expect(completa).toBeVisible();
    if (quizId === 'canga') {
      expect(within(completa).getByText('Amarração: saia longa')).toBeInTheDocument();
      expect(within(completa).queryByText('Orientação de tamanho')).not.toBeInTheDocument();
    } else {
      expect(within(completa).getByText('Orientação de tamanho')).toBeInTheDocument();
    }

    // Envio sem consentimento promocional (padrão desmarcado)
    submitQuizLead.mockResolvedValue({ ok: true, leadId: 'x', emailQueued: true, duplicate: false });
    expect(screen.getByRole('checkbox', { name: /novidades e ofertas/ })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    await screen.findByText(/Sua consultoria está a caminho/);

    const payload = submitQuizLead.mock.calls[0][0];
    expect(payload).toMatchObject({ email: EMAIL, quizId, quizVersion: quiz.version, profileId: profile.id, promoConsent: false, promoConsentVersion: null, website: '' });
    expect(Object.keys(payload.answers)).toHaveLength(5);
    expect(payload.recommendedProductIds.length).toBeGreaterThan(0);
    expect(events('generate_lead')).toEqual([
      { quiz_id: quizId, quiz_version: quiz.version, profile_id: profile.id, lead_source: 'style_match', promo_consent: false, currency: 'BRL', value: 0 },
    ]);
    expect(pixelLead).toHaveBeenCalledWith({ content_name: 'style_match', content_category: quizId });
    expect(JSON.stringify(trackEvent.mock.calls)).not.toContain(EMAIL);

    // Resultado continua na tela
    expect(result).toBeInTheDocument();
  });

  it('fitness: não mostra venda complementar quando não há peça avulsa', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'fitness');
    await waitFor(() => expect(events('recommendation_view')).toHaveLength(1));
    expect(container.querySelector('.sm-produtos--extra')).toBeNull();
  });

  it('canga: "Ambos" sugere biquíni e maiô para combinar', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'canga');
    await screen.findByText('Biquínis e maiôs para combinar');
    expect(container.querySelectorAll('.sm-produtos--extra .sm-produto')).toHaveLength(2);
  });

  it('com consentimento marcado envia a versão do consentimento', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'biquini');
    submitQuizLead.mockResolvedValue({ ok: true, leadId: 'x', emailQueued: true, duplicate: false });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('checkbox', { name: /novidades e ofertas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    await screen.findByText(/a caminho/);
    expect(submitQuizLead.mock.calls[0][0]).toMatchObject({ promoConsent: true, promoConsentVersion: '2026-12-style-match-v1' });
    expect(events('generate_lead')[0].promo_consent).toBe(true);
  });

  it('e-mail inválido não chama a API', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'maio');
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    expect(await screen.findByText('Confira o e-mail digitado.')).toBeInTheDocument();
    expect(submitQuizLead).not.toHaveBeenCalled();
  });

  it.each([
    ['429', { status: 429, data: { ok: false, errorCode: 'RATE_LIMIT' } }, /várias consultorias/],
    ['rede', { status: 0, data: null }, /Seu resultado continua aqui/],
  ])('erro %s: mensagem amigável, resultado visível e sem generate_lead', async (_n, err, msg) => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'biquini');
    submitQuizLead.mockRejectedValue(Object.assign(new Error('falhou'), err));
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    expect(await screen.findByText(msg)).toBeInTheDocument();
    expect(container.querySelector('.sm-resultado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quero receber por e-mail' })).toBeEnabled();
    expect(events('generate_lead')).toHaveLength(0);
  });

  it('duplicidade não dispara generate_lead de novo', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'biquini');
    submitQuizLead.mockResolvedValue({ ok: true, leadId: 'x', emailQueued: false, duplicate: true });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    await screen.findByText('Você já pediu esta consultoria hoje');
    expect(events('generate_lead')).toHaveLength(0);
  });

  it('catálogo indisponível: mantém as dicas e oferece tentar de novo', async () => {
    getAllProductsCached.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(catalogo);
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'maio');
    expect(await screen.findByText(/Não conseguimos carregar os produtos agora/)).toBeInTheDocument();
    expect(screen.getByText('Dicas para você')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(container.querySelectorAll('.sm-produto[href^="/produto/"]').length).toBeGreaterThan(0));
  });

  it('voltar preserva a resposta; na primeira pergunta volta para os cards', async () => {
    const { container } = render(<StyleMatchSection />);
    fireEvent.click(container.querySelector('[data-sm-card="maio"]'));
    await screen.findByRole('heading', { name: 'Qual estilo você prefere?' });
    fireEvent.click(screen.getByRole('radio', { name: 'Com recortes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: 'Qual sua prioridade?' });
    fireEvent.click(screen.getByRole('button', { name: /Voltar/ }));
    expect(await screen.findByRole('radio', { name: 'Com recortes' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /Categorias/ }));
    expect(await screen.findAllByRole('button', { name: 'Começar consultoria' })).toHaveLength(4);
  });

  it('refazer volta à primeira pergunta e conta um novo quiz_started', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'canga');
    fireEvent.click(screen.getByRole('button', { name: 'Refazer' }));
    await screen.findByRole('heading', { name: 'Como pretende utilizar sua canga?' });
    expect(screen.getAllByRole('radio').every((r) => !r.checked)).toBe(true);
    expect(events('quiz_started')).toHaveLength(2);
  });

  it('voltar de um produto reabre o mesmo resultado, sem responder de novo e sem duplicar eventos', async () => {
    const first = render(<StyleMatchSection />);
    const quiz = await completeQuiz(first.container, 'maio');
    await waitFor(() => expect(first.container.querySelectorAll('.sm-produto[href^="/produto/"]').length).toBeGreaterThan(0));
    const titulo = first.container.querySelector('.sm-resultado-titulo').textContent;
    fireEvent.click(first.container.querySelector('.sm-produto[href^="/produto/"]')); // abre o produto
    first.unmount(); // a home sai da tela

    trackEvent.mockClear();
    const back = render(<StyleMatchSection />); // botão Voltar do navegador
    await waitFor(() => expect(back.container.querySelector('.sm-resultado-titulo')).not.toBeNull());
    expect(back.container.querySelector('.sm-resultado-titulo').textContent).toBe(titulo);
    await waitFor(() => expect(back.container.querySelectorAll('.sm-produto[href^="/produto/"]').length).toBeGreaterThan(0));
    expect(events('quiz_started')).toHaveLength(0);
    expect(events('quiz_completed')).toHaveLength(0);
    expect(events('recommendation_view')).toHaveLength(0);
    expect(quiz.id).toBe('maio');
  });

  it('pergunta em andamento também é preservada', async () => {
    const first = render(<StyleMatchSection />);
    fireEvent.click(first.container.querySelector('[data-sm-card="fitness"]'));
    await screen.findByRole('heading', { name: 'Qual atividade você pratica?' });
    fireEvent.click(screen.getByRole('radio', { name: 'Corrida' }));
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await screen.findByRole('heading', { name: 'Qual peça procura?' });
    first.unmount();

    render(<StyleMatchSection />);
    expect(await screen.findByRole('heading', { name: 'Qual peça procura?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Voltar/ }));
    expect(await screen.findByRole('radio', { name: 'Corrida' })).toBeChecked();
  });

  it('"Escolher outra categoria" encerra a sessão e mostra os cards da próxima vez', async () => {
    const first = render(<StyleMatchSection />);
    await completeQuiz(first.container, 'canga');
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outra categoria' }));
    first.unmount();
    render(<StyleMatchSection />);
    expect(await screen.findAllByRole('button', { name: 'Começar consultoria' })).toHaveLength(4);
  });

  it('atalho "Enviar meu resultado por e-mail" fica logo abaixo do perfil e leva ao campo de e-mail', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'biquini');
    const atalho = screen.getByRole('button', { name: /Enviar meu resultado por e-mail/ });
    const resultado = container.querySelector('.sm-resultado');
    const ordem = [...resultado.querySelectorAll('.sm-resultado-texto, .sm-atalho-email, .sm-bloco')];
    expect(ordem[0].className).toContain('sm-resultado-texto');
    expect(ordem[1]).toBe(atalho); // antes das dicas e dos produtos
    fireEvent.click(atalho);
    await waitFor(() => expect(screen.getByLabelText('E-mail')).toHaveFocus());

    submitQuizLead.mockResolvedValue({ ok: true, leadId: 'x', emailQueued: true, duplicate: false });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Quero receber por e-mail' }));
    expect(await screen.findByText('✓ Resultado enviado por e-mail')).toBeInTheDocument();
  });

  it('esconde o WhatsApp flutuante enquanto o quiz está na tela', async () => {
    const original = global.IntersectionObserver;
    global.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; }
      observe() { this.cb([{ isIntersecting: true }]); }
      disconnect() {}
    };
    try {
      const { container, unmount } = render(<StyleMatchSection />);
      expect(document.documentElement.getAttribute('data-quiz-ativo')).toBeNull();
      fireEvent.click(container.querySelector('[data-sm-card="canga"]'));
      await waitFor(() => expect(document.documentElement.getAttribute('data-quiz-ativo')).toBe('true'));
      unmount();
      expect(document.documentElement.getAttribute('data-quiz-ativo')).toBeNull();
    } finally {
      global.IntersectionObserver = original;
    }
  });

  it('campo isca fica fora da navegação e de leitores de tela', async () => {
    const { container } = render(<StyleMatchSection />);
    await completeQuiz(container, 'biquini');
    const isca = container.querySelector('input[name="website"]');
    expect(isca).toHaveAttribute('tabindex', '-1');
    expect(isca.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
