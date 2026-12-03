import React from 'react';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import fc from 'fast-check';

import ProductModal, {
    sizesInStock,
    isColorSoldOut,
    getPrincipalImageIndex,
} from './ProductModal';

// Evita depender da resolução real de URLs de imagem (CloudFront) nos testes.
jest.mock('../utils/productImage', () => ({
    getMediumSrc: () => 'medium.jpg',
    getThumbSrc: () => 'thumb.jpg',
}));

const NUM_RUNS = 200;

// ---------------------------------------------------------------------------
// Modelos de referência (independentes da implementação) usados nas asserções
// ---------------------------------------------------------------------------

// Conjunto de tamanhos esperados (com estoque > 0) para uma cor, normalizados
// (trim + maiúsculas), deduplicados e preservando a ordem de primeira ocorrência.
function expectedSizesInStock(product, cor) {
    const variacoes = Array.isArray(product?.variacoes) ? product.variacoes : [];
    const seen = new Set();
    const result = [];
    for (const v of variacoes) {
        if (!v) continue;
        if (v.cor !== cor) continue;
        if (!(Number(v.estoque) > 0)) continue;
        const raw = v.tamanho;
        const sizes = Array.isArray(raw) ? raw : (raw != null ? [raw] : []);
        for (const s of sizes) {
            if (typeof s !== 'string') continue;
            const norm = s.trim().toUpperCase();
            if (!norm) continue;
            if (!seen.has(norm)) {
                seen.add(norm);
                result.push(norm);
            }
        }
    }
    return result;
}

// Índice esperado da imagem principal: primeira com isPrincipal, senão a de
// menor `order` (índice do array como desempate/ fallback), 0 se vazio.
function expectedPrincipalIndex(imagens) {
    if (!Array.isArray(imagens) || imagens.length === 0) return 0;
    const principalIdx = imagens.findIndex((img) => img && img.isPrincipal);
    if (principalIdx !== -1) return principalIdx;
    let bestIdx = 0;
    let bestOrder = Infinity;
    imagens.forEach((img, idx) => {
        const ord = Number(img?.order);
        const eff = Number.isFinite(ord) ? ord : idx;
        if (eff < bestOrder) {
            bestOrder = eff;
            bestIdx = idx;
        }
    });
    return bestIdx;
}

// ---------------------------------------------------------------------------
// Geradores (arbitraries)
// ---------------------------------------------------------------------------

const SIZE_POOL = ['PP', 'P', 'M', 'G', 'GG', 'XG'];
const COLOR_POOL = ['Azul', 'Vermelho', 'Verde', 'Preto', 'Rosa'];

// Tamanho com variação de caixa/espacos para exercitar normalização (trim/upper).
const casedSizeArb = fc
    .constantFrom(...SIZE_POOL)
    .chain((s) => fc.constantFrom(s, s.toLowerCase(), ` ${s} `, s));

// Campo `tamanho` como array (Opção A), string legada, ou eventualmente ausente.
const tamanhoFieldArb = fc.oneof(
    { weight: 5, arbitrary: casedSizeArb.map((s) => [s]) },
    { weight: 2, arbitrary: casedSizeArb },
);

// Variação "plana": cor + tamanho + estoque (estoque inclui 0 para testar esgotado).
const flatVariationArb = fc.record({
    cor: fc.constantFrom(...COLOR_POOL),
    tamanho: tamanhoFieldArb,
    estoque: fc.integer({ min: 0, max: 6 }),
});

const flatProductArb = fc.record({
    variacoes: fc.array(flatVariationArb, { minLength: 1, maxLength: 12 }),
});

// Imagem de cor com flags de principal/order variáveis.
const imageArb = fc.record({
    url: fc.constantFrom('a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'),
    altText: fc.string(),
    order: fc.integer({ min: 0, max: 5 }),
    isPrincipal: fc.boolean(),
});

// Produto centrado em cor: cores distintas, cada uma com imagens (compartilhadas
// entre suas variações de tamanho) e variações cor+tamanho com estoque.
const coloredProductArb = fc
    .uniqueArray(fc.constantFrom(...COLOR_POOL), { minLength: 2, maxLength: 4 })
    .chain((colors) =>
        fc
            .tuple(
                ...colors.map(() =>
                    fc.record({
                        imagens: fc.array(imageArb, { minLength: 0, maxLength: 4 }),
                        entries: fc.array(
                            fc.record({
                                tamanho: fc.constantFrom(...SIZE_POOL),
                                estoque: fc.integer({ min: 0, max: 6 }),
                            }),
                            { minLength: 1, maxLength: 5 },
                        ),
                    }),
                ),
            )
            .map((groups) => {
                const variacoes = [];
                colors.forEach((color, i) => {
                    const g = groups[i];
                    g.entries.forEach((e) => {
                        variacoes.push({
                            cor: color,
                            tamanho: [e.tamanho],
                            estoque: e.estoque,
                            imagens: g.imagens,
                        });
                    });
                });
                return { colors, variacoes };
            }),
    );

// Simula o estado exibido pela Vitrine após uma sequência de seleções de cor.
// A imagem e a lista de tamanhos dependem apenas da cor atualmente selecionada.
function simulateSelection(product, seq) {
    let state = { imageIndex: 0, sizes: [] };
    for (const cor of seq) {
        const firstVar = product.variacoes.find((v) => v.cor === cor);
        state = {
            imageIndex: getPrincipalImageIndex(firstVar?.imagens),
            sizes: sizesInStock(product, cor),
        };
    }
    return state;
}

// ===========================================================================
// Task 13.3 — Property 13
// ===========================================================================
describe('Property 13 - Exibição de tamanhos por estoque na Vitrine', () => {
    // Feature: product-color-size-variants, Property 13: Exibição de tamanhos por estoque na Vitrine
    // Validates: Requirements 7.3, 7.4
    it('sizesInStock retorna exatamente os tamanhos com estoque > 0 (deduped, normalizado); cor toda-zero => vazio e esgotada', () => {
        fc.assert(
            fc.property(flatProductArb, (product) => {
                const colors = [...new Set(product.variacoes.map((v) => v.cor))];

                for (const cor of colors) {
                    const result = sizesInStock(product, cor);
                    const expected = expectedSizesInStock(product, cor);

                    // Exatamente os tamanhos esperados, na mesma ordem (dedupe + ordem preservada).
                    expect(result).toEqual(expected);

                    // Sem duplicatas.
                    expect(new Set(result).size).toBe(result.length);

                    // Todos normalizados (trim + maiúsculas) e não vazios.
                    result.forEach((s) => {
                        expect(s).toBe(s.trim().toUpperCase());
                        expect(s.length).toBeGreaterThan(0);
                    });

                    // Cada tamanho exibido possui de fato alguma variação da cor com estoque > 0.
                    result.forEach((s) => {
                        const ok = product.variacoes.some((v) => {
                            if (v.cor !== cor) return false;
                            if (!(Number(v.estoque) > 0)) return false;
                            const raw = v.tamanho;
                            const arr = Array.isArray(raw) ? raw : raw != null ? [raw] : [];
                            return arr.some(
                                (t) => typeof t === 'string' && t.trim().toUpperCase() === s,
                            );
                        });
                        expect(ok).toBe(true);
                    });

                    // Req 7.4: conjunto vazio <=> cor esgotada.
                    expect(isColorSoldOut(product, cor)).toBe(expected.length === 0);
                    if (expected.length === 0) {
                        expect(result).toEqual([]);
                    }
                }
            }),
            { numRuns: NUM_RUNS },
        );
    });

    // Caso dirigido: cor com todo o estoque zerado é esgotada e não exibe tamanhos.
    it('cor com todas as variações estoque=0 é esgotada (result vazio)', () => {
        fc.assert(
            fc.property(
                fc.array(
                    fc.record({
                        cor: fc.constant('Azul'),
                        tamanho: casedSizeArb.map((s) => [s]),
                        estoque: fc.constant(0),
                    }),
                    { minLength: 1, maxLength: 6 },
                ),
                (variacoes) => {
                    const product = { variacoes };
                    expect(sizesInStock(product, 'Azul')).toEqual([]);
                    expect(isColorSoldOut(product, 'Azul')).toBe(true);
                },
            ),
            { numRuns: NUM_RUNS },
        );
    });
});

// ===========================================================================
// Task 13.4 — Property 14
// ===========================================================================
describe('Property 14 - Seleção e troca de cor na Vitrine', () => {
    // Feature: product-color-size-variants, Property 14: Seleção e troca de cor na Vitrine
    // Validates: Requirements 7.2, 7.5
    it('imagem exibida é a principal da cor atual; tamanhos recomputam para a cor atual, independente da seleção anterior', () => {
        fc.assert(
            fc.property(
                coloredProductArb,
                fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
                fc.nat(),
                fc.nat(),
                (prod, idxSeq, prevA, prevB) => {
                    const { colors, variacoes } = prod;
                    const product = { variacoes };

                    const seq = idxSeq.map((n) => colors[n % colors.length]);
                    const finalColor = seq[seq.length - 1];

                    const firstVar = variacoes.find((v) => v.cor === finalColor);
                    const imgs = firstVar?.imagens;

                    // A imagem exibida é a Imagem_Principal da cor selecionada (ou fallback).
                    const displayedIndex = getPrincipalImageIndex(imgs);
                    expect(displayedIndex).toBe(expectedPrincipalIndex(imgs));

                    if (Array.isArray(imgs) && imgs.length > 0) {
                        const principalPos = imgs.findIndex((i) => i && i.isPrincipal);
                        if (principalPos !== -1) {
                            expect(displayedIndex).toBe(principalPos);
                            expect(imgs[displayedIndex].isPrincipal).toBe(true);
                        } else {
                            // Fallback por menor `order` (índice como desempate: primeiro vence).
                            const eff = (i) => {
                                const o = Number(imgs[i]?.order);
                                return Number.isFinite(o) ? o : i;
                            };
                            imgs.forEach((_, i) => {
                                if (i < displayedIndex) {
                                    expect(eff(i)).toBeGreaterThan(eff(displayedIndex));
                                } else if (i > displayedIndex) {
                                    expect(eff(i)).toBeGreaterThanOrEqual(eff(displayedIndex));
                                }
                            });
                        }
                    } else {
                        expect(displayedIndex).toBe(0);
                    }

                    // Req 7.5: os tamanhos exibidos correspondem sempre à cor atual.
                    const displayedSizes = sizesInStock(product, finalColor);
                    expect(displayedSizes).toEqual(expectedSizesInStock(product, finalColor));

                    // Independência da seleção anterior: alcançar finalColor por caminhos
                    // diferentes produz exatamente o mesmo estado (imagem + tamanhos).
                    const colorA = colors[prevA % colors.length];
                    const colorB = colors[prevB % colors.length];
                    const stateViaA = simulateSelection(product, [colorA, finalColor]);
                    const stateViaB = simulateSelection(product, [colorB, finalColor]);
                    expect(stateViaA).toEqual(stateViaB);
                    expect(stateViaA.sizes).toEqual(displayedSizes);
                    expect(stateViaA.imageIndex).toBe(displayedIndex);
                },
            ),
            { numRuns: NUM_RUNS },
        );
    });
});

// ===========================================================================
// Task 13.5 — Unit test: lista de cores com indicador visual
// ===========================================================================
describe('ProductModal - lista de cores com indicador visual (Req 7.1)', () => {
    const buildProduct = () => ({
        nome: 'Maiô Manga Longa',
        descricao: 'Um maiô confortável para o verão.',
        variacoes: [
            {
                cor: 'Azul',
                tamanho: ['P'],
                estoque: 5,
                precoVenda: 100,
                imagens: [{ url: 'azul.jpg', altText: 'Maiô azul', isPrincipal: true, order: 0 }],
            },
            {
                cor: 'Vermelho',
                tamanho: ['M'],
                estoque: 3,
                precoVenda: 100,
                imagens: [{ url: 'vermelho.jpg', altText: 'Maiô vermelho', isPrincipal: true, order: 0 }],
            },
        ],
    });

    it('renderiza um botão por cor e marca a cor selecionada com indicador visual', () => {
        const addToCart = jest.fn();
        const onClose = jest.fn();

        const { container } = render(
            <ProductModal
                isOpen
                product={buildProduct()}
                addToCart={addToCart}
                onClose={onClose}
            />,
        );

        const colorButtons = container.querySelectorAll('.modal-color-btn');
        expect(colorButtons.length).toBe(2);

        // Cada cor é exibida.
        expect(screen.getByRole('button', { name: 'Cor Azul' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Cor Vermelho' })).toBeInTheDocument();

        // Exatamente uma cor selecionada, com indicador visual (classe 'selected' + aria-pressed).
        const selected = Array.from(colorButtons).filter((b) =>
            b.classList.contains('selected'),
        );
        expect(selected.length).toBe(1);
        expect(selected[0]).toHaveTextContent('Azul');
        expect(selected[0]).toHaveAttribute('aria-pressed', 'true');

        // A cor não selecionada não carrega o indicador.
        const notSelected = Array.from(colorButtons).filter(
            (b) => !b.classList.contains('selected'),
        );
        expect(notSelected.length).toBe(1);
        expect(notSelected[0]).toHaveAttribute('aria-pressed', 'false');
    });
});
