/**
 * Cards da seção "Descubra o que combina com você".
 * Arquivo leve, carregado com a home: o JSON dos quizzes só é baixado
 * quando a visitante abre um card. Os ids precisam existir em quizzes.v1.json
 * (verificado em teste). Fotos reais do catálogo, servidas pelo próprio site.
 */
export const STYLE_MATCH_CARDS = [
  {
    quizId: 'biquini',
    title: 'Meu biquíni ideal',
    description: 'Descubra o modelo, as cores e o tamanho que mais combinam com você.',
    image: '/img/estilo/biquini',
    imageAlt: 'Modelo usando o Biquíni Vermelho Red Shell da Menina Dourada',
  },
  {
    quizId: 'maio',
    title: 'Meu maiô ideal',
    description: 'Encontre o maiô certo para o seu estilo e para onde você vai usar.',
    image: '/img/estilo/maio',
    imageAlt: 'Modelo usando o Maiô Aurora um ombro só preto com detalhe dourado',
  },
  {
    quizId: 'fitness',
    title: 'Meu estilo fitness',
    description: 'Looks de treino pensados para a sua atividade e o seu ritmo.',
    image: '/img/estilo/fitness',
    imageAlt: 'Modelo usando o Conjunto Short Bolso da Menina Dourada',
  },
  {
    quizId: 'canga',
    title: 'Minha canga, meus looks',
    description: 'Amarrações, combinações e a canga que tem a sua cara.',
    image: '/img/estilo/canga',
    imageAlt: 'Modelo usando a Canga Saída de Praia Terracota amarrada como saia',
  },
];

export const STYLE_MATCH_SECTION_ID = 'descubra';
export const LEAD_SOURCE = 'style_match';
