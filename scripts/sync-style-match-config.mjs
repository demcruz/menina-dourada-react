/**
 * Copia para a leads-coupons-lambda os arquivos do Style Match que o site e o
 * servidor precisam compartilhar (textos dos quizzes, tabela de medidas e o
 * cálculo de perfil). Rode depois de editar qualquer um deles:
 *   node scripts/sync-style-match-config.mjs
 * O teste da Lambda (style-match-sync.test.mjs) falha se as cópias divergirem.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lambda = join(root, '..', 'meninadourada_backend_lambda', 'leads-coupons-lambda', 'style-match');
const dashboard = join(root, '..', 'menina-dourada-dashboard', 'src', 'config');

const FILES = [
  ['src/config/styleMatch/quizzes.v1.json', join(lambda, 'quizzes.v1.json')],
  ['src/config/sizeChart.json', join(lambda, 'size-chart.json')],
  ['src/utils/styleMatch/profileCore.js', join(lambda, 'profile-core.mjs')],
  // Dashboard: rótulos de perguntas, respostas e perfis no detalhe do lead
  ['src/config/styleMatch/quizzes.v1.json', join(dashboard, 'styleMatchQuizzes.v1.json')],
];

for (const [from, to] of FILES) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(root, from), to);
  console.log(`${from} → ${to.replace(join(root, '..'), '').replace(/\\/g, '/')}`);
}
