import { isFreteGratisElegivel, aplicarFreteGratis, baseFreteGratis } from '../freeShipping';

const OPCOES = [
  { key: 'Jadlog', price: 19.06, isEconomica: true, isRapida: false },
  { key: 'PAC', price: 26.78, isEconomica: false, isRapida: false },
  { key: 'SEDEX', price: 39.38, isEconomica: false, isRapida: true },
];

describe('regra de frete grátis', () => {
  it.each([
    [249.99, false],
    [250.0, true],
    [250.01, true],
  ])('subtotal R$ %s sem cupom → grátis: %s', (subtotal, esperado) => {
    expect(isFreteGratisElegivel({ subtotal })).toBe(esperado);
  });

  it.each([
    [265, 15, true],    // 265 − 15 = 250,00 → conta
    [265, 15.01, false], // 249,99 → não conta
    [300, 49.99, true],  // 250,01
  ])('subtotal R$ %s com cupom de R$ %s → grátis: %s', (subtotal, desconto, esperado) => {
    expect(isFreteGratisElegivel({ subtotal, couponDiscount: desconto })).toBe(esperado);
  });

  it('não sofre com arredondamento de ponto flutuante (3 × 83,33 + 0,01)', () => {
    const subtotal = 83.33 * 3 + 0.01; // 250.00000000000003 ou 249.99999999999997
    expect(baseFreteGratis(subtotal)).toBe(250);
    expect(isFreteGratisElegivel({ subtotal })).toBe(true);
  });

  it('cupom de frete grátis libera o benefício sem valor mínimo', () => {
    expect(isFreteGratisElegivel({ subtotal: 79.9, cupomFreteGratis: true })).toBe(true);
  });

  it('zera só a opção mais econômica e guarda o preço original', () => {
    const resultado = aplicarFreteGratis(OPCOES, true);
    expect(resultado.find(o => o.key === 'Jadlog')).toMatchObject({ price: 0, originalPrice: 19.06, freteGratis: true });
    expect(resultado.find(o => o.key === 'PAC').price).toBe(26.78);
    expect(resultado.find(o => o.key === 'SEDEX').price).toBe(39.38);
  });

  it('sem direito ao benefício, mantém todos os preços', () => {
    expect(aplicarFreteGratis(OPCOES, false)).toEqual(OPCOES);
    expect(aplicarFreteGratis([], true)).toEqual([]);
  });
});
