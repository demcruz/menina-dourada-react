import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CartSidebar from '../CartSidebar';

// Jest 27 (CRA) não resolve o pacote do react-router-dom 7; o Link basta como <a>
jest.mock('react-router-dom', () => {
  const React = require('react');
  return { Link: ({ to, children, ...rest }) => React.createElement('a', { href: to, ...rest }, children) };
}, { virtual: true });

// axios é ESM e o Jest do CRA não transforma node_modules; o carrinho só usa a URL base
jest.mock('../../api/axiosInstance', () => ({ API_BASE_URL: 'https://api.meninadourada.shop' }));

const OK_BODY = {
  shipments: [{ originUF: 'RJ', services: [
    { service: 'PAC', company: 'Correios', price: 26.78, delivery_time: 6, delivery_range: { min: 4, max: 8 } },
    { service: 'Jadlog', company: 'Jadlog', price: 19.06, delivery_time: 7, delivery_range: { min: 5, max: 9 } },
  ] }],
  combined: null,
};

const item = (price, quantity = 1) => ({
  id: 'canga-1',
  nome: 'Canga Saída de Praia Terracota',
  price,
  quantity,
  ufCadastro: 'RJ',
  variacoes: [{ peso: 0.4, dimensoes: { altura: 2, largura: 17, comprimento: 23 } }],
});

const renderCart = (props) =>
  render(
    <CartSidebar
        isOpen
        toggleCart={jest.fn()}
        removeFromCart={jest.fn()}
        updateCartItemQuantity={jest.fn()}
        onCheckoutClick={jest.fn()}
        {...props}
      />
  );

describe('CartSidebar — frete', () => {
  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(OK_BODY) })
    );
  });

  afterEach(() => {
    delete global.fetch;
    document.documentElement.removeAttribute('data-cart-open');
  });

  it('mostra o campo de CEP assim que há produto no carrinho', () => {
    renderCart({ cart: [item(79.9)] });
    expect(screen.getByLabelText('CEP para cálculo de frete')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('com CEP já informado antes, calcula sozinho ao abrir e soma no total', async () => {
    window.localStorage.setItem('md_frete_destino', JSON.stringify({ cep: '01001000' }));
    renderCart({ cart: [item(79.9)] });

    await waitFor(() => expect(screen.getByText('Frete (Jadlog)')).toBeInTheDocument());
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).cepDestino).toBe('01001000');
    // 79,90 + 19,06 (mais econômica)
    expect(screen.getByText('R$ 98,96')).toBeInTheDocument();
  });

  it('a partir de R$ 250 a opção mais econômica fica grátis no carrinho', async () => {
    window.localStorage.setItem('md_frete_destino', JSON.stringify({ cep: '01001000' }));
    renderCart({ cart: [item(125, 2)] });

    await waitFor(() => expect(screen.getByText('Frete (Jadlog)')).toBeInTheDocument());
    expect(screen.getAllByText('Grátis').length).toBeGreaterThan(0);
    expect(screen.getByText('R$ 250,00', { selector: 'strong' })).toBeInTheDocument();
  });

  it('carrinho fechado não chama a API de frete', () => {
    window.localStorage.setItem('md_frete_destino', JSON.stringify({ cep: '01001000' }));
    renderCart({ cart: [item(79.9)], isOpen: false });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('avisa o widget de WhatsApp para se esconder enquanto o carrinho está aberto', () => {
    const { rerender } = renderCart({ cart: [item(79.9)] });
    expect(document.documentElement.getAttribute('data-cart-open')).toBe('true');

    rerender(
      <CartSidebar isOpen={false} toggleCart={jest.fn()} cart={[item(79.9)]}
          removeFromCart={jest.fn()} updateCartItemQuantity={jest.fn()} onCheckoutClick={jest.fn()} />
    );
    expect(document.documentElement.getAttribute('data-cart-open')).toBeNull();
  });
});
