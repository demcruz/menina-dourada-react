import React from 'react';
import { Link } from 'react-router-dom';
import { getProductPath } from '../../seo/productUrl';
import { getThumbSrc, getProductImageSrc } from '../../utils/productImage';
import { formatBRL, toNumber } from '../../utils/price';

/** Preço atual da variação exibida; riscado só quando a loja marcou desconto. */
export function displayPrice(variation) {
  const price = toNumber(variation?.precoVenda);
  const original = toNumber(variation?.precoOriginal);
  const hasDiscount = Boolean(variation?.temDesconto) && original != null && price != null && original > price;
  return { price, original: hasDiscount ? original : null };
}

/**
 * Cartão de produto recomendado: foto real, nome, preço atual, disponibilidade
 * e motivos verdadeiros (atributos que casaram com as respostas).
 */
export default function ProductRecommendation({ item, position, badge, onSelect }) {
  const { product, displayVariation, reasons = [], sizeNeedsCheck } = item;
  const { price, original } = displayPrice(displayVariation);
  const img = displayVariation?.imagens?.[0];
  const src = img ? getThumbSrc(img) : getProductImageSrc(product, 'thumb');

  return (
    <li className="sm-produto-item">
      <Link
        to={getProductPath(product)}
        className="sm-produto"
        onClick={() => onSelect?.(item, position)}
      >
        <span className="sm-produto-img">
          <img src={src} alt={img?.altText || product.nome} width="240" height="300" loading="lazy" decoding="async" />
          {badge && <span className="sm-produto-selo">{badge}</span>}
        </span>
        <span className="sm-produto-info">
          <span className="sm-produto-nome">{product.nome}</span>
          <span className="sm-produto-preco">
            {original != null && <s aria-label={`De R$ ${formatBRL(original)}`}>R$ {formatBRL(original)}</s>}
            <strong>R$ {formatBRL(price)}</strong>
          </span>
          <span className="sm-produto-disponivel">Disponível</span>
          {reasons.length > 0 && (
            <span className="sm-produto-motivos">
              {reasons.slice(0, 3).map((r) => (
                <span key={r.text} className="sm-motivo">✓ {r.text}</span>
              ))}
            </span>
          )}
          {sizeNeedsCheck && (
            <span className="sm-produto-aviso">Confirme seu tamanho na página do produto</span>
          )}
          <span className="sm-produto-cta" aria-hidden="true">Ver produto →</span>
        </span>
      </Link>
    </li>
  );
}
