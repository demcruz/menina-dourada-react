import React, { useState, useEffect, useMemo, memo } from 'react';
import './ProductDetailSection.css';
import { getMediumSrc, getThumbSrc } from '../utils/productImage';
import { trackEvent } from '../utils/analytics';
// ── Meta Pixel ──────────────────────────────────────────────────────────────
import { pixelViewContent, pixelAddToCart, generateEventId } from '../utils/metaPixel';
import Toast from './Toast';
import { useToast } from '../hooks/useToast';

// Medidas padrão por tamanho (cm) — fora do componente para não recriar a cada render
const SIZE_MEASUREMENTS = {
  PP:  { busto: '78–82', cintura: '60–64', quadril: '86–90' },
  P:   { busto: '82–86', cintura: '64–68', quadril: '90–94' },
  M:   { busto: '86–90', cintura: '68–72', quadril: '94–98' },
  G:   { busto: '90–94', cintura: '72–76', quadril: '98–102' },
  GG:  { busto: '94–98', cintura: '76–80', quadril: '102–106' },
  XG:  { busto: '98–102', cintura: '80–84', quadril: '106–110' },
  XXG: { busto: '102–106', cintura: '84–88', quadril: '110–114' },
};

// Renderiza tabela de medidas; tamanhos esgotados ficam atenuados
const MeasurementsTable = ({ allSizes, availableSizes }) => {
  const sizes = allSizes.length > 0 ? allSizes : Object.keys(SIZE_MEASUREMENTS);
  const hasOutOfStock = sizes.some(s => !availableSizes.includes(s));
  return (
    <>
      <table className="pdp-table">
        <thead>
          <tr><th>TAM.</th><th>BUSTO</th><th>CINTURA</th><th>QUADRIL</th></tr>
        </thead>
        <tbody>
          {sizes.map((size) => {
            const m = SIZE_MEASUREMENTS[size];
            const inStock = availableSizes.includes(size);
            return (
              <tr key={size} style={!inStock ? { opacity: 0.4 } : undefined}>
                <td>
                  {size}
                  {!inStock && (
                    <span style={{ fontSize: '0.65rem', marginLeft: '0.3rem', color: '#999' }}>
                      (esgotado)
                    </span>
                  )}
                </td>
                <td>{m ? m.busto : '—'}</td>
                <td>{m ? m.cintura : '—'}</td>
                <td>{m ? m.quadril : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {hasOutOfStock && (
        <p style={{ fontSize: '0.75rem', color: '#999', marginTop: '0.4rem' }}>
          * Tamanhos esgotados exibidos para referência de medidas.
        </p>
      )}
    </>
  );
};

const ProductDetailSection = ({ product, addToCart }) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedVariation, setSelectedVariation] = useState(null);
  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedSize, setSelectedSize] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomPosition, setZoomPosition] = useState({ x: 0, y: 0 });
  const [isTableExpanded, setIsTableExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sizeWarning, setSizeWarning] = useState(false);

  const { toast, showToast, dismissToast } = useToast();

  const getMainVariation = (produto) => {
    if (!produto?.variacoes || produto.variacoes.length === 0) return null;
    return produto.variacoes[0];
  };

  const uniqueColors = useMemo(() => {
    if (!product?.variacoes) return [];
    return [...new Set(product.variacoes.map(v => v.cor).filter(Boolean))];
  }, [product?.variacoes]);

  // Tamanhos disponíveis (com estoque > 0) da COR selecionada.
  // No modelo Opção A cada variação é uma combinação cor+tamanho, então os
  // tamanhos precisam ser derivados de TODAS as variações da cor — não apenas
  // da primeira. Recomputa ao trocar de cor e oculta tamanhos esgotados.
  const availableSizes = useMemo(() => {
    const sizeOrder = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG'];
    const variacoes = Array.isArray(product?.variacoes) ? product.variacoes : [];
    const hasColor = selectedColor != null && selectedColor !== '';
    const seen = new Set();
    const result = [];

    for (const v of variacoes) {
      if (!v) continue;
      if (hasColor && v.cor !== selectedColor) continue;
      const est = Number(v.estoque);
      if (!Number.isFinite(est) || est <= 0) continue; // só tamanhos com estoque
      const raw = v.tamanho;
      const sizes = Array.isArray(raw) ? raw : (raw != null ? [raw] : []);
      for (const s of sizes) {
        if (typeof s !== 'string') continue;
        const norm = s.trim().toUpperCase();
        if (norm && !seen.has(norm)) {
          seen.add(norm);
          result.push(norm);
        }
      }
    }

    return result.sort((a, b) => {
      const iA = sizeOrder.indexOf(a);
      const iB = sizeOrder.indexOf(b);
      if (iA === -1 && iB === -1) return a.localeCompare(b);
      if (iA === -1) return 1;
      if (iB === -1) return -1;
      return iA - iB;
    });
  }, [product?.variacoes, selectedColor]);

  // Todos os tamanhos do produto (independente de estoque), para a tabela de medidas
  const allSizes = useMemo(() => {
    const sizeOrder = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG'];
    const variacoes = Array.isArray(product?.variacoes) ? product.variacoes : [];
    const hasColor = selectedColor != null && selectedColor !== '';
    const seen = new Set();
    const result = [];
    for (const v of variacoes) {
      if (!v) continue;
      if (hasColor && v.cor !== selectedColor) continue;
      const raw = v.tamanho;
      const sizes = Array.isArray(raw) ? raw : (raw != null ? [raw] : []);
      for (const s of sizes) {
        if (typeof s !== 'string') continue;
        const norm = s.trim().toUpperCase();
        if (norm && !seen.has(norm)) { seen.add(norm); result.push(norm); }
      }
    }
    return result.sort((a, b) => {
      const iA = sizeOrder.indexOf(a); const iB = sizeOrder.indexOf(b);
      if (iA === -1 && iB === -1) return a.localeCompare(b);
      if (iA === -1) return 1; if (iB === -1) return -1;
      return iA - iB;
    });
  }, [product?.variacoes, selectedColor]);

  const findVariation = (color, size) => {
    if (!product?.variacoes) return null;
    const sizeStr = typeof size === 'string' ? size : null;
    return product.variacoes.find(v => {
      const colorMatch = !color || v.cor === color;
      let sizeMatch = !sizeStr;
      if (sizeStr && v.tamanho) {
        if (Array.isArray(v.tamanho)) {
          sizeMatch = v.tamanho.some(t => typeof t === 'string' && t.toUpperCase() === sizeStr.toUpperCase());
        } else if (typeof v.tamanho === 'string') {
          sizeMatch = v.tamanho.toUpperCase() === sizeStr.toUpperCase();
        }
      }
      return colorMatch && sizeMatch;
    });
  };

  const initialVariation = getMainVariation(product);

  useEffect(() => {
    if (product) {
      setQuantity(1);
      const initial = getMainVariation(product);
      setSelectedVariation(initial);
      setSelectedColor(initial?.cor || null);
      setSelectedSize(null);
      setSelectedImageIndex(0);
      setIsZoomed(false);
      setIsTableExpanded(false);
      setIsLoading(false);
      setSizeWarning(false);

      // GA4: view_item
      const price = initial?.precoVenda ?? initial?.preco;
      const priceNum = typeof price === 'number' ? price : parseFloat(price) || 0;
      trackEvent('view_item', {
        currency: 'BRL',
        value: priceNum,
        items: [{
          item_id: product._id?.timestamp || product.id || '',
          item_name: product.nome || '',
          price: priceNum,
        }],
      });

      // ── Meta Pixel: ViewContent ──────────────────────────────────────────
      // Sem CAPI par para ViewContent — event_id não é necessário aqui
      pixelViewContent({
        content_ids:  [product._id?.timestamp || product.id || ''],
        content_name: product.nome || '',
        value:        priceNum,
        currency:     'BRL',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  useEffect(() => {
    if (selectedColor || selectedSize) {
      const variation = findVariation(selectedColor, selectedSize);
      if (variation) {
        setSelectedVariation(variation);
        setSelectedImageIndex(0);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedColor, selectedSize]);

  // Avisa o ContactWidget que a barra fixa "Comprar agora" está na tela,
  // para o botão do WhatsApp subir e não cobrir o CTA no mobile
  // (mesmo padrão do data-lgpd-visible usado pelo LGPDModal).
  const hasProduct = Boolean(product);
  useEffect(() => {
    if (!hasProduct) return undefined;
    const root = document.documentElement;
    root.setAttribute('data-sticky-cta', 'true');
    return () => root.removeAttribute('data-sticky-cta');
  }, [hasProduct]);

  if (!product) return null;

  const currentVariation = selectedVariation || initialVariation;
  const preco = currentVariation?.precoVenda ?? currentVariation?.preco;
  // Desconto — mesma lógica dos cards de produto
  const precoOriginalRaw = currentVariation?.precoOriginal ?? null;
  const temDesconto = Boolean(currentVariation?.temDesconto)
    && precoOriginalRaw != null
    && parseFloat(precoOriginalRaw) > parseFloat(preco ?? 0);
  const precoOriginal = temDesconto ? parseFloat(precoOriginalRaw) : null;
  const precoNum = preco != null ? (typeof preco === 'number' ? preco : parseFloat(preco) || 0) : null;
  const imagem = getMediumSrc(currentVariation?.imagens?.[selectedImageIndex]);
  const altText = currentVariation?.imagens?.[selectedImageIndex]?.altText || product?.nome;
  const imagens = currentVariation?.imagens || [];

  const handleAddToCart = async () => {
    // Validação de tamanho
    if (availableSizes.length > 0 && !selectedSize) {
      setSizeWarning(true);
      showToast(
        'Por favor, selecione a(s) opção(ões) de cor e tamanho do seu produto',
        'warning'
      );
      return;
    }
    // Validação de cor (quando há múltiplas cores e nenhuma selecionada)
    if (uniqueColors.length > 1 && !selectedColor) {
      showToast(
        'Por favor, selecione a cor do produto antes de comprar',
        'warning'
      );
      return;
    }
    if (!currentVariation && !product) {
      showToast('Produto não disponível no momento.', 'error');
      return;
    }
    setIsLoading(true);
    setSizeWarning(false);
    try {
      const precoFinal = currentVariation?.precoVenda ?? currentVariation?.preco ?? product?.precoVenda ?? product?.preco;
      const productWithPrice = { ...product, price: precoFinal };
      const tamanhoFinal = selectedSize || currentVariation?.tamanho;
      const corFinal = currentVariation?.cor || selectedColor;

      // GA4: add_to_cart
      const priceNum = typeof precoFinal === 'number' ? precoFinal : parseFloat(precoFinal) || 0;
      trackEvent('add_to_cart', {
        currency: 'BRL',
        value: priceNum * quantity,
        items: [{
          item_id: product._id?.timestamp || product.id || '',
          item_name: product.nome || '',
          price: priceNum,
          quantity,
        }],
      });

      // ── Meta Pixel: AddToCart ────────────────────────────────────────────
      // Sem CAPI par para AddToCart — event_id gerado mas não enviado ao servidor
      pixelAddToCart({
        content_ids:  [product._id?.timestamp || product.id || ''],
        content_name: product.nome || '',
        value:        priceNum * quantity,
        currency:     'BRL',
      }, generateEventId('AddToCart'));

      await addToCart(productWithPrice, quantity, tamanhoFinal, corFinal);
      setTimeout(() => setIsLoading(false), 500);
    } catch (error) {
      console.error('Erro ao adicionar ao carrinho:', error);
      setIsLoading(false);
    }
  };

  const handleSizeSelect = (size) => {
    setSelectedSize(size);
    setSizeWarning(false);
  };

  const handleImageClick = () => setIsZoomed(prev => !prev);

  const handleImageMouseMove = (e) => {
    if (isZoomed) {
      const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
      setZoomPosition({
        x: ((e.clientX - left) / width) * 100,
        y: ((e.clientY - top) / height) * 100,
      });
    }
  };

  const formatPrice = (price) => {
    if (typeof price === 'number' && !isNaN(price))
      return `R$ ${price.toFixed(2).replace('.', ',')}`;
    if (typeof price === 'string' && !isNaN(parseFloat(price.replace(',', '.'))))
      return `R$ ${parseFloat(price.replace(',', '.')).toFixed(2).replace('.', ',')}`;
    return 'Preço sob consulta';
  };

  const CheckIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
      <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" />
    </svg>
  );

  return (
    <div className="pdp-layout">
      {/* Toast de validação */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDismiss={dismissToast}
        />
      )}
      {/* ═══ LEFT: Images ═══ */}
      <div className="pdp-image-area">
        <div
          className="pdp-main-image-container"
          onClick={handleImageClick}
          onMouseMove={handleImageMouseMove}
          onMouseLeave={() => setIsZoomed(false)}
          role="button"
          tabIndex="0"
          aria-label={isZoomed ? 'Diminuir zoom' : 'Ampliar imagem'}
        >
          <img
            src={imagem || '/placeholder.jpg'}
            srcSet={imagem ? `${getThumbSrc(currentVariation?.imagens?.[selectedImageIndex])} 400w, ${imagem} 800w` : undefined}
            sizes="(max-width: 768px) 100vw, 50vw"
            alt={altText}
            className={isZoomed ? 'zoomed' : ''}
            style={isZoomed ? { transformOrigin: `${zoomPosition.x}% ${zoomPosition.y}%` } : {}}
            width="600"
            height="600"
            fetchPriority="high"
            decoding="sync"
          />
          <div className="pdp-zoom-icon">
            {isZoomed ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            )}
          </div>
        </div>

        {imagens.length > 1 && (
          <div className="pdp-thumbnail-grid">
            {imagens.map((img, index) => (
              <div
                key={index}
                className={`pdp-thumbnail-item ${index === selectedImageIndex ? 'selected' : ''}`}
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

        {/* Description — Desktop (below image, uses H2 for SEO) */}
        {product.descricao && (
          <div className="pdp-description-desktop">
            <h2>Descrição do Produto</h2>
            <p>{product.descricao}</p>
          </div>
        )}
      </div>

      {/* ═══ RIGHT: Details ═══ */}
      <div className="pdp-details-area">
        <h1 className="pdp-product-name">{product.nome}</h1>

        {/* Price + Scarcity */}
        <div className="pdp-price-block">
          {/* Preço original riscado — só aparece se tiver desconto */}
          {temDesconto && precoOriginal != null && (
            <div className="pdp-price-original">
              R$ {precoOriginal.toFixed(2).replace('.', ',')}
            </div>
          )}
          {/* Preço final + badge */}
          <div className="pdp-price-row">
            <div className={`pdp-product-price${temDesconto ? ' pdp-product-price--discounted' : ''}`}>
              {formatPrice(preco)}
            </div>
            {temDesconto && precoOriginal != null && precoNum != null && (
              <span className="pdp-discount-badge">
                -{Math.round((1 - precoNum / precoOriginal) * 100)}%
              </span>
            )}
          </div>
          {currentVariation?.estoque > 0 && currentVariation?.estoque <= 5 && (
            <div className="pdp-scarcity">
              <span className="pdp-scarcity-dot"></span>
              Apenas {currentVariation.estoque} unidade{currentVariation.estoque > 1 ? 's' : ''} disponível{currentVariation.estoque > 1 ? 'is' : ''}
            </div>
          )}
        </div>

        {/* Color selection */}
        {uniqueColors.length > 0 && (
          <div className="pdp-color-section">
            <span className="pdp-section-label">
              Cor: <strong>{selectedColor?.toUpperCase() || '—'}</strong>
            </span>
            {uniqueColors.length > 1 && (
              <div className="pdp-color-options">
                {uniqueColors.map((color, index) => (
                  <button
                    key={index}
                    className={`pdp-color-btn ${selectedColor === color ? 'selected' : ''}`}
                    onClick={() => {
                      // Troca de cor: recomputa tamanhos disponíveis daquela cor
                      // e limpa o tamanho selecionado (o cliente escolhe de novo).
                      setSelectedColor(color);
                      setSelectedSize(null);
                      setSizeWarning(false);
                    }}
                    aria-label={`Cor ${color}`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Size selection */}
        {availableSizes.length > 0 && (
          <div className="pdp-size-section">
            <span className="pdp-section-label">Escolha seu tamanho</span>
            <div className="pdp-size-tabs">
              {availableSizes.map((size, index) => (
                <button
                  key={index}
                  className={`pdp-size-tab ${selectedSize === size ? 'selected' : ''}`}
                  onClick={() => handleSizeSelect(size)}
                  aria-label={`Tamanho ${size}`}
                >
                  {size}
                </button>
              ))}
            </div>
            {sizeWarning && (
              <p className="pdp-size-warning" role="alert">
                ⚠ Por favor, selecione um tamanho antes de comprar.
              </p>
            )}
          </div>
        )}

        {/* Quantity */}
        <div className="pdp-quantity-section">
          <span className="pdp-section-label">Quantidade</span>
          <div className="pdp-quantity-control">
            <button
              className="pdp-quantity-button"
              onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
              aria-label="Diminuir quantidade"
              disabled={quantity <= 1}
            >−</button>
            <input
              type="number"
              value={quantity}
              min="1"
              onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
              className="pdp-quantity-input"
              aria-label="Quantidade"
            />
            <button
              className="pdp-quantity-button"
              onClick={() => setQuantity(prev => prev + 1)}
              aria-label="Aumentar quantidade"
            >+</button>
          </div>
        </div>

        {/* CTA + Benefits + Trust */}
        <div className="pdp-cta-section">
          <button
            className="pdp-add-to-cart-button"
            onClick={handleAddToCart}
            disabled={isLoading}
          >
            {isLoading ? (
              <><span className="pdp-spinner">⟳</span> Adicionando...</>
            ) : (
              'COMPRAR AGORA'
            )}
          </button>

          {/* Amazon button — renderiza SOMENTE se amazonUrl for string HTTP válida */}
          {(() => {
            const hasAmazon =
              typeof product.amazonUrl === 'string' &&
              product.amazonUrl.startsWith('http');
            if (!hasAmazon) return null;
            return (
              <>
                <a
                  href={product.amazonUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pdp-amazon-button"
                  data-testid="amazon-button"
                  aria-label="Comprar este produto na Amazon"
                  onClick={() => {
                    try {
                      trackEvent('click_amazon', {
                        // Identificação do produto
                        item_id:       product.id || product._id?.timestamp || '',
                        item_name:     product.nome || product.name || '',
                        item_category: product.categoria || '',
                        // Preço no momento do clique
                        price: (() => {
                          const v = currentVariation || product?.variacoes?.[0];
                          const p = v?.precoVenda ?? v?.preco;
                          return typeof p === 'number' ? p : parseFloat(p) || 0;
                        })(),
                        currency: 'BRL',
                        // Contexto
                        event_label: 'amazon_button_pdp',
                        event_category: 'ecommerce',
                      });
                    } catch { /* analytics indisponível — falha silenciosa */ }
                  }}
                >
                  {/* Ícone de carrinho — sem SVG de texto que corta em flex */}
                  <svg className="pdp-amazon-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
                    <circle cx="9" cy="21" r="1" fill="currentColor" stroke="none"/>
                    <circle cx="20" cy="21" r="1" fill="currentColor" stroke="none"/>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                  </svg>
                  <span className="pdp-amazon-btn-text">
                    <span className="pdp-amazon-btn-main">Comprar na Amazon</span>
                    <span className="pdp-amazon-btn-sub">✔ Mais uma opção de compra segura</span>
                  </span>
                </a>
                <p className="pdp-amazon-trust">
                  🔒 Pagamento seguro no site (PIX e cartão) · também disponível na Amazon
                </p>
              </>
            );
          })()}

          <ul className="pdp-benefits">
            <li className="pdp-benefit-item">
              <span className="pdp-benefit-icon">🔥</span>
              Frete rápido para todo Brasil
            </li>
            <li className="pdp-benefit-item">
              <span className="pdp-benefit-icon">🔒</span>
              Compra segura via PIX
            </li>
            <li className="pdp-benefit-item">
              <span className="pdp-benefit-icon">⚡</span>
              Aprovação imediata
            </li>
            <li className="pdp-benefit-item">
              <span className="pdp-benefit-icon">📦</span>
              Envio em até 3 dias úteis após confirmação do pagamento
            </li>
          </ul>

          <div className="pdp-trust-badges">
            <div className="pdp-trust-badge">
              <CheckIcon />
              <span>🔒 Compra 100% segura</span>
            </div>
            <div className="pdp-trust-badge">
              <CheckIcon />
              <span>🚚 Envio rápido com código de rastreio</span>
            </div>
            <div className="pdp-trust-badge">
              <CheckIcon />
              <span>🔁 Troca em até 30 dias após o recebimento</span>
            </div>
            <div className="pdp-trust-badge">
              <CheckIcon />
              <span>⭐ Clientes amam esse produto</span>
            </div>
          </div>
        </div>

        {/* Measurements — Desktop */}
        <div className="pdp-measurements-desktop">
          <h4>MEDIDAS</h4>
          <MeasurementsTable allSizes={allSizes} availableSizes={availableSizes} />
        </div>

        {/* Mobile: Description + Measurements */}
        <div className="pdp-mobile-extras">
          {product.descricao && (
            <div className="pdp-description-box">
              <h4>SOBRE O PRODUTO</h4>
              <p>{product.descricao}</p>
            </div>
          )}
          <button
            className="pdp-table-toggle"
            onClick={() => setIsTableExpanded(!isTableExpanded)}
            aria-expanded={isTableExpanded}
          >
            <span>Ver tabela de medidas</span>
            <i className={`fas fa-chevron-${isTableExpanded ? 'up' : 'down'}`}></i>
          </button>
          {isTableExpanded && <MeasurementsTable allSizes={allSizes} availableSizes={availableSizes} />}
        </div>
      </div>

      {/* ═══ Sticky mobile CTA bar: [Price] [COMPRAR AGORA] ═══ */}
      <div className="pdp-sticky-cta">
        <span className="pdp-sticky-price">{formatPrice(preco)}</span>
        <button
          className="pdp-add-to-cart-button"
          onClick={handleAddToCart}
          disabled={isLoading}
        >
          {isLoading ? 'Adicionando...' : 'COMPRAR AGORA'}
        </button>
      </div>
    </div>
  );
};

export default memo(ProductDetailSection);
