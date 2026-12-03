import React, { useState, useEffect, useMemo } from 'react';
import './ProductModal.css';
import { getMediumSrc, getThumbSrc } from '../utils/productImage';

/**
 * Deriva os tamanhos disponíveis (com estoque) de uma cor de um produto.
 *
 * Percorre as `variacoes` do produto, filtra as que pertencem à `cor` informada
 * e cujo `estoque` é maior que zero, e coleta seus tamanhos.
 *
 * - `tamanho` é tratado defensivamente: pode ser um array (ex.: `["P"]`),
 *   uma string legada (ex.: `"P"`) ou ausente.
 * - Os tamanhos são normalizados para maiúsculas (consistente com `uniqueSizes`
 *   e `findVariation`), deduplicados e retornados preservando a ordem de
 *   primeira ocorrência entre as variações.
 * - Quando `cor` é `null`/`undefined`/vazia, considera todas as variações.
 *
 * @param {object} product - Produto com `variacoes` (cada uma cor+tamanho, Opção A).
 * @param {string} cor - Nome da cor a filtrar (comparação exata, como no restante do modal).
 * @returns {string[]} Lista de tamanhos (maiúsculos, deduplicados, ordem preservada)
 *   com `estoque > 0` para a cor. Retorna `[]` quando a cor está esgotada ou não existe.
 */
export const sizesInStock = (product, cor) => {
    const variacoes = product?.variacoes;
    if (!Array.isArray(variacoes)) return [];

    const hasColorFilter = cor != null && cor !== '';
    const result = [];
    const seen = new Set();

    for (const v of variacoes) {
        if (!v) continue;

        // Filtro por cor (comparação exata, coerente com uniqueColors/findVariation)
        if (hasColorFilter && v.cor !== cor) continue;

        // Apenas variações com estoque disponível
        const estoque = Number(v.estoque);
        if (!Number.isFinite(estoque) || estoque <= 0) continue;

        // tamanho pode ser array, string legada ou ausente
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
};

/**
 * Indica se uma cor está esgotada, isto é, se nenhuma de suas variações
 * possui estoque maior que zero (conjunto de tamanhos disponíveis vazio).
 *
 * @param {object} product - Produto com `variacoes`.
 * @param {string} cor - Nome da cor a verificar.
 * @returns {boolean} `true` quando não há tamanhos com estoque para a cor.
 */
export const isColorSoldOut = (product, cor) => sizesInStock(product, cor).length === 0;

/**
 * Resolve o índice da Imagem_Principal em uma lista de imagens.
 *
 * Retorna o índice da imagem marcada com `isPrincipal: true`. Quando nenhuma
 * está marcada, faz fallback para a primeira imagem por `order` (menor `order`),
 * usando o índice do array como desempate quando `order` está ausente/ inválido.
 *
 * @param {Array} imagens - Lista de imagens da cor (cada uma com `isPrincipal`/`order`).
 * @returns {number} Índice da imagem principal (0 quando a lista é vazia/inválida).
 */
export const getPrincipalImageIndex = (imagens) => {
    if (!Array.isArray(imagens) || imagens.length === 0) return 0;

    const principalIdx = imagens.findIndex((img) => img && img.isPrincipal);
    if (principalIdx !== -1) return principalIdx;

    // Fallback: primeira imagem por `order`
    let bestIdx = 0;
    let bestOrder = Infinity;
    imagens.forEach((img, idx) => {
        const ord = Number(img?.order);
        const effOrder = Number.isFinite(ord) ? ord : idx;
        if (effOrder < bestOrder) {
            bestOrder = effOrder;
            bestIdx = idx;
        }
    });
    return bestIdx;
};

const ProductModal = ({ isOpen, onClose, product, addToCart }) => {
    const [quantity, setQuantity] = useState(1);
    const [selectedVariation, setSelectedVariation] = useState(null);
    const [selectedColor, setSelectedColor] = useState(null);
    const [selectedSize, setSelectedSize] = useState(null);
    const [selectedImageIndex, setSelectedImageIndex] = useState(0);
    const [isZoomed, setIsZoomed] = useState(false);
    const [zoomPosition, setZoomPosition] = useState({ x: 0, y: 0 });
    const [isTableExpanded, setIsTableExpanded] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const getMainVariation = (produto) => {
        if (!produto?.variacoes || produto.variacoes.length === 0) return null;
        return produto.variacoes[0];
    };

    // Extrai cores únicas das variações
    const uniqueColors = useMemo(() => {
        if (!product?.variacoes) return [];
        const colors = [...new Set(product.variacoes.map(v => v.cor).filter(Boolean))];
        return colors;
    }, [product?.variacoes]);

    // Tamanhos disponíveis (com estoque) para a cor selecionada.
    // Recomputado via `sizesInStock` sempre que a cor muda (Req 7.3/7.5): quando a
    // cor está esgotada, o conjunto é vazio e nenhum tamanho é exibido (Req 7.4).
    const availableSizes = useMemo(() => {
        const sizeOrder = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG'];
        // sizesInStock já normaliza para maiúsculas e deduplica
        const sizes = sizesInStock(product, selectedColor);
        return [...sizes].sort((a, b) => {
            const indexA = sizeOrder.indexOf(a);
            const indexB = sizeOrder.indexOf(b);
            if (indexA === -1 && indexB === -1) return a.localeCompare(b);
            if (indexA === -1) return 1;
            if (indexB === -1) return -1;
            return indexA - indexB;
        });
    }, [product, selectedColor]);

    // A cor selecionada está esgotada quando não há tamanhos com estoque (Req 7.4).
    const selectedColorSoldOut = useMemo(
        () => (selectedColor ? isColorSoldOut(product, selectedColor) : false),
        [product, selectedColor]
    );

    // Encontra variação baseada na cor e tamanho selecionados
    const findVariation = (color, size) => {
        if (!product?.variacoes) return null;
        
        // Garante que size é uma string
        const sizeStr = typeof size === 'string' ? size : null;
        
        return product.variacoes.find(v => {
            const colorMatch = !color || v.cor === color;
            
            // Verifica tamanho - pode ser string ou array
            let sizeMatch = !sizeStr;
            if (sizeStr && v.tamanho) {
                if (Array.isArray(v.tamanho)) {
                    // Se tamanho é array, verifica se o size está incluído
                    sizeMatch = v.tamanho.some(t => 
                        typeof t === 'string' && t.toUpperCase() === sizeStr.toUpperCase()
                    );
                } else if (typeof v.tamanho === 'string') {
                    // Se tamanho é string, compara diretamente
                    sizeMatch = v.tamanho.toUpperCase() === sizeStr.toUpperCase();
                }
            }
            
            return colorMatch && sizeMatch;
        });
    };

    const initialVariation = getMainVariation(product);

    useEffect(() => {
        if (isOpen && product) {
            setQuantity(1);
            const initial = initialVariation;
            setSelectedVariation(initial);
            setSelectedColor(initial?.cor || uniqueColors[0] || null);
            // Não pré-seleciona tamanho - usuário deve escolher
            setSelectedSize(null);
            // Exibe a Imagem_Principal da cor inicial (Req 7.2)
            setSelectedImageIndex(getPrincipalImageIndex(initial?.imagens));
            setIsZoomed(false);
            setIsTableExpanded(false);
            setIsLoading(false);
            document.body.classList.add('modal-open');
            
            setTimeout(() => {
                const modal = document.querySelector('.modal-content-wrapper');
                if (modal) modal.focus();
            }, 100);
        } else {
            document.body.classList.remove('modal-open');
        }
        
        return () => {
            document.body.classList.remove('modal-open');
        };
    }, [isOpen, product, initialVariation, uniqueColors]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown);
        }

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    // Atualiza variação e imagem quando cor ou tamanho mudam.
    // Ao trocar de cor, exibe a Imagem_Principal daquela cor (Req 7.2/7.5).
    useEffect(() => {
        if (selectedColor || selectedSize) {
            const variation = findVariation(selectedColor, selectedSize);
            if (variation) {
                setSelectedVariation(variation);
                setSelectedImageIndex(getPrincipalImageIndex(variation.imagens));
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedColor, selectedSize]);

    // Seleciona/troca a cor: define a nova cor e limpa o tamanho selecionado
    // quando ele deixa de ter estoque na nova cor (Req 7.5). A recomputação da
    // imagem e da lista de tamanhos ocorre nos memos/efeitos dependentes.
    const handleSelectColor = (color) => {
        if (color === selectedColor) return;
        const sizes = sizesInStock(product, color);
        setSelectedColor(color);
        setSelectedSize((prev) =>
            prev && sizes.includes(prev.toUpperCase()) ? prev : null
        );
    };

    if (!isOpen || !product) return null;

    const currentVariation = selectedVariation || initialVariation;
    // Suporta tanto 'precoVenda' (novo formato) quanto 'preco' (legado)
    const preco = currentVariation?.precoVenda ?? currentVariation?.preco;
    // Desconto: precoOriginal só é exibido se for maior que precoVenda
    const precoOriginalRaw = currentVariation?.precoOriginal ?? null;
    const temDesconto = Boolean(currentVariation?.temDesconto)
      && precoOriginalRaw != null
      && parseFloat(precoOriginalRaw) > parseFloat(preco ?? 0);
    const precoOriginal = temDesconto ? parseFloat(precoOriginalRaw) : null;
    const imagem = getMediumSrc(currentVariation?.imagens?.[selectedImageIndex]);
    const altText = currentVariation?.imagens?.[selectedImageIndex]?.altText || product?.nome;
    const imagens = currentVariation?.imagens || [];

    const handleAddToCart = async () => {
        // Cor esgotada: não há tamanho vendável para adicionar (Req 7.4)
        if (selectedColorSoldOut) {
            alert('Cor esgotada. Selecione outra cor.');
            return;
        }

        // Se tem tamanhos disponíveis e nenhum foi selecionado
        if (availableSizes.length > 0 && !selectedSize) {
            alert('Por favor, selecione um tamanho.');
            return;
        }

        if (!currentVariation && !product) {
            alert('Produto não disponível.');
            return;
        }

        setIsLoading(true);

        try {
            // Suporta tanto 'precoVenda' (novo formato) quanto 'preco' (legado)
            const precoFinal = currentVariation?.precoVenda ?? currentVariation?.preco ?? product?.precoVenda ?? product?.preco;
            
            const productWithPrice = {
                ...product,
                price: precoFinal,
            };

            // Usa o tamanho selecionado (do array ou da variação)
            const tamanhoFinal = selectedSize || currentVariation?.tamanho;
            const corFinal = currentVariation?.cor || selectedColor;

            await addToCart(productWithPrice, quantity, tamanhoFinal, corFinal);
            
            setTimeout(() => {
                onClose();
                setIsLoading(false);
            }, 500);
        } catch (error) {
            console.error('Erro ao adicionar ao carrinho:', error);
            setIsLoading(false);
        }
    };

    const handleOverlayClick = (e) => {
        if (e.target.id === 'product-modal') {
            onClose();
        }
    };

    const handleImageClick = () => {
        setIsZoomed(prev => !prev);
    };

    const handleImageMouseMove = (e) => {
        if (isZoomed) {
            const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - left) / width) * 100;
            const y = ((e.clientY - top) / height) * 100;
            setZoomPosition({ x, y });
        }
    };

    const formatPrice = (price) => {
        if (typeof price === 'number' && !isNaN(price)) {
            return `R$ ${price.toFixed(2).replace('.', ',')}`;
        }
        if (typeof price === 'string' && !isNaN(parseFloat(price.replace(',', '.')))) {
            return `R$ ${parseFloat(price.replace(',', '.')).toFixed(2).replace('.', ',')}`;
        }
        return 'Preço sob consulta';
    };

    // Tabela de medidas
    const MeasurementsTable = () => (
        <table className="modal-table">
            <thead>
                <tr>
                    <th>TAM.</th>
                    <th>BUSTO</th>
                    <th>CINTURA</th>
                    <th>QUADRIL</th>
                </tr>
            </thead>
            <tbody>
                <tr><td>PP</td><td>78-82</td><td>60-64</td><td>86-90</td></tr>
                <tr><td>P</td><td>82-86</td><td>64-68</td><td>90-94</td></tr>
                <tr><td>M</td><td>86-90</td><td>68-72</td><td>94-98</td></tr>
                <tr><td>G</td><td>90-94</td><td>72-76</td><td>98-102</td></tr>
                <tr><td>GG</td><td>94-98</td><td>76-80</td><td>102-106</td></tr>
            </tbody>
        </table>
    );

    return (
        <div 
            id="product-modal" 
            className={isOpen ? 'is-open' : ''} 
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-product-name"
        >
            <div 
                className="modal-content-wrapper" 
                onClick={(e) => e.stopPropagation()}
                tabIndex="-1"
            >
                <button 
                    className="modal-close-button" 
                    onClick={onClose}
                    aria-label="Fechar modal"
                >
                    <i className="fas fa-times"></i>
                </button>

                <div className="modal-product-layout">
                    {/* ESQUERDA: Imagem + Descrição */}
                    <div className="modal-product-image-area">
                        <div
                            className="modal-main-image-container"
                            onClick={handleImageClick}
                            onMouseMove={handleImageMouseMove}
                            onMouseLeave={() => setIsZoomed(false)}
                            role="button"
                            tabIndex="0"
                            aria-label={isZoomed ? "Diminuir zoom" : "Ampliar imagem"}
                        >
                            <img
                                src={imagem || '/placeholder.jpg'}
                                srcSet={imagem ? `${getThumbSrc(currentVariation?.imagens?.[selectedImageIndex])} 400w, ${imagem} 800w` : undefined}
                                sizes="(max-width: 768px) 100vw, 450px"
                                alt={altText}
                                className={isZoomed ? 'zoomed' : ''}
                                style={isZoomed ? { transformOrigin: `${zoomPosition.x}% ${zoomPosition.y}%` } : {}}
                                width="600"
                                height="600"
                                loading="eager"
                                fetchPriority="high"
                            />
                            <div className="modal-zoom-icon">
                                {isZoomed ? (
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                                ) : (
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                                )}
                            </div>
                        </div>

                        {imagens.length > 1 && (
                            <div className="modal-thumbnail-grid">
                                {imagens.map((img, index) => (
                                    <div
                                        key={index}
                                        className={`modal-thumbnail-item ${index === selectedImageIndex ? 'selected' : ''}`}
                                        onClick={() => setSelectedImageIndex(index)}
                                        role="button"
                                        tabIndex="0"
                                        aria-label={`Imagem ${index + 1}`}
                                    >
                                        <img src={getThumbSrc(img)} alt={img.altText || product?.nome || `Foto ${index + 1}`} width="80" height="80" loading="lazy" decoding="async" />
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* DESCRIÇÃO - Desktop */}
                        {product.descricao && (
                            <div className="modal-description-desktop">
                                <h4>SOBRE O PRODUTO</h4>
                                <p>{product.descricao}</p>
                            </div>
                        )}
                    </div>

                    {/* DIREITA: Detalhes */}
                    <div className="modal-product-details-area">
                        <h2 id="modal-product-name" className="modal-product-name">
                            {product.nome}
                        </h2>
                        
                        <div className="modal-product-price">
                            {temDesconto && precoOriginal != null ? (
                              <>
                                <span className="modal-price-original">{formatPrice(precoOriginal)}</span>
                                <span className="modal-price-final">{formatPrice(preco)}</span>
                                <span className="modal-price-badge">
                                  -{Math.round((1 - parseFloat(preco) / precoOriginal) * 100)}%
                                </span>
                              </>
                            ) : (
                              formatPrice(preco)
                            )}
                        </div>

                        {/* SELEÇÃO DE COR */}
                        {uniqueColors.length > 0 && (
                            <div className="modal-color-section">
                                <span className="modal-section-label">
                                    Cor: <strong>{selectedColor?.toUpperCase() || '—'}</strong>
                                    {selectedColorSoldOut && (
                                        <span className="modal-color-soldout-tag"> · Esgotado</span>
                                    )}
                                </span>
                                <div className="modal-color-options">
                                    {uniqueColors.map((color, index) => {
                                        const soldOut = isColorSoldOut(product, color);
                                        return (
                                            <button
                                                key={index}
                                                className={`modal-color-btn ${selectedColor === color ? 'selected' : ''} ${soldOut ? 'sold-out' : ''}`}
                                                onClick={() => handleSelectColor(color)}
                                                aria-label={soldOut ? `Cor ${color} (esgotada)` : `Cor ${color}`}
                                                aria-pressed={selectedColor === color}
                                            >
                                                {color}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* SELEÇÃO DE TAMANHO */}
                        {availableSizes.length > 0 ? (
                            <div className="modal-size-section">
                                <span className="modal-section-label">Selecione o tamanho</span>
                                <div className="modal-size-tabs">
                                    {availableSizes.map((size, index) => (
                                        <button
                                            key={index}
                                            className={`modal-size-tab ${selectedSize === size ? 'selected' : ''}`}
                                            onClick={() => setSelectedSize(size)}
                                            aria-label={`Tamanho ${size}`}
                                        >
                                            {size}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : selectedColorSoldOut ? (
                            <div className="modal-size-section">
                                <span className="modal-sold-out-label">Esgotado nesta cor</span>
                            </div>
                        ) : null}

                        {/* QUANTIDADE */}
                        <div className="modal-quantity-section">
                            <span className="modal-section-label">Quantidade</span>
                            <div className="modal-quantity-control">
                                <button
                                    className="modal-quantity-button"
                                    onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
                                    aria-label="Diminuir quantidade"
                                    disabled={quantity <= 1}
                                >
                                    -
                                </button>
                                <input
                                    type="number"
                                    value={quantity}
                                    min="1"
                                    onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                                    className="modal-quantity-input"
                                    aria-label="Quantidade"
                                />
                                <button
                                    className="modal-quantity-button"
                                    onClick={() => setQuantity(prev => prev + 1)}
                                    aria-label="Aumentar quantidade"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        {/* CTA */}
                        <div className="modal-cta-section">
                            <button
                                className="modal-add-to-cart-button"
                                onClick={handleAddToCart}
                                disabled={isLoading || selectedColorSoldOut || (availableSizes.length > 0 && !selectedSize)}
                            >
                                {isLoading ? (
                                    <>
                                        <i className="fas fa-spinner fa-spin"></i>
                                        Adicionando...
                                    </>
                                ) : selectedColorSoldOut ? (
                                    'ESGOTADO'
                                ) : (
                                    'ADICIONAR AO CARRINHO'
                                )}
                            </button>
                            
                            <div className="modal-trust-line">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                                    <path fillRule="evenodd" d="M12 1.5a5.25 5.25 0 00-5.25 5.25v3a3 3 0 00-3 3v6.75a3 3 0 003 3h10.5a3 3 0 003-3v-6.75a3 3 0 00-3-3v-3c0-2.9-2.35-5.25-5.25-5.25zm3.75 8.25v-3a3.75 3.75 0 10-7.5 0v3h7.5z" clipRule="evenodd" />
                                </svg>
                                <span>Compra segura • PIX com aprovação imediata</span>
                            </div>
                        </div>

                        {/* MEDIDAS - Desktop */}
                        <div className="modal-measurements-desktop">
                            <h4>MEDIDAS</h4>
                            <MeasurementsTable />
                        </div>

                        {/* MOBILE: Descrição + Medidas */}
                        <div className="modal-mobile-extras">
                            {product.descricao && (
                                <div className="modal-description-box">
                                    <h4>SOBRE O PRODUTO</h4>
                                    <p>{product.descricao}</p>
                                </div>
                            )}

                            <button 
                                className="modal-table-toggle"
                                onClick={() => setIsTableExpanded(!isTableExpanded)}
                                aria-expanded={isTableExpanded}
                            >
                                <span>Ver tabela de medidas</span>
                                <i className={`fas fa-chevron-${isTableExpanded ? 'up' : 'down'}`}></i>
                            </button>
                            
                            {isTableExpanded && <MeasurementsTable />}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProductModal;

