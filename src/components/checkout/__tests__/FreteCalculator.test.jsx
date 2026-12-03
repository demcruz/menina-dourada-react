import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import FreteCalculator from '../FreteCalculator';

const baseProps = {
  cepDestino: '',
  servicoSelecionado: null,
  freteValor: null,
  status: 'idle',
  errorMessage: '',
  errorType: null,
  opcoesFrete: [],
  onCepChange: jest.fn(),
  onServicoChange: jest.fn(),
  onCalcular: jest.fn(),
};

describe('FreteCalculator', () => {
  it('formata CEP colado com ponto e hífen e libera o cálculo', () => {
    const onCalcular = jest.fn();
    render(<FreteCalculator {...baseProps} onCalcular={onCalcular} />);

    const input = screen.getByLabelText('CEP para cálculo de frete');
    fireEvent.change(input, { target: { value: '20.230-014' } });

    expect(input.value).toBe('20230-014');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onCalcular).toHaveBeenCalledWith('20230014');
  });

  it('erro temporário: mantém o campo com o CEP e oferece "Tentar novamente"', () => {
    const onCalcular = jest.fn();
    render(
      <FreteCalculator
        {...baseProps}
        cepDestino="20230014"
        status="error"
        errorType="temporario"
        errorMessage="Não conseguimos calcular o frete agora. Tente novamente em alguns segundos."
        onCalcular={onCalcular}
      />
    );

    expect(screen.getByLabelText('CEP para cálculo de frete').value).toBe('20230-014');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onCalcular).toHaveBeenCalledWith('20230014');
  });

  it('mostra "Mais econômica" e "Mais rápida", sem detalhar envios por origem', () => {
    render(
      <FreteCalculator
        {...baseProps}
        cepDestino="01001000"
        status="success"
        servicoSelecionado="Jadlog"
        freteValor={19.06}
        shipmentsInfo="Chega em 2 pacotes (GO + RJ)"
        opcoesFrete={[
          { key: 'Jadlog', price: 19.06, prazoLabel: '5-9 dias úteis', isEconomica: true, isRapida: false,
            meta: { parts: [{ originUF: 'GO', price: 10 }, { originUF: 'RJ', price: 9.06 }] } },
          { key: 'SEDEX', price: 39.38, prazoLabel: '1-4 dias úteis', isEconomica: false, isRapida: true, meta: null },
        ]}
      />
    );

    expect(screen.getByText('Mais econômica')).toBeInTheDocument();
    expect(screen.getByText('Mais rápida')).toBeInTheDocument();
    expect(screen.queryByText(/Envio (GO|RJ)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chega em 2 pacotes/)).not.toBeInTheDocument();
  });

  it('frete grátis: mostra "Grátis" com o preço original riscado', () => {
    render(
      <FreteCalculator
        {...baseProps}
        cepDestino="01001000"
        status="success"
        servicoSelecionado="Jadlog"
        freteValor={0}
        opcoesFrete={[
          { key: 'Jadlog', price: 0, originalPrice: 19.06, freteGratis: true, isEconomica: true, prazoLabel: '5-9 dias úteis' },
          { key: 'SEDEX', price: 39.38, isRapida: true, prazoLabel: '1-4 dias úteis' },
        ]}
      />
    );

    expect(screen.getByText('Grátis')).toBeInTheDocument();
    expect(screen.getByText('R$ 19,06').tagName).toBe('S');
    expect(screen.getByText('R$ 39,38')).toBeInTheDocument();
  });

  it('CEP não encontrado: pede para corrigir, sem botão de nova tentativa', () => {
    render(
      <FreteCalculator
        {...baseProps}
        cepDestino="99999999"
        status="error"
        errorType="cep"
        errorMessage="Não encontramos esse CEP. Confira os números e digite novamente."
      />
    );

    const input = screen.getByLabelText('CEP para cálculo de frete');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/Confira os números e digite novamente/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });
});
