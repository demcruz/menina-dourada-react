import fc from 'fast-check';
import config from '../../../config/styleMatch/quizzes.v1.json';
import catalogo from '../__fixtures__/catalogo-2026-12-03.json';
import { recommend, crossSell, variationSizes, isAvailable, normalizar, stockVariations } from '../recommender';
import { getProductCategory } from '../../productCategory';
import { colorFamiliesOf } from '../../../config/styleMatch/colorFamilies';

const byId = Object.fromEntries(config.quizzes.map((q) => [q.id, q]));

const answersArb = (quiz) =>
  fc.tuple(...quiz.questions.map((q) => fc.constantFrom(...q.options.map((o) => o.id)))).map((ids) =>
    Object.fromEntries(quiz.questions.map((q, i) => [q.id, ids[i]]))
  );

// Catálogo gerado: nomes/tags com palavras do dicionário, estoque e ativo aleatórios
const WORDS = ['cortininha', 'fio dental', 'bojo', 'sem bojo', 'sustentação', 'não tem bojo', 'tomara que caia', 'conjunto', 'short', 'top', 'legging', 'pompom', 'tropical', 'franjas', 'viscose', 'recorte', 'academia', 'corrida', 'elegante', 'liso'];
const NOMES = ['Biquíni', 'Maiô', 'Canga', 'Conjunto Fitness', 'Legging Fitness', 'Short Fitness', 'Saída de Praia'];
const CORES = ['Preto', 'Branco', 'Vermelho', 'Rosa / Azul', 'Verde Militar', 'Marsala', 'Multicolorido', 'Tropical', 'Nude'];
const TAMANHOS = [['P'], ['M'], ['G'], ['GG'], ['P', 'M', 'G'], 'Único', ['PP', 'P']];

const variationArb = fc.record({
  id: fc.uuid(),
  cor: fc.constantFrom(...CORES),
  tamanho: fc.constantFrom(...TAMANHOS),
  estoque: fc.integer({ min: 0, max: 5 }),
  precoVenda: fc.integer({ min: 30, max: 200 }),
});
const productArb = fc.record({
  id: fc.uuid(),
  nome: fc.tuple(fc.constantFrom(...NOMES), fc.subarray(WORDS, { maxLength: 2 })).map(([n, w]) => [n, ...w].join(' ')),
  tags: fc.subarray(WORDS, { maxLength: 3 }),
  descricao: fc.subarray(WORDS, { maxLength: 3 }).map((w) => w.join(', ')),
  ativo: fc.constantFrom(true, true, true, false),
  variacoes: fc.array(variationArb, { minLength: 1, maxLength: 3 }),
});
const catalogArb = fc.array(productArb, { maxLength: 25 });

const quizIdArb = fc.constantFrom('biquini', 'maio', 'fitness', 'canga');
const scenarioArb = quizIdArb.chain((id) => fc.record({ quiz: fc.constant(byId[id]), answers: answersArb(byId[id]), products: catalogArb }));

const sizeOf = (quiz, answers) => {
  const id = quiz.sizeQuestionId && answers[quiz.sizeQuestionId];
  return ['P', 'M', 'G', 'GG'].includes(id) ? id : null;
};

describe('recommend — propriedades', () => {
  const run = (prop) => fc.assert(fc.property(scenarioArb, prop), { numRuns: 300 });

  it('só produtos disponíveis, sem repetição, no máximo 3', () =>
    run(({ quiz, answers, products }) => {
      const { items } = recommend({ quiz, answers, products });
      expect(items.length).toBeLessThanOrEqual(3);
      expect(new Set(items.map((i) => i.product.id)).size).toBe(items.length);
      items.forEach((i) => expect(isAvailable(i.product)).toBe(true));
    }));

  it('só produtos da categoria do quiz', () =>
    run(({ quiz, answers, products }) => {
      recommend({ quiz, answers, products }).items.forEach((i) => expect(getProductCategory(i.product)).toBe(quiz.category));
    }));

  // Com tamanho: recomendado = variante com estoque só daquele tamanho; "a confirmar" =
  // tamanho dentro de variante com vários tamanhos e um estoque. "Único" nunca vale como o tamanho.
  const singleSizeStock = (p, size) => stockVariations(p).some((v) => { const g = variationSizes(v).filter((s) => s !== 'UNICO'); return g.length === 1 && g[0] === size; });
  const sharedStock = (p, size) => stockVariations(p).some((v) => variationSizes(v).length > 1 && variationSizes(v).includes(size));
  it('valida o tamanho por variante (recomendado x a confirmar)', () =>
    run(({ quiz, answers, products }) => {
      const size = sizeOf(quiz, answers);
      const r = recommend({ quiz, answers, products });
      const ok = r.items.every((i) => !size || (singleSizeStock(i.product, size) && variationSizes(i.displayVariation).includes(size) && i.displayVariation.estoque > 0))
        && r.toConfirm.every((i) => Boolean(size) && !singleSizeStock(i.product, size) && sharedStock(i.product, size));
      expect(ok).toBe(true);
      expect(r.toConfirm.length).toBeLessThanOrEqual(2);
    }));

  it('não cita a mesma evidência duas vezes nem atributo negado', () =>
    run(({ quiz, answers, products }) => {
      const r = recommend({ quiz, answers, products });
      [...r.items, ...r.toConfirm].forEach(({ reasons }) => {
        const terms = reasons.filter((x) => x.type === 'keyword').map((x) => normalizar(x.term));
        expect(new Set(terms).size).toBe(terms.length);
      });
    }));

  const reasonIsTrue = (product, r) => {
    if (r.type === 'keyword') {
      const fieldText = r.field === 'tags' ? (product.tags || []).join(' · ') : product[r.field];
      return String(fieldText).includes(r.term);
    }
    if (r.type === 'color') return product.variacoes.some((v) => v.cor === r.cor && v.estoque > 0);
    if (r.type === 'size') return product.variacoes.some((v) => v.estoque > 0 && variationSizes(v).includes(r.size));
    return false; // tipo de motivo desconhecido nunca é aceito
  };

  it('todo motivo corresponde a um atributo real do produto', () =>
    run(({ quiz, answers, products }) => {
      recommend({ quiz, answers, products }).items.forEach(({ product, reasons }) => {
        reasons.forEach((r) => expect(reasonIsTrue(product, r)).toBe(true));
      });
    }));

  it('é determinístico', () =>
    run(({ quiz, answers, products }) => {
      const a = recommend({ quiz, answers, products });
      const b = recommend({ quiz, answers: { ...answers }, products: [...products] });
      expect(b.items.map((i) => i.product.id)).toEqual(a.items.map((i) => i.product.id));
    }));

  it('venda complementar: disponível, sem repetir recomendados, no máximo 2', () =>
    run(({ quiz, answers, products }) => {
      const rec = recommend({ quiz, answers, products });
      const ids = rec.items.map((i) => i.product.id);
      const extra = crossSell({ quiz, answers, products, excludeIds: ids });
      expect(extra.length).toBeLessThanOrEqual(2);
      extra.forEach((x) => {
        expect(isAvailable(x.product)).toBe(true);
        expect(ids).not.toContain(x.product.id);
      });
      expect(new Set(extra.map((x) => x.product.id)).size).toBe(extra.length);
    }));
});

describe('recommend — catálogo real (03/12/2026)', () => {
  it('biquíni cortininha + neutras + P: prioriza cortininha em estoque', () => {
    const answers = { modelo: 'cortininha', valor: 'marquinha', local: 'praia', cores: 'neutras', tamanho: 'P' };
    const { items, fallback } = recommend({ quiz: byId.biquini, answers, products: catalogo });
    expect(fallback).toBe(false);
    expect(normalizar(items[0].product.nome + ' ' + items[0].product.tags.join(' ') + ' ' + items[0].product.descricao)).toContain('cortininha');
    expect(items[0].reasons.some((r) => r.type === 'keyword')).toBe(true);
  });

  it('fitness + legging: não inventa legging e mantém conjuntos disponíveis sem motivo falso', () => {
    const answers = { atividade: 'caminhada', peca: 'legging', valor: 'cobertura', estilo: 'elegante', tamanho: 'M' };
    const { items } = recommend({ quiz: byId.fitness, answers, products: catalogo });
    expect(items.length).toBeGreaterThan(0);
    items.forEach((i) => {
      expect(normalizar(i.product.nome)).not.toContain('legging');
      // "legging" só vale no nome: a tag "legging bolso lateral" de um conjunto não vira motivo
      expect(i.reasons.some((r) => normalizar(r.term || '').includes('legging'))).toBe(false);
    });
  });

  it('fitness: sem peça inferior avulsa no catálogo, a venda complementar fica vazia', () => {
    const answers = { atividade: 'musculacao', peca: 'top', valor: 'sustentacao', estilo: 'colorido', tamanho: 'G' };
    expect(crossSell({ quiz: byId.fitness, answers, products: catalogo })).toEqual([]);
  });

  it('maiô + "Tenho dúvidas" não filtra por tamanho', () => {
    const answers = { estilo: 'descobrir', prioridade: 'elegancia', local: 'resort', cores: 'neutras', tamanho: 'duvida' };
    const { items } = recommend({ quiz: byId.maio, answers, products: catalogo });
    expect(items.length).toBe(3);
    expect(items[0].reasons.some((r) => /detalhe dourado|um ombro|elegan|sofistic/i.test(normalizar(r.term || '')))).toBe(true);
  });

  it('canga + "Ambos": complementa com biquíni e maiô', () => {
    const answers = { uso: 'saia', estilo: 'tropical', combinar: 'ambos', ocasiao: 'praia', aprender: 'amarracoes' };
    const extra = crossSell({ quiz: byId.canga, answers, products: catalogo });
    expect(extra.map((x) => getProductCategory(x.product)).sort()).toEqual(['biquinis', 'maios']);
  });

  it('teste do Diego: sustentação + GG não indica cortininha "sem bojo" nem tamanho único', () => {
    const answers = { modelo: 'top_sustentacao', valor: 'sustentacao', local: 'praia', cores: 'neutras', tamanho: 'GG' };
    const r = recommend({ quiz: byId.biquini, answers, products: catalogo });
    const todos = [...r.items, ...r.toConfirm];
    expect(todos.some((i) => /cortininha/i.test(i.product.nome))).toBe(false);
    expect(todos.some((i) => /vinho/i.test(i.product.nome))).toBe(false);
    expect(todos.flatMap((i) => i.reasons).some((x) => /bojo/i.test(x.text))).toBe(false);
    expect(r.fallback).toBe(true); // nenhum biquíni com GG confirmado hoje
  });

  it('"sem bojo" não conta como bojo; "contém bojo" conta', () => {
    const answers = { modelo: 'top_sustentacao', valor: 'conforto', local: 'praia', cores: 'neutras', tamanho: 'M' };
    const base = { categoria: 'Roupas de banho > Biquínis', ativo: true, tags: [] };
    const produtos = [
      { ...base, id: 'a', nome: 'Biquíni A', descricao: 'Cortininha fita (sem bojo).', variacoes: [{ cor: 'Preto', tamanho: ['M'], estoque: 1 }] },
      { ...base, id: 'b', nome: 'Biquíni B', descricao: 'Top com bojo removível.', variacoes: [{ cor: 'Preto', tamanho: ['M'], estoque: 1 }] },
    ];
    const r = recommend({ quiz: byId.biquini, answers, products: produtos });
    expect(r.items.map((i) => i.product.id)).toEqual(['b']);
    expect(r.items[0].reasons.filter((x) => x.type === 'keyword').map((x) => x.term)).toEqual(['bojo']);
  });

  it('marquinha + GG: cortininha com estoque compartilhado vai para "a confirmar"', () => {
    const answers = { modelo: 'cortininha', valor: 'marquinha', local: 'praia', cores: 'neutras', tamanho: 'GG' };
    const r = recommend({ quiz: byId.biquini, answers, products: catalogo });
    expect(r.items).toEqual([]);
    expect(r.toConfirm.map((i) => i.product.nome)).toEqual([expect.stringMatching(/Cortininha/)]);
    expect(r.toConfirm[0].sizeStatus).toBe('shared');
  });

  it('fitness GG: só conjuntos com variante GG em estoque, como confirmados', () => {
    const answers = { atividade: 'musculacao', peca: 'conjunto', valor: 'sustentacao', estilo: 'colorido', tamanho: 'GG' };
    const r = recommend({ quiz: byId.fitness, answers, products: catalogo });
    expect(r.items.length).toBeGreaterThan(0);
    r.items.forEach((i) => {
      expect(i.sizeStatus).toBe('confirmed');
      expect(variationSizes(i.displayVariation)).toEqual(['GG']);
    });
    expect(r.items.some((i) => /SHORT DUPLO|TOP FAIXA/i.test(i.product.nome))).toBe(false); // não têm GG
  });

  it('motivo de palavra-chave mostra o termo original com acento', () => {
    const answers = { atividade: 'musculacao', peca: 'conjunto', valor: 'sustentacao', estilo: 'esportivo', tamanho: 'M' };
    const { items } = recommend({ quiz: byId.fitness, answers, products: catalogo });
    const termos = items.flatMap((i) => i.reasons.filter((r) => r.type === 'keyword').map((r) => r.term));
    expect(termos).toContain('sustentação');
  });
});

describe('colorFamiliesOf', () => {
  it.each([
    ['Preto', ['neutras']],
    ['Verde Militar', ['terrosos']],
    ['Verde', ['vibrantes']],
    ['MULTICOLORIDO', ['estampadas']],
    ['Marrom/ castanho', ['terrosos']],
    ['Preto e Branco', ['neutras']],
    ['marsala', ['terrosos']],
  ])('%s → %j', (cor, esperado) => {
    expect(colorFamiliesOf(cor)).toEqual(esperado);
  });
});
