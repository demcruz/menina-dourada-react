import React from 'react';

const formatCurrency = (value) => (parseFloat(value) || 0).toFixed(2).replace('.', ',');

const OrderItemsCard = ({ items, subtotal, shippingCost = 0, couponDiscount = 0, appliedCoupon = null, compact = false }) => {
  if (!items || items.length === 0) return null;

  const total = subtotal + shippingCost - couponDiscount;
  const isFreeShipping = shippingCost === 0;

  return (
    <div className={`checkout-order-items-card ${compact ? 'compact' : ''}`}>
      <div className="checkout-order-items-header">
        <span className="checkout-order-items-icon">🛒</span>
        <h3 className="checkout-order-items-title">Resumo do Pedido</h3>
      </div>
      
      <div className="checkout-order-items-list">
        {items.map((item) => {
          // Monta info de variante (tamanho e cor)
          const variantInfo = [item.tamanho || item.selectedSize, item.cor || item.selectedColor]
            .filter(Boolean)
            .join(' / ');
          
          return (
            <div key={item.id} className="checkout-order-item">
              {item.image && (
                <img
                  src={item.image}
                  alt={item.name}
                  className="checkout-order-item-img"
                  width="56"
                  height="56"
                  loading="lazy"
                  decoding="async"
                />
              )}
              <div className="checkout-order-item-info">
                <span className="checkout-order-item-name">{item.name}</span>
                {variantInfo && (
                  <span className="checkout-order-item-variant">{variantInfo}</span>
                )}
                <span className="checkout-order-item-qty">Qtd: {item.quantity}</span>
              </div>
              <span className="checkout-order-item-price">
                R$ {formatCurrency(item.unitPrice * item.quantity)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="checkout-order-items-footer">
        <div className="checkout-order-items-row">
          <span>Subtotal</span>
          <span>R$ {formatCurrency(subtotal)}</span>
        </div>
        <div className="checkout-order-items-row">
          <span>Frete</span>
          {isFreeShipping ? (
            <span className="checkout-free-shipping">Grátis</span>
          ) : (
            <span>R$ {formatCurrency(shippingCost)}</span>
          )}
        </div>
        {couponDiscount > 0 && (
          <div className="checkout-order-items-row checkout-order-discount">
            <span>Desconto{appliedCoupon ? ` (${appliedCoupon})` : ''}</span>
            <span className="checkout-order-discount-value">− R$ {formatCurrency(couponDiscount)}</span>
          </div>
        )}
        <div className="checkout-order-items-row checkout-order-total">
          <span>Total</span>
          <span>R$ {formatCurrency(total)}</span>
        </div>
      </div>
    </div>
  );
};

export default OrderItemsCard;
