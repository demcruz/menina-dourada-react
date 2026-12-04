import React from 'react';

/** Card de categoria: foto real, título, descrição e botão de ação. */
export default function StyleMatchCard({ card, onStart }) {
  const titleId = `sm-card-${card.quizId}`;
  return (
    <article className="sm-card" aria-labelledby={titleId}>
      <picture className="sm-card-img">
        <source srcSet={`${card.image}.webp`} type="image/webp" />
        <img
          src={`${card.image}.jpg`}
          alt={card.imageAlt}
          width="480"
          height="600"
          loading="lazy"
          decoding="async"
        />
      </picture>
      <div className="sm-card-corpo">
        <h3 id={titleId} className="sm-card-titulo">{card.title}</h3>
        <p className="sm-card-texto">{card.description}</p>
        <button
          type="button"
          className="sm-botao sm-card-botao"
          data-sm-card={card.quizId}
          aria-describedby={titleId}
          onClick={(e) => onStart(card, e.currentTarget)}
        >
          Começar consultoria
        </button>
      </div>
    </article>
  );
}
