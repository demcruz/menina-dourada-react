import React, { useCallback, useEffect, useRef, useState } from 'react';
import FormInput from './FormInput';
import FormSection from './FormSection';

// Mapeamento UF -> Nome do Estado
const UF_PARA_ESTADO = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia',
  CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás',
  MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí',
  RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul',
  RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo',
  SE: 'Sergipe', TO: 'Tocantins',
};

const AddressForm = ({ data, onChange, onCepSearch, onShippingLoad, onCalcularFrete, errors = {} }) => {
  const [loadingCep, setLoadingCep] = useState(false);
  const [cepNotFound, setCepNotFound] = useState(false);
  const lastCepRef = useRef('');

  // Simula busca de frete (substituir por API real dos Correios)
  const fetchShippingOptions = useCallback(async (cep) => {
    // Simulação - depois integrar com API real
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          { id: 'sedex', name: 'SEDEX', price: 29.90, days: '2-3 dias úteis' },
          { id: 'pac', name: 'PAC', price: 0, days: '5-8 dias úteis' }
        ]);
      }, 300);
    });
  }, []);

  // force: botão "Buscar" refaz a consulta mesmo para o último CEP consultado.
  // Sem force, o mesmo CEP não é consultado de novo (evita chamadas repetidas a cada render).
  const fetchCep = useCallback(async (cep, { force = false } = {}) => {
    if (cep.length !== 8) return;
    if (!force && cep === lastCepRef.current) return;
    lastCepRef.current = cep;
    setCepNotFound(false);
    setLoadingCep(true);
    let found = false;
    try {
      // Busca endereço
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const result = await response.json();

      if (!result.erro) {
        found = true;
        onCepSearch({
          address: result.logradouro || '',
          neighborhood: result.bairro || '',
          city: result.localidade || '',
          state: result.uf || '',
        });
      } else {
        // ViaCEP não conhece o CEP: avisa, mas deixa o cliente preencher o endereço à mão
        setCepNotFound(true);
      }
    } catch (err) {
      // ViaCEP fora do ar: segue sem autopreencher o endereço
      console.error('Erro ao buscar CEP:', err);
    } finally {
      setLoadingCep(false);
    }

    // Calcula o frete mesmo se o ViaCEP falhar ou não conhecer o CEP:
    // a API de frete valida o CEP por conta própria e mostra o aviso adequado
    onCalcularFrete?.(cep);

    if (found) {
      // Busca opções de frete legado (mantido para compatibilidade)
      const shippingOptions = await fetchShippingOptions(cep);
      onShippingLoad?.(shippingOptions);
    }
  }, [onCepSearch, onShippingLoad, onCalcularFrete, fetchShippingOptions]);

  const handleCepSearch = async () => {
    const cep = data.zipCode.replace(/\D/g, '');
    await fetchCep(cep, { force: true });
  };

  useEffect(() => {
    const cep = data.zipCode.replace(/\D/g, '');
    if (cep.length === 8) {
      fetchCep(cep);
    } else {
      setCepNotFound(false);
      // CEP incompleto: a cotação já foi descartada; ao completar de novo
      // (mesmo que volte ao CEP anterior) a busca e o frete precisam rodar outra vez
      lastCepRef.current = '';
    }
  }, [data.zipCode, fetchCep]);

  return (
    <FormSection title="Endereço de Entrega" description="Para onde devemos enviar seu pedido">
      <div className="checkout-grid checkout-grid-cep">
        <FormInput
          label="CEP"
          name="zipCode"
          value={data.zipCode}
          onChange={onChange}
          placeholder="00000-000"
          required
          mask="cep"
          error={errors.zipCode}
          className="checkout-cep-input"
        />
        <button
          type="button"
          onClick={handleCepSearch}
          disabled={loadingCep}
          className="checkout-cep-btn"
        >
          {loadingCep ? 'Buscando...' : 'Buscar'}
        </button>
      </div>
      {cepNotFound && (
        <p className="checkout-cep-hint" role="status" aria-live="polite">
          Não encontramos o endereço desse CEP. Confira os números ou preencha o endereço abaixo.
        </p>
      )}
      <div className="checkout-grid checkout-grid-1">
        <FormInput
          label="Endereço"
          name="address"
          value={data.address}
          onChange={onChange}
          placeholder="Rua, Avenida..."
          required
          error={errors.address}
        />
      </div>
      <div className="checkout-grid checkout-grid-2-uneven">
        <FormInput
          label="Número"
          name="number"
          value={data.number}
          onChange={onChange}
          placeholder="Nº"
          required
          error={errors.number}
          className="checkout-number-input"
        />
        <FormInput
          label="Complemento"
          name="complement"
          value={data.complement}
          onChange={onChange}
          placeholder="Apto, Bloco..."
          className="checkout-complement-input"
        />
      </div>
      <div className="checkout-grid checkout-grid-2">
        <FormInput
          label="Bairro"
          name="neighborhood"
          value={data.neighborhood}
          onChange={onChange}
          placeholder="Bairro"
          required
          error={errors.neighborhood}
        />
        <FormInput
          label="Cidade"
          name="city"
          value={data.city}
          onChange={onChange}
          placeholder="Cidade"
          required
          error={errors.city}
        />
      </div>
      <div className="checkout-grid checkout-grid-2-uneven-uf">
        <FormInput
          label="UF"
          name="state"
          value={data.state}
          onChange={onChange}
          placeholder="UF"
          required
          error={errors.state}
          readOnly
        />
        <FormInput
          label="Estado"
          name="stateName"
          value={UF_PARA_ESTADO[data.state] || ''}
          onChange={() => {}}
          placeholder="Estado"
          readOnly
        />
      </div>
    </FormSection>
  );
};

export default AddressForm;
