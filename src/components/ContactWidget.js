import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { BUSINESS } from '../config/business';
import './ContactWidget.css';

/* ── SVG icons ─────────────────────────────────────────────────────────── */
const TimesIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
);
const WhatsAppSvg = ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
);
const ChatIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
);
const MailIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
    </svg>
);
const ChevronRight = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 18 15 12 9 6"/>
    </svg>
);
const CheckCircle = () => (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
);
/* Ícones de assunto rápido */
const PackageIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16.5 9.4 7.5 4.21M3 6l9 5 9-5M12 22V12M21 6v12l-9 5-9-5V6l9-5 9 5z"/>
    </svg>
);
const RefreshIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4"/>
    </svg>
);
const TagIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>
    </svg>
);
const HeartIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
    </svg>
);

/* ── Tópicos de atendimento rápido ──────────────────────────────────────── */
const QUICK_TOPICS = [
    { icon: <PackageIcon />, label: 'Rastrear meu pedido',   msg: 'Olá! Preciso rastrear meu pedido. Número do pedido: ' },
    { icon: <RefreshIcon />, label: 'Troca ou devolução',    msg: 'Olá! Quero solicitar uma troca ou devolução. Pedido: ' },
    { icon: <TagIcon />,     label: 'Tamanho e medidas',     msg: 'Olá! Tenho uma dúvida sobre tamanho e tabela de medidas.' },
    { icon: <HeartIcon />,   label: 'Dúvida sobre produto',  msg: 'Olá! Tenho uma dúvida sobre um produto da loja.' },
];

const WA_BASE = `https://wa.me/${BUSINESS.whatsapp.replace(/\D/g, '')}?text=`;

/* ────────────────────────────────────────────────────────────────────────── */
const ContactWidget = () => {
    const location = useLocation();
    const [isOpen, setIsOpen]               = useState(false);
    const [hasScrolled, setHasScrolled]     = useState(false);
    const [isOverProducts, setIsOverProducts] = useState(false);
    const [isMobile, setIsMobile]           = useState(false);
    const [activeTab, setActiveTab]         = useState('chat');
    const [formData, setFormData]           = useState({
        nome: '', email: '', telefone: '', assunto: '', mensagem: '', aceitePrivacidade: false
    });
    const [isSubmitting, setIsSubmitting]   = useState(false);
    const [submitSuccess, setSubmitSuccess] = useState(false);
    const scrolledRef = useRef(false);

    const isCheckoutRoute = location.pathname.startsWith('/checkout');

    /* scroll */
    useEffect(() => {
        const onScroll = () => {
            const scrolled = window.scrollY > 120;
            if (scrolled !== scrolledRef.current) {
                scrolledRef.current = scrolled;
                setHasScrolled(scrolled);
            }
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    /* mobile breakpoint */
    useEffect(() => {
        if (!('matchMedia' in window)) return;
        const media = window.matchMedia('(max-width: 767px)');
        const update = () => setIsMobile(media.matches);
        update();
        if (media.addEventListener) { media.addEventListener('change', update); return () => media.removeEventListener('change', update); }
        media.addListener(update); return () => media.removeListener(update);
    }, []);

    /* intersection observer — shop section */
    useEffect(() => {
        const target = document.querySelector('#shop');
        if (!target || typeof IntersectionObserver === 'undefined') return;
        const obs = new IntersectionObserver(([e]) => setIsOverProducts(e.isIntersecting), { threshold: 0.1 });
        obs.observe(target);
        return () => obs.disconnect();
    }, []);

    const toggleWidget = () => {
        setIsOpen(prev => !prev);
        if (isOpen) { setSubmitSuccess(false); }
        else { setActiveTab('chat'); }
    };
    const closeWidget = () => { setIsOpen(false); setSubmitSuccess(false); };

    const handleQuickTopic = (msg) => {
        window.open(`${WA_BASE}${encodeURIComponent(msg)}`, '_blank');
    };
    const handleWhatsApp = () => {
        window.open(`${WA_BASE}${encodeURIComponent('Olá! Gostaria de mais informações sobre os produtos da Menina Dourada.')}`, '_blank');
    };

    const handleInputChange = useCallback((e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    }, []);

    const handleEmailSubmit = async (e) => {
        e.preventDefault();
        if (!formData.aceitePrivacidade) { alert('Por favor, aceite a Política de Privacidade para continuar.'); return; }
        setIsSubmitting(true);
        setTimeout(() => {
            setIsSubmitting(false);
            setSubmitSuccess(true);
            setFormData({ nome: '', email: '', telefone: '', assunto: '', mensagem: '', aceitePrivacidade: false });
        }, 1500);
    };

    if (isCheckoutRoute) return null;

    /* ── hora atual → status online ──────────────────────────────────────── */
    const hour = new Date().getHours();
    const isOnline = hour >= 9 && hour < 18;

    return (
        <>
            {isOpen && <div className="cw-overlay" onClick={closeWidget} />}

            <div className={`cw-panel ${isOpen ? 'cw-panel--open' : ''} ${activeTab === 'email' ? 'cw-panel--email' : ''}`}>

                {/* ── Header ─────────────────────────────────────────────── */}
                <div className="cw-header">
                    <div className="cw-header__avatar">
                        <span>MD</span>
                        <span className={`cw-header__dot ${isOnline ? 'online' : 'offline'}`} />
                    </div>
                    <div className="cw-header__info">
                        <strong>Menina Dourada</strong>
                        <span>{isOnline ? '● Online agora' : '● Fora do horário'}</span>
                    </div>
                    <button className="cw-header__close" onClick={closeWidget} aria-label="Fechar">
                        <TimesIcon />
                    </button>
                </div>

                {/* ── Chat tab ───────────────────────────────────────────── */}
                {activeTab === 'chat' && (
                    <div className="cw-chat">
                        {/* Balão de boas-vindas */}
                        <div className="cw-bubble">
                            <p>Olá! 👋 Posso te ajudar com seu pedido, trocas, tamanhos ou qualquer dúvida.</p>
                            <p className="cw-bubble__hours">Atendimento: Seg–Sex, 9h–18h</p>
                        </div>

                        {/* Botão WhatsApp principal */}
                        <button className="cw-wa-btn" onClick={handleWhatsApp}>
                            <WhatsAppSvg size={20} />
                            Falar pelo WhatsApp
                        </button>

                        {/* Tópicos rápidos */}
                        <p className="cw-topics-title">Ou escolha um assunto:</p>
                        <div className="cw-topics">
                            {QUICK_TOPICS.map((t) => (
                                <button key={t.label} className="cw-topic" onClick={() => handleQuickTopic(t.msg)}>
                                    <span className="cw-topic__icon">{t.icon}</span>
                                    <span className="cw-topic__label">{t.label}</span>
                                    <ChevronRight />
                                </button>
                            ))}
                        </div>

                        {/* Rodapé info */}
                        <div className="cw-footer-info">
                            <span>📦 Entrega para todo o Brasil</span>
                            <span>🔒 Compra 100% segura</span>
                        </div>
                    </div>
                )}

                {/* ── Email tab ──────────────────────────────────────────── */}
                {activeTab === 'email' && (
                    <div className="cw-email">
                        {submitSuccess ? (
                            <div className="cw-success">
                                <div className="cw-success__icon"><CheckCircle /></div>
                                <h3>Mensagem enviada!</h3>
                                <p>Retornaremos em até 1 dia útil.</p>
                                <button className="cw-success__btn" onClick={() => setSubmitSuccess(false)}>
                                    Enviar outra mensagem
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleEmailSubmit}>
                                <p className="cw-email__intro">Preencha e responderemos em breve!</p>
                                <div className="cw-field"><input type="text"  name="nome"     placeholder="Seu nome *"    value={formData.nome}     onChange={handleInputChange} required /></div>
                                <div className="cw-field"><input type="email" name="email"    placeholder="Seu e-mail *" value={formData.email}    onChange={handleInputChange} required /></div>
                                <div className="cw-field"><input type="tel"   name="telefone" placeholder="Telefone (opcional)" value={formData.telefone} onChange={handleInputChange} /></div>
                                <div className="cw-field">
                                    <select name="assunto" value={formData.assunto} onChange={handleInputChange} required>
                                        <option value="">Assunto *</option>
                                        <option value="pedido">Informações sobre pedido</option>
                                        <option value="rastreio">Rastrear encomenda</option>
                                        <option value="troca">Troca ou devolução</option>
                                        <option value="tamanho">Tamanho / medidas</option>
                                        <option value="produto">Dúvida sobre produto</option>
                                        <option value="pagamento">Problema no pagamento</option>
                                        <option value="outro">Outro assunto</option>
                                    </select>
                                </div>
                                <div className="cw-field"><textarea name="mensagem" placeholder="Sua mensagem *" rows="3" value={formData.mensagem} onChange={handleInputChange} required /></div>
                                <label className="cw-check">
                                    <input type="checkbox" name="aceitePrivacidade" checked={formData.aceitePrivacidade} onChange={handleInputChange} />
                                    <span>Aceito a <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a> *</span>
                                </label>
                                <div className="cw-form-footer">
                                    <span className="cw-required">* Campos obrigatórios</span>
                                    <button type="submit" className="cw-submit" disabled={isSubmitting}>
                                        {isSubmitting ? 'Enviando…' : 'Enviar'}
                                    </button>
                                </div>
                                <p className="cw-hours-note">Atendimento: Seg–Sex, 9h–18h (exceto feriados)</p>
                            </form>
                        )}
                    </div>
                )}

                {/* ── Bottom nav ─────────────────────────────────────────── */}
                <nav className="cw-nav">
                    <button className={`cw-nav__item ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => { setActiveTab('chat'); setSubmitSuccess(false); }}>
                        <ChatIcon /><span>Chat</span>
                    </button>
                    <button className={`cw-nav__item ${activeTab === 'email' ? 'active' : ''}`} onClick={() => setActiveTab('email')}>
                        <MailIcon /><span>E-mail</span>
                    </button>
                </nav>
            </div>

            {/* ── FAB ──────────────────────────────────────────────────── */}
            <button
                className={`cw-fab ${isOpen ? 'cw-fab--active' : ''} ${isMobile && !isOpen && (!hasScrolled || isOverProducts) ? 'cw-fab--hidden' : ''}`}
                onClick={toggleWidget}
                aria-label={isOpen ? 'Fechar atendimento' : 'Falar conosco'}
            >
                {isOpen ? (
                    <TimesIcon />
                ) : (
                    <>
                        <span className="cw-fab__wa"><WhatsAppSvg size={22} /></span>
                        <span className="cw-fab__label">Fale conosco</span>
                        <span className={`cw-fab__status ${isOnline ? 'online' : ''}`} />
                    </>
                )}
            </button>
        </>
    );
};

export default ContactWidget;
