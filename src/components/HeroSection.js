import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { Link } from 'react-router-dom';
import { getProducts as fetchProductsFromApi } from '../api/axiosInstance';
import { formatBRL } from '../utils/price';
import { getProductPath } from '../seo/productUrl';
import { getProductImageSrc } from '../utils/productImage';
import HeroStyleMatchCta from './styleMatch/HeroStyleMatchCta';

// ─── API endpoint do banner hero ─────────────────────────────────────────────
// Usa o domínio próprio (api.meninadourada.shop) para passar pelo CSP do site
const BANNER_API_URL = 'https://api.meninadourada.shop/banners/hero';

// ─── Banner hardcoded como fallback (mantém o site funcionando se a API falhar) ──
const FALLBACK_BANNERS = [
  {
    id:             'fallback-1',
    titulo:         'Brilhe na Coleção 2026',
    subtitulo:      'Biquínis exclusivos que realçam suas curvas e elevam sua confiança.',
    ctaText:        'Ver Coleção 2026',
    ctaUrl:         '/produtos',
    trustSignal:    '🚚 Frete grátis a partir de R$ 250 | 💎 Qualidade premium',
    desktopImageUrl: null, // usa o <picture> com os arquivos estáticos
    mobileImageUrl:  null,
    isFallback:      true,
  },
];

// ─── Memoized highlight card ──────────────────────────────────────────────────
const HighlightCard = memo(({ product, price, id }) => (
  <Link
    key={id}
    to={getProductPath(product)}
    className="featured-highlight-card"
  >
    <div className="featured-highlight-img-wrap">
      <img
        src={getProductImageSrc(product, 'thumb')}
        alt={product?.nome || 'Produto'}
        width="400"
        height="400"
        loading="lazy"
        decoding="async"
      />
    </div>
    <div className="featured-highlight-info">
      <p className="featured-highlight-name">{product?.nome}</p>
      {price != null && (
        <p className="featured-highlight-price">
          {formatBRL(price, { withSymbol: true })}
        </p>
      )}
    </div>
  </Link>
));

// ─── Slide individual do carrossel ────────────────────────────────────────────
const BannerSlide = memo(({ banner, isActive, isFirst }) => {
  const hasDynamicImages = banner.desktopImageUrl || banner.mobileImageUrl;
  const imageOnly = banner.imageOnly === true || banner.imageOnly === 'true';

  // Elemento <picture> reutilizado nos dois modos
  const picture = hasDynamicImages ? (
    <picture>
      {banner.mobileImageUrl && (
        <source
          srcSet={banner.mobileImageUrl}
          media="(max-width: 767px)"
        />
      )}
      <img
        src={banner.desktopImageUrl || banner.mobileImageUrl}
        alt={imageOnly ? (banner.titulo || 'Banner promocional Menina Dourada') : ''}
        aria-hidden={imageOnly ? undefined : 'true'}
        className="hero-bg-img"
        width="1920"
        height="600"
        fetchPriority={isFirst ? 'high' : 'low'}
        decoding={isFirst ? 'sync' : 'async'}
        loading="eager"
      />
    </picture>
  ) : (
    /* Fallback: usa os arquivos estáticos que já existem */
    <picture>
      <source srcSet="/hero-bg-mobile.webp" type="image/webp" media="(max-width: 767px)" />
      <source srcSet="/hero-bg.webp" type="image/webp" />
      <img
        src="/hero-bg.jpg"
        alt=""
        aria-hidden="true"
        className="hero-bg-img"
        width="1200"
        height="600"
        fetchPriority="high"
        decoding="sync"
        loading="eager"
      />
    </picture>
  );

  // Modo "somente imagem": a arte já traz o texto embutido.
  // Não renderiza overlay/CTA; o banner inteiro vira link (se houver ctaUrl).
  if (imageOnly) {
    return (
      <div
        className={`hero-slide hero-slide--image-only ${isActive ? 'hero-slide--active' : ''}`}
        aria-hidden={!isActive}
      >
        {banner.ctaUrl ? (
          <Link
            to={banner.ctaUrl}
            className="hero-slide__link"
            aria-label={banner.titulo || 'Ver coleção'}
            tabIndex={isActive ? 0 : -1}
          >
            {picture}
          </Link>
        ) : (
          picture
        )}
      </div>
    );
  }

  // Modo padrão: imagem de fundo + overlay escuro + texto/CTA
  return (
    <div
      className={`hero-slide ${isActive ? 'hero-slide--active' : ''}`}
      aria-hidden={!isActive}
    >
      {picture}

      <div className="hero-overlay" />

      <div className="hero-content">
        <h1 className="hero-title">{banner.titulo}</h1>
        <p className="hero-subtitle">{banner.subtitulo}</p>
        <div className="hero-cta-container">
          <Link to={banner.ctaUrl} className="hero-button-primary">
            {banner.ctaText}
          </Link>
          {banner.trustSignal && (
            <p className="hero-trust-signal">{banner.trustSignal}</p>
          )}
        </div>
      </div>
    </div>
  );
});

// ─── Carrossel principal ──────────────────────────────────────────────────────
const HeroCarousel = ({ banners }) => {
  const [current, setCurrent] = useState(0);
  const timerRef = useRef(null);
  const total = banners.length;

  const goTo = useCallback((index) => {
    setCurrent((index + total) % total);
  }, [total]);

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  // Autoplay de 7 segundos (tempo de leitura confortável)
  useEffect(() => {
    if (total <= 1) return;
    timerRef.current = setInterval(next, 7000);
    return () => clearInterval(timerRef.current);
  }, [next, total]);

  // Pausa ao hover
  const pauseAutoplay = () => clearInterval(timerRef.current);
  const resumeAutoplay = () => {
    if (total <= 1) return;
    timerRef.current = setInterval(next, 7000);
  };

  return (
    <section
      id="home"
      className="hero-section hero-section--img hero-carousel"
      aria-label="Banner principal"
      onMouseEnter={pauseAutoplay}
      onMouseLeave={resumeAutoplay}
    >
      {/* Slides */}
      {banners.map((banner, i) => (
        <BannerSlide
          key={banner.id}
          banner={banner}
          isActive={i === current}
          isFirst={i === 0}
        />
      ))}

      {/* Setas de navegação — só mostra se tiver mais de 1 banner */}
      {total > 1 && (
        <>
          <button
            className="hero-carousel__btn hero-carousel__btn--prev"
            onClick={prev}
            aria-label="Banner anterior"
          >
            ‹
          </button>
          <button
            className="hero-carousel__btn hero-carousel__btn--next"
            onClick={next}
            aria-label="Próximo banner"
          >
            ›
          </button>

          {/* Dots indicadores */}
          <div className="hero-carousel__dots" role="tablist" aria-label="Banners">
            {banners.map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === current}
                aria-label={`Banner ${i + 1}`}
                className={`hero-carousel__dot ${i === current ? 'hero-carousel__dot--active' : ''}`}
                onClick={() => goTo(i)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

// ─── HeroSection principal ────────────────────────────────────────────────────
const HeroSection = () => {
  const [banners, setBanners] = useState(FALLBACK_BANNERS);
  const [featured, setFeatured] = useState([]);
  // isMounted evita hydration mismatch: durante SSR/prerender usa o fallback,
  // após montar no cliente carrega da API dinamicamente
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

  // Busca banners da API — usa fallback silenciosamente se falhar
  useEffect(() => {
    if (!isMounted) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(BANNER_API_URL, { cache: 'no-store' });
        if (!res.ok) return; // fallback permanece
        const data = await res.json();
        const activeBanners = (data?.items || []).filter(
          b => b.ativo === 'true' || b.ativo === true
        );
        if (!cancelled && activeBanners.length > 0) {
          setBanners(activeBanners);
        }
      } catch {
        // API indisponível — fallback hardcoded já está ativo
      }
    };
    load();
    return () => { cancelled = true; };
  }, [isMounted]);

  // Busca produtos em destaque
  useEffect(() => {
    if (!isMounted) return;
    let cancelled = false;
    const load = async () => {
      try {
        const resp = await fetchProductsFromApi(0, 3);
        let items = [];
        if (resp && resp.body) {
          try { items = JSON.parse(resp.body); } catch { items = []; }
        }
        const list = Array.isArray(items?.content)
          ? items.content
          : Array.isArray(items) ? items : [];
        if (!cancelled) setFeatured(list.slice(0, 3));
      } catch { /* silently fail */ }
    };
    load();
    return () => { cancelled = true; };
  }, [isMounted]);

  const getPrice = (p) => {
    const v = p?.variacoes?.[0];
    const price = v?.precoVenda ?? v?.preco;
    if (price == null) return null;
    return typeof price === 'string' ? parseFloat(price) : price;
  };

  return (
    <>
      <HeroCarousel banners={banners} />

      {/* Atalho discreto para a consultoria "Descubra o que combina com você" */}
      <HeroStyleMatchCta />

      {featured.length > 0 && (
        <section className="featured-highlights">
          <div className="container">
            <h2 className="featured-highlights-title">✨ Destaques</h2>
            <div className="featured-highlights-grid">
              {featured.map((product) => {
                const price = getPrice(product);
                const id = product?._id?.timestamp || product?.id;
                return (
                  <HighlightCard key={id} product={product} price={price} id={id} />
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
};

export default HeroSection;
