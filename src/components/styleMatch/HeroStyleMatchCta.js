import React from 'react';
import { STYLE_MATCH_SECTION_ID } from '../../config/styleMatch/cards';
import './HeroStyleMatchCta.css';

/**
 * Chamada discreta logo abaixo do banner principal.
 * É um link âncora comum (funciona sem JavaScript); com JS, rola suave
 * e leva o foco ao título da seção.
 */
export default function HeroStyleMatchCta() {
  const handleClick = (e) => {
    const target = document.getElementById(STYLE_MATCH_SECTION_ID);
    if (!target) return; // seção ainda carregando: deixa a âncora funcionar
    e.preventDefault();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    document.getElementById('sm-titulo')?.focus({ preventScroll: true });
    if (window.history?.replaceState) window.history.replaceState(null, '', `#${STYLE_MATCH_SECTION_ID}`);
  };

  return (
    <div className="sm-hero-cta-wrap">
      <a href={`#${STYLE_MATCH_SECTION_ID}`} className="sm-hero-cta" onClick={handleClick}>
        <span aria-hidden="true">✨</span>
        <span>Descubra o que combina com você</span>
        <span className="sm-hero-cta-extra">· consultoria gratuita</span>
        <span aria-hidden="true" className="sm-hero-cta-seta">↓</span>
      </a>
    </div>
  );
}
