/**
 * Categoria de vitrine de um produto (mesmo critério dos filtros da loja).
 * Usado pelo ProductGrid e pelo motor de recomendação do Style Match.
 *
 * O nome do produto é mais confiável que o campo `categoria` do backend,
 * por isso é verificado primeiro.
 * @returns {'cangas'|'saidas'|'maios'|'biquinis'|'fitness'|'acessorios'|'outros'}
 */
export const getProductCategory = (product) => {
  const nome = product?.nome?.toLowerCase() || '';
  const categoria = product?.categoria?.toLowerCase() || '';

  if (nome.includes('canga')) return 'cangas';
  if (nome.includes('saída') || nome.includes('saida')) return 'saidas';
  if (nome.includes('maiô') || nome.includes('maio')) return 'maios';
  if (nome.includes('biquíni') || nome.includes('biquini')) return 'biquinis';
  if (nome.includes('fitness') || nome.includes('legging')) return 'fitness';

  // Acessórios só pelo nome se explicitamente mencionado
  if (nome.includes('acessório') || nome.includes('acessorio')) return 'acessorios';

  // Fallback: campo categoria do backend (menos confiável)
  if (categoria) {
    if (categoria.includes('biquini') || categoria.includes('biquíni')) return 'biquinis';
    if (categoria.includes('maio') || categoria.includes('maiô')) return 'maios';
    if (categoria.includes('saida') || categoria.includes('saída')) return 'saidas';
    if (categoria.includes('canga')) return 'cangas';
    if (categoria.includes('fitness') || categoria.includes('esportiv')) return 'fitness';
    // Acessórios pelo campo categoria só se o nome não indicou outra coisa
    if (categoria.includes('acessorio') || categoria.includes('acessório')) return 'acessorios';
  }

  return 'outros';
};
