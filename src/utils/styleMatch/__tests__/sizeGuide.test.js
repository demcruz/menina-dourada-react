import { getSizeGuide } from '../sizeGuide';
import { saveAttribution, readAttribution, restoreAttribution } from '../attribution';

describe('getSizeGuide', () => {
  it('mostra o tamanho e os vizinhos, com destaque', () => {
    const g = getSizeGuide('M');
    expect(g.rows.map((r) => r.size)).toEqual(['P', 'M', 'G']);
    expect(g.rows.find((r) => r.highlight).size).toBe('M');
    expect(g.rows[1]).toMatchObject({ busto: '86–90', cintura: '68–72', quadril: '94–98' });
    expect(g.showHowToMeasure).toBe(false);
  });

  it('nas pontas pega só o vizinho que existe', () => {
    expect(getSizeGuide('P').rows.map((r) => r.size)).toEqual(['PP', 'P', 'M']);
    expect(getSizeGuide('GG').rows.map((r) => r.size)).toEqual(['G', 'GG', 'XG']);
  });

  it('"Tenho dúvidas" mostra a tabela completa e como medir', () => {
    const g = getSizeGuide('duvida');
    expect(g.rows.length).toBe(7);
    expect(g.showHowToMeasure).toBe(true);
    expect(g.rows.some((r) => r.highlight)).toBe(false);
  });

  it('sem resposta de tamanho, sem guia', () => {
    expect(getSizeGuide(null)).toBeNull();
    expect(getSizeGuide('XYZ')).toBeNull();
  });
});

describe('atribuição do Style Match', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.gtag = jest.fn();
  });
  afterEach(() => { delete window.gtag; });

  it('grava sem dados pessoais e define as propriedades de usuário', () => {
    saveAttribution({ quizId: 'biquini', quizVersion: '2026-12-v1', profileId: 'marquinha' }, 1000);
    expect(JSON.parse(window.localStorage.getItem('md_style_match'))).toEqual({ quizId: 'biquini', quizVersion: '2026-12-v1', profileId: 'marquinha', at: 1000 });
    expect(window.gtag).toHaveBeenCalledWith('set', 'user_properties', { style_match_quiz: 'biquini', style_match_version: '2026-12-v1' });
  });

  it('expira depois de 30 dias', () => {
    saveAttribution({ quizId: 'canga', quizVersion: '2026-12-v1', profileId: 'tropical' }, 0);
    expect(readAttribution(29 * 86400000)).not.toBeNull();
    expect(readAttribution(31 * 86400000)).toBeNull();
  });

  it('restaura as propriedades na inicialização', () => {
    saveAttribution({ quizId: 'maio', quizVersion: '2026-12-v1', profileId: 'ativa' }, Date.now());
    window.gtag.mockClear();
    restoreAttribution();
    expect(window.gtag).toHaveBeenCalledWith('set', 'user_properties', { style_match_quiz: 'maio', style_match_version: '2026-12-v1' });
  });
});
