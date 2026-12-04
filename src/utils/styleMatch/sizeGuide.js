import { SIZE_MEASUREMENTS, SIZE_ORDER, HOW_TO_MEASURE, SIZE_DISCLAIMER } from '../../config/sizeChart';

export { HOW_TO_MEASURE, SIZE_DISCLAIMER };

/**
 * Linhas da tabela de medidas para orientar a escolha.
 * - Tamanho informado: a linha dele e as vizinhas.
 * - "duvida": a tabela completa e o passo a passo de como medir.
 * @param {string|null} sizeOptionId P | M | G | GG | duvida
 */
export function getSizeGuide(sizeOptionId) {
  const rowOf = (size) => ({ size, ...SIZE_MEASUREMENTS[size], highlight: size === sizeOptionId });

  if (sizeOptionId === 'duvida') {
    return { selected: null, rows: SIZE_ORDER.map(rowOf), showHowToMeasure: true };
  }
  const index = SIZE_ORDER.indexOf(sizeOptionId);
  if (index < 0) return null;
  const sizes = SIZE_ORDER.slice(Math.max(0, index - 1), index + 2);
  return { selected: sizeOptionId, rows: sizes.map(rowOf), showHowToMeasure: false };
}
