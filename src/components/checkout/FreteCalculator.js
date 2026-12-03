import React, { useEffect, useRef, useState } from 'react';
import './FreteCalculator.css';

// Logos padrão para cada transportadora
const DEFAULT_LOGOS = {
  PAC: 'https://melhorenvio.com.br/images/shipping-companies/correios.png',
  SEDEX: 'https://melhorenvio.com.br/images/shipping-companies/correios.png',
  Jadlog: 'https://melhorenvio.com.br/images/shipping-companies/jadlog.png',
};

const formatCep = (value) => {
  const digits = (value || '').replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
};

const formatCurrency = (value) =>
  (parseFloat(value) || 0).toFixed(2).replace('.', ',');

const FreteCalculator = ({
  cepDestino,
  servicoSelecionado,
  freteValor,
  prazoLabel,
  prazoMin,
  prazoMax,
  status,
  errorMessage,
  errorType,
  opcoesFrete = [],
  shipmentsInfo,
  onCepChange,
  onServicoChange,
  onCalcular,
}) => {
  const [localCep, setLocalCep] = useState(formatCep(cepDestino));
  const [isEditing, setIsEditing] = useState(status !== 'success' || opcoesFrete.length === 0);
  const [ignoreSync, setIgnoreSync] = useState(false);
  const [shouldScrollToOptions, setShouldScrollToOptions] = useState(false);
  const optionsRef = useRef(null);

  // Sincroniza CEP externo (apenas se não estiver ignorando)
  useEffect(() => {
    if (cepDestino && !ignoreSync) {
      setLocalCep(formatCep(cepDestino));
    }
  }, [cepDestino, ignoreSync]);

  // Erro: volta a mostrar o campo com o CEP digitado para o cliente corrigir.
  // Sucesso vindo de fora (carrinho abriu, CEP do endereço): mostra o modo compacto
  // "Frete para: 00000-000 · Alterar" — exceto se o cliente estiver editando o CEP.
  useEffect(() => {
    if (status === 'error') setIsEditing(true);
    else if (status === 'success' && !ignoreSync) setIsEditing(false);
  }, [status, ignoreSync]);

  const handleCepInputChange = (e) => {
    const formatted = formatCep(e.target.value);
    setLocalCep(formatted);
    
    const cleanCep = formatted.replace(/\D/g, '');
    onCepChange?.(cleanCep);
  };

  const handleCepKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const cleanCep = localCep.replace(/\D/g, '');
      if (cleanCep.length === 8) {
        setIgnoreSync(false); // Volta a sincronizar
        setShouldScrollToOptions(true);
        onCalcular?.(cleanCep);
        setIsEditing(false);
      }
    }
  };

  const handleServicoChange = (servicoKey) => {
    onServicoChange?.(servicoKey);
  };

  const handleCalcularClick = () => {
    const cleanCep = localCep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      setIgnoreSync(false); // Volta a sincronizar
      setShouldScrollToOptions(true);
      onCalcular?.(cleanCep);
      setIsEditing(false);
    }
  };

  const handleEditarCep = () => {
    setIsEditing(true);
    setIgnoreSync(true); // Ignora sincronização externa
    setLocalCep(''); // Limpa o campo local
  };

  const cepCompleto = localCep.replace(/\D/g, '').length === 8;

  useEffect(() => {
    if (!shouldScrollToOptions) return;
    if (status !== 'success' || opcoesFrete.length === 0) return;
    if (optionsRef.current) {
      optionsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setShouldScrollToOptions(false);
  }, [shouldScrollToOptions, status, opcoesFrete.length]);

  // Formata prazo para exibição
  const getPrazoDisplay = (opcao) => {
    if (opcao.prazoLabel) return opcao.prazoLabel;
    if (opcao.delivery_range?.min && opcao.delivery_range?.max) {
      if (opcao.delivery_range.min === opcao.delivery_range.max) {
        return `${opcao.delivery_range.min} ${opcao.delivery_range.min === 1 ? 'dia útil' : 'dias úteis'}`;
      }
      return `${opcao.delivery_range.min}-${opcao.delivery_range.max} dias úteis`;
    }
    if (opcao.delivery_time) {
      return `${opcao.delivery_time} ${opcao.delivery_time === 1 ? 'dia útil' : 'dias úteis'}`;
    }
    return 'Consultar prazo';
  };

  // Obtém logo da transportadora
  const getLogo = (opcao) => {
    if (opcao.picture) return opcao.picture;
    return DEFAULT_LOGOS[opcao.key] || null;
  };

  return (
    <div className="frete-calculator">
      {/* Campo de CEP - Modo Edição */}
      {isEditing && (
        <div className="frete-cep-section">
          <label className="frete-cep-label" htmlFor="frete-cep-input">Calcular frete:</label>
          <div className="frete-cep-row">
            {/* Sem maxLength: colar "20.230-014" (10 caracteres) seria cortado pelo
                navegador antes da máscara; o formatCep já limita a 8 dígitos. */}
            <input
              id="frete-cep-input"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              value={localCep}
              onChange={handleCepInputChange}
              onKeyDown={handleCepKeyDown}
              placeholder="00000-000"
              className={`frete-cep-input ${status === 'error' && errorType === 'cep' ? 'frete-cep-input--invalid' : ''}`}
              autoFocus={status === 'success'}
              aria-label="CEP para cálculo de frete"
              aria-invalid={status === 'error' && errorType === 'cep'}
              aria-describedby={status === 'error' ? 'frete-aviso' : undefined}
            />
            <button
              type="button"
              onClick={handleCalcularClick}
              disabled={!cepCompleto || status === 'loading'}
              className="frete-cep-btn"
            >
              {status === 'loading' ? '...' : 'OK'}
            </button>
          </div>
        </div>
      )}

      {/* CEP já calculado - Modo Visualização */}
      {!isEditing && status === 'success' && (
        <div className="frete-cep-section">
          <label className="frete-cep-label" id="frete-cep-display-label">Frete para:</label>
          <div className="frete-cep-display">
            <span className="frete-cep-value">{localCep}</span>
            <button
              type="button"
              onClick={handleEditarCep}
              className="frete-cep-edit-btn"
            >
              Alterar
            </button>
          </div>
        </div>
      )}

      {/* Loading */}
      {status === 'loading' && (
        <div className="frete-resultado frete-loading">
          <div className="frete-loading-spinner"></div>
          <span className="frete-loading-text">Calculando frete…</span>
        </div>
      )}

      {/* Aviso amigável: pede para corrigir o CEP ou oferece nova tentativa */}
      {status === 'error' && errorMessage && (
        <div id="frete-aviso" className="frete-aviso" role="status" aria-live="polite">
          <p className="frete-aviso-text">{errorMessage}</p>
          {errorType === 'temporario' && cepCompleto && (
            <button
              type="button"
              onClick={handleCalcularClick}
              className="frete-aviso-retry"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* Opções de frete */}
      {status === 'success' && opcoesFrete.length > 0 && (
        <div className="frete-opcoes-section" ref={optionsRef}>
          <p className="frete-opcoes-title">Escolha a entrega:</p>
          <div className="frete-opcoes-list">
            {opcoesFrete.map((opcao) => {
              const logo = getLogo(opcao);
              const prazo = getPrazoDisplay(opcao);
              const isSelected = servicoSelecionado === opcao.key;
              
              return (
                <label 
                  key={opcao.key} 
                  className={`frete-opcao ${isSelected ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="freteOpcao"
                    value={opcao.key}
                    checked={isSelected}
                    onChange={() => handleServicoChange(opcao.key)}
                  />
                  <div className="frete-opcao-content">
                    <div className="frete-opcao-header">
                      <div className="frete-opcao-info">
                        {logo && (
                          <img
                            src={logo}
                            alt={opcao.key}
                            className="frete-opcao-logo"
                            width="48"
                            height="24"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                        )}
                        <span className="frete-opcao-name">{opcao.key}</span>
                      </div>
                      {opcao.freteGratis ? (
                        <span className="frete-opcao-preco frete-opcao-preco--gratis">
                          {opcao.originalPrice > 0 && (
                            <s className="frete-opcao-preco-original">R$ {formatCurrency(opcao.originalPrice)}</s>
                          )}
                          Grátis
                        </span>
                      ) : (
                        <span className="frete-opcao-preco">R$ {formatCurrency(opcao.price)}</span>
                      )}
                    </div>
                    <span className="frete-opcao-prazo">{prazo}</span>

                    {opcoesFrete.length > 1 && (opcao.isEconomica || opcao.isRapida) && (
                      <span className="frete-opcao-tags">
                        {opcao.isEconomica && <span className="frete-tag">Mais econômica</span>}
                        {opcao.isRapida && <span className="frete-tag frete-tag--rapida">Mais rápida</span>}
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default FreteCalculator;
