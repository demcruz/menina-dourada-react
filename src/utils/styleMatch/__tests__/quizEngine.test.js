import fc from 'fast-check';
import config from '../../../config/styleMatch/quizzes.v1.json';
import {
  validateQuizConfig,
  resolveProfile,
  createQuizReducer,
  initQuizState,
  isCompleteAnswers,
  RESULT_STEP,
} from '../quizEngine';

const quizzes = config.quizzes;
const byId = Object.fromEntries(quizzes.map((q) => [q.id, q]));

/** Gera respostas válidas (uma opção por pergunta) para um quiz. */
const answersArb = (quiz) =>
  fc.tuple(...quiz.questions.map((q) => fc.constantFrom(...q.options.map((o) => o.id)))).map((ids) =>
    Object.fromEntries(quiz.questions.map((q, i) => [q.id, ids[i]]))
  );

describe('configuração dos quizzes', () => {
  it('tem os 4 quizzes na ordem dos cards', () => {
    expect(quizzes.map((q) => q.id)).toEqual(['biquini', 'maio', 'fitness', 'canga']);
  });

  it.each(quizzes.map((q) => [q.id, q]))('%s é válido (5 perguntas, ids únicos, perfis existentes)', (_id, quiz) => {
    expect(validateQuizConfig(quiz)).toEqual([]);
  });

  it('usa exatamente as perguntas e opções pedidas', () => {
    const titulos = (id) => byId[id].questions.map((q) => q.title);
    const opcoes = (id, qi) => byId[id].questions[qi].options.map((o) => o.label);
    expect(titulos('biquini')[0]).toBe('Qual modelo de biquíni você prefere?');
    expect(opcoes('biquini', 0)).toEqual(['Cortininha', 'Cintura alta', 'Tomara que caia', 'Top com sustentação', 'Quero descobrir']);
    expect(opcoes('maio', 0)).toEqual(['Clássico', 'Decotado', 'Com recortes', 'Esportivo', 'Quero descobrir']);
    expect(opcoes('fitness', 1)).toEqual(['Legging', 'Short', 'Top', 'Conjunto completo', 'Quero sugestões']);
    expect(opcoes('canga', 4)).toEqual(['Novas amarrações', 'Combinações de cores', 'Looks completos', 'Todas as opções']);
    for (const id of ['biquini', 'maio', 'fitness']) {
      expect(opcoes(id, 4)).toEqual(['P', 'M', 'G', 'GG', 'Tenho dúvidas']);
    }
    expect(byId.canga.sizeQuestionId).toBeNull();
  });

  it('acusa problemas em uma configuração quebrada', () => {
    const quebrado = { ...byId.biquini, questions: byId.biquini.questions.slice(0, 4) };
    expect(validateQuizConfig(quebrado).length).toBeGreaterThan(0);
    const perfilInexistente = JSON.parse(JSON.stringify(byId.biquini));
    perfilInexistente.questions[0].options[0].profileWeights = { fantasma: 2 };
    expect(validateQuizConfig(perfilInexistente).join(' ')).toMatch(/perfil inexistente/);
  });
});

describe('resolveProfile', () => {
  it.each(quizzes.map((q) => [q.id, q]))('%s: sempre devolve um perfil existente e é determinístico', (_id, quiz) => {
    const ids = quiz.profiles.map((p) => p.id);
    fc.assert(
      fc.property(answersArb(quiz), (answers) => {
        const p1 = resolveProfile(quiz, answers);
        const shuffled = Object.fromEntries(Object.entries(answers).reverse());
        expect(ids).toContain(p1);
        expect(resolveProfile(quiz, shuffled)).toBe(p1);
      }),
      { numRuns: 200 }
    );
  });

  it('"Quero descobrir" deixa a pergunta de valor decidir', () => {
    const a = { modelo: 'descobrir', valor: 'sustentacao', local: 'praia', cores: 'neutras', tamanho: 'M' };
    expect(resolveProfile(byId.biquini, a)).toBe('sustentacao');
  });

  it('empate é resolvido pela pergunta de maior prioridade', () => {
    // modelo → marquinha (2), valor → elegancia (2): vence o modelo (prioridade 3)
    const a = { modelo: 'cortininha', valor: 'elegancia', local: 'piscina', cores: 'terrosos', tamanho: 'P' };
    expect(resolveProfile(byId.biquini, a)).toBe('marquinha');
  });
});

describe('quizReducer', () => {
  const quiz = byId.maio;
  const reducer = createQuizReducer(quiz);

  it('não avança sem resposta e avança com resposta', () => {
    let s = initQuizState(quiz);
    s = reducer(s, { type: 'NEXT' });
    expect(s.step).toBe(0);
    s = reducer(s, { type: 'SELECT', questionId: 'estilo', optionId: 'classico' });
    s = reducer(s, { type: 'NEXT' });
    expect(s.step).toBe(1);
  });

  it('ignora opção que não pertence à pergunta', () => {
    const s = reducer(initQuizState(quiz), { type: 'SELECT', questionId: 'estilo', optionId: 'inventada' });
    expect(s.answers).toEqual({});
  });

  it('voltar preserva a resposta e reiniciar limpa tudo', () => {
    let s = initQuizState(quiz);
    s = reducer(s, { type: 'SELECT', questionId: 'estilo', optionId: 'recortes' });
    s = reducer(s, { type: 'NEXT' });
    s = reducer(s, { type: 'BACK' });
    expect(s.step).toBe(0);
    expect(s.answers.estilo).toBe('recortes');
    expect(reducer(s, { type: 'BACK' }).step).toBe(0);
    s = reducer(s, { type: 'RESTART' });
    expect(s).toEqual(initQuizState(quiz));
  });

  it('chega ao resultado depois da quinta pergunta', () => {
    let s = initQuizState(quiz);
    for (const q of quiz.questions) {
      s = reducer(s, { type: 'SELECT', questionId: q.id, optionId: q.options[0].id });
      s = reducer(s, { type: 'NEXT' });
    }
    expect(s.step).toBe(RESULT_STEP);
    expect(isCompleteAnswers(quiz, s.answers)).toBe(true);
    expect(reducer(s, { type: 'NEXT' }).step).toBe(RESULT_STEP);
  });
});
