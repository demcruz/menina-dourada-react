import { getProductCategory } from '../productCategory';
import catalogo from '../styleMatch/__fixtures__/catalogo-2026-12-03.json';

describe('getProductCategory (regressão do filtro da loja)', () => {
  it('classifica os 24 produtos reais como na vitrine', () => {
    const contagem = catalogo.reduce((acc, p) => {
      const c = getProductCategory(p);
      acc[c] = (acc[c] || 0) + 1;
      return acc;
    }, {});
    expect(contagem).toEqual({ biquinis: 8, maios: 4, fitness: 4, cangas: 7, saidas: 1 });
  });

  it.each([
    ['Canga Saída de Praia Terracota', '', 'cangas'],
    ['Calça Saída de Praia Preta', '', 'saidas'],
    ['Biquine Preto Tradicional', 'Roupas de banho > Biquínis', 'biquinis'],
    ['CONJUNTO DUO', 'Vestuário > Roupas esportivas', 'fitness'],
    ['Maiô Malibu Rosa', '', 'maios'],
    ['Produto sem pistas', '', 'outros'],
  ])('%s → %s', (nome, categoria, esperado) => {
    expect(getProductCategory({ nome, categoria })).toBe(esperado);
  });
});
