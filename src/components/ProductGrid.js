import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getProducts as fetchProductsFromApi, setCachedAllProducts } from '../api/axiosInstance';
import { getProductPath } from '../seo/productUrl';
import { getProductImageSrc, getMediumSrc, getThumbSrc } from '../utils/productImage';

const PRODUCTS_PER_PAGE = 9;

// Colunas por breakpoint — usado para calcular linhas completas
const COLS_DESKTOP = 4;
const INITIAL_ROWS = 2; // linhas iniciais visíveis

const CATEGORY_CHIPS = [
  { value: 'todos',      emoji: '🔥', label: 'Todos' },
  { value: 'biquinis',   emoji: '👙', label: 'Biquínis' },
  { value: 'maios',      emoji: '🩱', label: 'Maiôs' },
  { value: 'saidas',     emoji: '🏖️', label: 'Saídas' },
  { value: 'cangas',     emoji: '🧣', label: 'Cangas' },
  { value: 'fitness',    emoji: '🏋️', label: 'Fitness' },
  { value: 'acessorios', emoji: '💎', label: 'Acessórios' },
];

const SORT_OPTIONS = [
  { value: 'vendidos',  label: '🔥 Mais vendidos' },
  { value: 'novidades', label: '✨ Novidades' },
  { value: 'menor',     label: '↓ Menor preço' },
  { value: 'maior',     label: '↑ Maior preço' },
];

// Mapa de nomes de cor para hex (fallback)
const COLOR_HEX_MAP = {
  preto: '#1a1a1a', preta: '#1a1a1a', black: '#1a1a1a',
  branco: '#fafafa', branca: '#fafafa', white: '#fafafa',
  vermelho: '#e74c3c', vermelha: '#e74c3c', red: '#e74c3c',
  azul: '#3498db', blue: '#3498db',
  verde: '#2ecc71', green: '#2ecc71',
  amarelo: '#f1c40f', amarela: '#f1c40f', yellow: '#f1c40f',
  rosa: '#ff69b4', pink: '#ff69b4',
  roxo: '#9b59b6', roxa: '#9b59b6', purple: '#9b59b6',
  laranja: '#f39c12', orange: '#f39c12',
  marrom: '#8B4513', brown: '#8B4513',
  bege: '#D4A574', nude: '#D4A574',
  dourado: '#DAA520', gold: '#DAA520', dourada: '#DAA520',
  cinza: '#999', gray: '#999', grey: '#999',
  coral: '#FF6F61',
  vinho: '#722F37',
  lilás: '#C8A2C8', lilas: '#C8A2C8',
  turquesa: '#40E0D0',
  mostarda: '#FFDB58',
  terracota: '#CC4E3C',
  off: '#FAF0E6',
  estampado: 'conic-gradient(#e74c3c,#f39c12,#2ecc71,#3498db,#9b59b6,#e74c3c)',
  estampada: 'conic-gradient(#e74c3c,#f39c12,#2ecc71,#3498db,#9b59b6,#e74c3c)',
  multicolor: 'conic-gradient(#e74c3c,#f39c12,#2ecc71,#3498db,#9b59b6,#e74c3c)',
};

// Skeleton de um card
const ProductCardSkeleton = () => (
  <div className="product-skeleton">
    <div className="skeleton-img" />
    <div className="skeleton-body">
      <div className="skeleton-line skeleton-line-name" />
      <div className="skeleton-line skeleton-line-name2" />
      <div className="skeleton-line skeleton-line-color" />
      <div className="skeleton-line skeleton-line-price" />
      <div className="skeleton-btn" />
    </div>
  </div>
);

// Badge de conversão por posição no grid
function getCardBadge(index) {
  if (index === 0) return { label: '🔥 Mais vendido', cls: 'badge-hot' };
  if (index === 1) return { label: '✨ Novo',         cls: 'badge-new' };
  if (index === 2) return { label: '💎 Premium',      cls: 'badge-premium' };
  return null;
}

// Social proof removido — números hardcoded violam política de misrepresentation do Google
function getSocialProof() {
  return null;
}

function getColorHex(colorName) {
  const lower = (colorName || '').toLowerCase().trim();
  if (COLOR_HEX_MAP[lower]) return COLOR_HEX_MAP[lower];
  for (const [key, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (lower.includes(key) || key.includes(lower)) return hex;
  }
  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = lower.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 55%, 55%)`;
}

// Cache de hex por nome de cor — evita recalcular em cada render
const colorHexCache = new Map();
function getColorHexCached(colorName) {
  if (colorHexCache.has(colorName)) return colorHexCache.get(colorName);
  const result = getColorHex(colorName);
  colorHexCache.set(colorName, result);
  return result;
}

// ID estável por produto — evita crypto.randomUUID() que gera nova key a cada render
function getStableId(p) {
  return p?._id?.timestamp || p?.id || p?.nome || '';
}

// Preço principal de um produto (fora do componente para não recriar a cada render)
function getPrecoPrincipal(produto) {
  const variacao = produto?.variacoes?.[0];
  const preco = variacao?.precoVenda ?? variacao?.preco;
  if (preco == null) return null;
  return typeof preco === 'string' ? parseFloat(preco) : preco;
}

// ProductCard memoizado — só re-renderiza se o produto mudar
const ProductCard = memo(({ product, index }) => {
  const { preco, precoOriginal, temDesconto } = useMemo(() => {
    const variacao = product?.variacoes?.[0];
    const p = variacao?.precoVenda ?? variacao?.preco;
    const orig = variacao?.precoOriginal ?? null;
    const hasDiscount = Boolean(variacao?.temDesconto) && orig != null && parseFloat(orig) > parseFloat(p ?? 0);
    return {
      preco:         p != null ? (typeof p === 'string' ? parseFloat(p) : p) : null,
      precoOriginal: hasDiscount ? (typeof orig === 'string' ? parseFloat(orig) : orig) : null,
      temDesconto:   hasDiscount,
    };
  }, [product]);

  const productPath = getProductPath(product);
  const badge = getCardBadge(index);
  const social = getSocialProof(index);

  // Imagens responsivas: thumb para mobile, medium para desktop
  const img = product?.variacoes?.[0]?.imagens?.[0];
  const thumbSrc  = getProductImageSrc(product, 'thumb');
  const mediumSrc = img ? getMediumSrc(img) : thumbSrc;

  // Cores disponíveis (uma amostra por cor única) — permite ao cliente ver de
  // imediato, ainda na listagem, quais cores o produto possui. Cada cor gera N
  // variações (uma por tamanho), então deduplicamos por nome de cor.
  const coresDisponiveis = useMemo(() => {
    const variacoes = Array.isArray(product?.variacoes) ? product.variacoes : [];
    const seen = new Set();
    const out = [];
    for (const v of variacoes) {
      if (!v || !v.cor) continue;
      const key = String(v.cor).trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const imagens = Array.isArray(v.imagens) ? v.imagens : [];
      const principal = imagens.find((im) => im && im.isPrincipal) || imagens[0];
      out.push({ cor: v.cor, src: getThumbSrc(principal) });
    }
    return out;
  }, [product]);

  return (
    <Link
      className="product-card"
      to={productPath}
      style={{ textDecoration: 'none', color: 'inherit' }}
    >
      <div className="product-image-wrapper">
        <img
          src={thumbSrc}
          srcSet={mediumSrc !== thumbSrc ? `${thumbSrc} 400w, ${mediumSrc} 800w` : undefined}
          sizes="(max-width: 768px) 50vw, 300px"
          alt={product?.variacoes?.[0]?.imagens?.[0]?.altText || product?.nome || 'Produto Menina Dourada'}
          className="product-image"
          width="400"
          height="400"
          loading={index < 4 ? 'eager' : 'lazy'}
          fetchPriority={index === 0 ? 'high' : 'auto'}
          decoding={index < 4 ? 'sync' : 'async'}
        />
        {badge && <span className={`product-badge ${badge.cls}`}>{badge.label}</span>}
        <div className="product-overlay">
          <span className="product-quick-view" aria-label="Ver detalhes">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </span>
        </div>
      </div>
      <div className="product-info">
        <div className="product-info-text">
          <h3 className="product-name">{product?.nome}</h3>
          <p className="product-category">{product?.variacoes?.[0]?.cor || 'Cor única'}</p>
          {coresDisponiveis.length >= 2 && (
            <div
              className="product-card-colors"
              aria-label={`Cores disponíveis: ${coresDisponiveis.map((c) => c.cor).join(', ')}`}
            >
              {coresDisponiveis.slice(0, 6).map((c, i) => (
                <span
                  key={i}
                  className="product-card-color-swatch"
                  style={{ backgroundImage: `url('${c.src}')` }}
                  title={c.cor}
                />
              ))}
              {coresDisponiveis.length > 6 && (
                <span className="product-card-color-more">+{coresDisponiveis.length - 6}</span>
              )}
            </div>
          )}
        </div>
        {social && <p className="product-social-proof">{social}</p>}
        <div className="product-price-add">
          <div className="product-price-block">
            {/* Linha 1: preço original riscado (ou espaço reservado para altura uniforme) */}
            <div className="product-price-original-row">
              {temDesconto && precoOriginal != null ? (
                <span className="product-price-original">
                  R$ {Number(precoOriginal).toFixed(2).replace('.', ',')}
                </span>
              ) : (
                <span className="product-price-original-placeholder" aria-hidden="true" />
              )}
            </div>
            {/* Linha 2: preço final + badge */}
            <div className="product-price-row">
              <span className="product-price-symbol">R$</span>
              <span className={`product-price-value${temDesconto ? ' product-price-discounted' : ''}`}>
                {preco != null ? Number(preco).toFixed(2).replace('.', ',') : '—'}
              </span>
              {temDesconto && precoOriginal != null && (
                <span className="product-discount-badge">
                  -{Math.round((1 - preco / precoOriginal) * 100)}%
                </span>
              )}
            </div>
          </div>
          <button className="add-to-cart-btn" onClick={(e) => e.stopPropagation()}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
            Comprar agora
          </button>
        </div>
      </div>
    </Link>
  );
});

function normalizeResponse(raw) {
  let payload = raw;
  if (payload && payload.body) {
    try { payload = JSON.parse(payload.body); } catch { payload = []; }
  }
  const items =
    Array.isArray(payload?.content) ? payload.content :
    Array.isArray(payload) ? payload : [];
  const totalPages = payload?.totalPages ?? 1;
  return { items, totalPages, raw: payload };
}

const ProductGrid = ({ addToCart }) => {
  const [searchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  // Inicializa o filtro de categoria a partir do parâmetro ?categoria= da URL
  const urlCategory = searchParams.get('categoria')?.toLowerCase() || 'todos';
  const validCategory = CATEGORY_CHIPS.some(c => c.value === urlCategory) ? urlCategory : 'todos';

  const [categoryFilter, setCategoryFilter] = useState(validCategory);
  const [colorFilter, setColorFilter] = useState('todas');
  const [sortOrder, setSortOrder] = useState('vendidos');
  const [sortOpen, setSortOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Atualiza o filtro se o parâmetro da URL mudar (ex: navegação pelo Footer)
  useEffect(() => {
    const cat = searchParams.get('categoria')?.toLowerCase() || 'todos';
    const valid = CATEGORY_CHIPS.some(c => c.value === cat) ? cat : 'todos';
    setCategoryFilter(valid);
  }, [searchParams]);

  const didFetchRef = useRef(false);
  const sectionRef = useRef(null);
  const sortRef = useRef(null);

  useEffect(() => {
    if (didFetchRef.current) return;
    didFetchRef.current = true;
  }, []);

  // Close sort dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (sortRef.current && !sortRef.current.contains(e.target)) {
        setSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const loadAllProducts = useCallback(async () => {
    try {
      const allItems = [];
      let page = 0;
      let hasMorePages = true;
      while (hasMorePages && page < 10) {
        const resp = await fetchProductsFromApi(page, PRODUCTS_PER_PAGE);
        const norm = normalizeResponse(resp);
        allItems.push(...norm.items);
        if (page >= norm.totalPages - 1 || norm.items.length === 0) hasMorePages = false;
        page++;
      }
      setAllProducts(allItems);
      setCachedAllProducts(allItems);
      return allItems;
    } catch (err) {
      console.error('Erro ao carregar todos os produtos:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const loadProducts = async () => {
      setLoading(true);
      setError(null);
      try {
        const resp = await fetchProductsFromApi(0, PRODUCTS_PER_PAGE, { signal });
        const norm = normalizeResponse(resp);
        setProducts(norm.items);
        // Adia o fetch de todos os produtos para depois do LCP — não compete com render inicial
        const scheduleAll = () => loadAllProducts();
        if (typeof requestIdleCallback !== 'undefined') {
          requestIdleCallback(scheduleAll, { timeout: 3000 });
        } else {
          setTimeout(scheduleAll, 1000);
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError') return;
        console.error('Erro ao buscar produtos:', err);
        setError(err?.message || 'Erro ao carregar produtos do servidor.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    loadProducts();
    return () => controller.abort();
  }, [loadAllProducts]);

  const getProductCategory = (product) => {
    const nome = product?.nome?.toLowerCase() || '';
    const categoria = product?.categoria?.toLowerCase() || '';

    // O nome do produto é mais confiável que o campo categoria do backend.
    // Verificamos pelo nome primeiro para evitar classificações erradas.
    if (nome.includes('canga')) return 'cangas';
    if (nome.includes('saída') || nome.includes('saida')) return 'saidas';
    if (nome.includes('maiô') || nome.includes('maio')) return 'maios';
    if (nome.includes('biquíni') || nome.includes('biquini')) return 'biquinis';
    if (nome.includes('fitness') || nome.includes('legging')) return 'fitness';

    // Acessórios só pelo nome se explicitamente mencionado
    if (nome.includes('acessório') || nome.includes('acessorio')) return 'acessorios';

    // Fallback: campo categoria do backend (menos confiável)
    if (categoria) {
      if (categoria.includes('biquini') || categoria.includes('biquíni')) return 'biquinis';
      if (categoria.includes('maio') || categoria.includes('maiô')) return 'maios';
      if (categoria.includes('saida') || categoria.includes('saída')) return 'saidas';
      if (categoria.includes('canga')) return 'cangas';
      if (categoria.includes('fitness') || categoria.includes('esportiv')) return 'fitness';
      // Acessórios pelo campo categoria só se o nome não indicou outra coisa
      if (categoria.includes('acessorio') || categoria.includes('acessório')) return 'acessorios';
    }

    return 'outros';
  };

  const getProductColors = (product) => {
    const colors = new Set();
    product?.variacoes?.forEach(v => {
      if (v?.cor) colors.add(v.cor.toLowerCase().trim());
    });
    return Array.from(colors);
  };

  const availableColors = useMemo(() => {
    const colors = new Set();
    const sourceList = allProducts.length > 0 ? allProducts : products;
    sourceList.forEach(product => {
      product?.variacoes?.forEach(v => {
        if (v?.cor) colors.add(v.cor.trim());
      });
    });
    return Array.from(colors).sort();
  }, [allProducts, products]);

  const isFilterActive = categoryFilter !== 'todos' || colorFilter !== 'todas';
  // Usa allProducts quando disponível; caso contrário, usa a primeira página (products)
  const hasAllProducts = allProducts.length > 0;
  const sourceProducts = hasAllProducts ? allProducts
    : (isFilterActive || expanded) ? products
    : products;

  // Quando um filtro é ativado e allProducts ainda não carregou, força o carregamento
  useEffect(() => {
    if (isFilterActive && allProducts.length === 0 && !loading) {
      loadAllProducts();
    }
  }, [isFilterActive, allProducts.length, loading, loadAllProducts]);

  const filteredAndSortedProducts = useMemo(() => {
    let result = [...sourceProducts];
    if (categoryFilter !== 'todos') {
      result = result.filter(product => getProductCategory(product) === categoryFilter);
    }
    if (colorFilter !== 'todas') {
      result = result.filter(product => {
        const productColors = getProductColors(product);
        return productColors.some(c => c.includes(colorFilter.toLowerCase()));
      });
    }
    switch (sortOrder) {
      case 'menor':
        result.sort((a, b) => (getPrecoPrincipal(a) || 0) - (getPrecoPrincipal(b) || 0));
        break;
      case 'maior':
        result.sort((a, b) => (getPrecoPrincipal(b) || 0) - (getPrecoPrincipal(a) || 0));
        break;
      case 'novidades':
        result.reverse();
        break;
      case 'vendidos':
      default:
        break;
    }
    return result;
  }, [sourceProducts, categoryFilter, colorFilter, sortOrder]);

  // Calcula quantos produtos mostrar em linhas completas
  const initialCount = COLS_DESKTOP * INITIAL_ROWS; // 8 produtos iniciais
  const totalFiltered = filteredAndSortedProducts.length;

  // Quando expandido ou com filtro ativo, mostra tudo
  // Quando não expandido, mostra apenas linhas completas até initialCount
  const visibleProducts = useMemo(() => {
    if (isFilterActive || expanded) return filteredAndSortedProducts;
    if (totalFiltered <= initialCount) return filteredAndSortedProducts;
    return filteredAndSortedProducts.slice(0, initialCount);
  }, [filteredAndSortedProducts, isFilterActive, expanded, totalFiltered, initialCount]);

  // Mostra botão "Ver mais" quando há produtos escondidos
  const showExpandButton = !isFilterActive && !expanded && totalFiltered > initialCount;

  // Handler: expande e força carregamento de todos se ainda não carregou
  const handleExpand = useCallback(async () => {
    setExpanded(true);
    // Se allProducts ainda não carregou, força o carregamento agora
    if (allProducts.length === 0) {
      setLoadingMore(true);
      await loadAllProducts();
      setLoadingMore(false);
    }
  }, [allProducts.length, loadAllProducts]);

  return (
    <section id="shop" className="product-grid-section" ref={sectionRef}>
      <div className="container px-4">
        <h2 className="section-title">🔥 Mais desejados da semana</h2>

        <div className="product-filters-compact">

          {/* Seção 1: Categorias + botão ordenação no canto direito */}
          <div className="filter-section-categories">
            <div className="filter-chips-row" role="tablist" aria-label="Filtrar por categoria">
              {CATEGORY_CHIPS.map(chip => (
                <button
                  key={chip.value}
                  role="tab"
                  aria-selected={categoryFilter === chip.value}
                  className={`filter-chip${categoryFilter === chip.value ? ' active' : ''}`}
                  onClick={() => setCategoryFilter(chip.value)}
                >
                  <span className="filter-chip-emoji">{chip.emoji}</span>
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Ordenação — ícone discreto, canto direito */}
            <div className="sort-dropdown-wrap" ref={sortRef}>
              <button
                className={`sort-toggle-btn${sortOrder !== 'vendidos' ? ' sort-active' : ''}`}
                onClick={() => setSortOpen(prev => !prev)}
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                aria-label="Ordenar produtos"
                title="Ordenar"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="6" x2="20" y2="6" />
                  <line x1="4" y1="12" x2="15" y2="12" />
                  <line x1="4" y1="18" x2="10" y2="18" />
                </svg>
              </button>
              {sortOpen && (
                <div className="sort-dropdown" role="listbox">
                  {SORT_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      role="option"
                      aria-selected={sortOrder === opt.value}
                      className={`sort-dropdown-item${sortOrder === opt.value ? ' active' : ''}`}
                      onClick={() => { setSortOrder(opt.value); setSortOpen(false); }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Seção 2: Cores */}
          <div className="filter-section-colors">
            <span className="filter-colors-label">Cores</span>
            <div className="filter-colors-row" role="radiogroup" aria-label="Filtrar por cor">
              <button
                className={`filter-color-dot-all${colorFilter === 'todas' ? ' active' : ''}`}
                onClick={() => setColorFilter('todas')}
                aria-label="Todas as cores"
                title="Todas"
              />
              {availableColors.map(color => {
                const hex = getColorHexCached(color);
                const isGradient = hex.includes('gradient');
                return (
                  <button
                    key={color}
                    className={`filter-color-dot${colorFilter === color ? ' active' : ''}`}
                    style={isGradient ? { background: hex } : { backgroundColor: hex }}
                    onClick={() => setColorFilter(colorFilter === color ? 'todas' : color)}
                    aria-label={color}
                    title={color}
                  />
                );
              })}
            </div>
          </div>

        </div>

        {loading ? (
          <div className="products-grid">
            {Array.from({ length: PRODUCTS_PER_PAGE }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <p className="error-message text-center">{error}</p>
        ) : filteredAndSortedProducts.length === 0 ? (
          <p className="text-center text-gray-500" style={{ padding: '2rem' }}>
            Nenhum produto encontrado para este filtro.
          </p>
        ) : (
          <div className="products-grid">
            {visibleProducts.map((product, index) => (
              <ProductCard
                key={getStableId(product)}
                product={product}
                index={index}
              />
            ))}
            {loadingMore && Array.from({ length: COLS_DESKTOP }).map((_, i) => (
              <ProductCardSkeleton key={`skeleton-more-${i}`} />
            ))}
          </div>
        )}

        {showExpandButton && (
          <div className="load-more-container">
            <button className="load-more-btn" onClick={handleExpand} disabled={loadingMore}>
              {loadingMore ? (
                <>
                  <span className="load-more-spinner"></span>
                  <span>Carregando...</span>
                </>
              ) : (
                <>
                  <span>Ver mais produtos</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9"></polyline>
                  </svg>
                </>
              )}
            </button>
          </div>
        )}

        {expanded && totalFiltered > initialCount && (
          <div className="no-more-products">
            <span>✨ Você viu todos os produtos ✨</span>
          </div>
        )}
      </div>
    </section>
  );
};

export default memo(ProductGrid);
