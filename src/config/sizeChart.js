/**
 * Tabela de medidas da loja (cm) — fonte única em sizeChart.json.
 * Usada na página de produto, no resultado do Style Match e no e-mail da
 * consultoria (a Lambda recebe uma cópia do JSON pelo script de sincronização).
 * Valores de referência: o tamanho deve ser confirmado comparando as medidas do corpo.
 */
import data from './sizeChart.json';

export const SIZE_MEASUREMENTS = data.measurements;
export const SIZE_ORDER = Object.keys(data.measurements);
export const HOW_TO_MEASURE = data.howToMeasure;
export const SIZE_DISCLAIMER = data.disclaimer;
