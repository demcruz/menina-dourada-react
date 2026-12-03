<div align="center">

# ☀️ Menina Dourada · Storefront

**Loja virtual de moda praia feminina: biquínis, maiôs, cangas e saídas de praia.**

[meninadourada.shop](https://meninadourada.shop)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7-CA4245?logo=reactrouter&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-S3_·_CloudFront_·_Lambda-FF9900?logo=amazonwebservices&logoColor=white)
![Asaas](https://img.shields.io/badge/Pagamentos-Asaas_PIX_+_Cartão-0030B9)
![Testes](https://img.shields.io/badge/testes-Jest_+_fast--check-C21325?logo=jest&logoColor=white)

</div>

---

## Sumário

- [Visão geral](#visão-geral)
- [Arquitetura](#arquitetura)
- [Fluxo de compra](#fluxo-de-compra)
- [Build e deploy](#build-e-deploy)
- [Rotas](#rotas)
- [Endpoints consumidos](#endpoints-consumidos)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Como rodar](#como-rodar)
- [Variáveis de ambiente](#variáveis-de-ambiente)

## Visão geral

Este repositório contém o **front-end público** da Menina Dourada. É uma SPA em React 19 que, no build, gera HTML estático de cada página e de cada produto com o `react-snap`, para o Google indexar tudo sem depender de JavaScript.

O site é servido por **S3 + CloudFront** e conversa com um backend **serverless na AWS** (API Gateway + Lambda + DynamoDB). Os pagamentos via PIX e cartão passam pelo **Asaas**, e a confirmação chega em tempo real por **WebSocket**.

Principais recursos:

- 🛒 Carrinho persistido no `localStorage` por até 7 dias
- 🚚 Cálculo de frete em tempo real (Melhor Envio) com regra de frete grátis
- 🎟️ Cupons de desconto e pop-up de captura de leads
- 💳 Checkout com PIX (QR Code) e cartão de crédito, com idempotência e retentativa segura
- 🔎 SEO: meta tags com `react-helmet-async`, JSON-LD (Product, Organization, Breadcrumb) e páginas pré-renderizadas
- 📊 GA4 e Meta Pixel, com o evento `Purchase` deduplicado com a Conversions API do backend
- ⚡ Performance: rotas em lazy-load, split de vendors via CRACO, imagens em AVIF/WebP e scripts de terceiros carregados só no idle

## Arquitetura

```mermaid
flowchart TB
    cliente(["👩 Cliente<br/>navegador / mobile"])

    subgraph borda["🌐 DNS e CDN"]
        r53["Route 53<br/>meninadourada.shop"]
        cfSite["CloudFront · site<br/>CloudFront Functions:<br/>security headers + rewrite SPA"]
        cfCdn["CloudFront<br/>cdn.meninadourada.shop"]
    end

    subgraph estatico["📦 Hospedagem estática"]
        s3Site[("S3 · menina-dourada-site<br/>build React + HTML do react-snap")]
        s3Img[("S3 · imagens<br/>produtos e banners")]
    end

    subgraph gateway["⚡ API Gateway"]
        rest["REST<br/>api.meninadourada.shop"]
        ws["WebSocket<br/>status do pagamento"]
    end

    subgraph compute["λ AWS Lambda"]
        lProd["products-lambda<br/>catálogo + analytics"]
        lBan["banners-lambda<br/>banners do hero"]
        lFrete["frete-calcular"]
        lOrder["createOrder<br/>pedido + cobrança"]
        lHook["webhook<br/>eventos do Asaas"]
        lLeads["leads-coupons-lambda<br/>leads + cupons"]
    end

    subgraph dados["🗄️ Dados e e-mail"]
        ddb[("DynamoDB<br/>produtos · pedidos · leads · cupons")]
        ses["SES<br/>e-mails transacionais"]
    end

    subgraph externos["🔌 Serviços externos"]
        asaas["💳 Asaas<br/>PIX + cartão"]
        me["📦 Melhor Envio<br/>cotação de frete"]
        viacep["📍 ViaCEP<br/>endereço pelo CEP"]
        ga["📊 Google Analytics 4"]
        meta["📘 Meta Pixel + CAPI"]
    end

    cliente --> r53 --> cfSite --> s3Site
    cliente -->|imagens| cfCdn --> s3Img
    cliente -->|HTTPS| rest
    cliente <-->|wss| ws
    cliente -->|CEP| viacep
    cliente -.->|eventos| ga
    cliente -.->|eventos| meta

    rest --> lProd & lBan & lFrete & lOrder & lLeads
    lFrete --> me
    lOrder -->|cria cobrança| asaas
    asaas -.->|webhook| lHook
    ws <-->|register / notifica| lHook
    lHook -->|confirmação| ses
    lHook -.->|Purchase server-side| meta
    lProd & lBan & lOrder & lHook & lLeads --> ddb

    classDef aws fill:#FFF4E5,stroke:#FF9900,color:#232F3E
    classDef lambda fill:#FFE8D6,stroke:#D86613,color:#232F3E
    classDef ext fill:#EEF2FF,stroke:#6366F1,color:#1E1B4B
    classDef user fill:#FDF6E3,stroke:#C9A227,color:#5C4400,stroke-width:2px

    class r53,cfSite,cfCdn,s3Site,s3Img,rest,ws,ddb,ses aws
    class lProd,lBan,lFrete,lOrder,lHook,lLeads lambda
    class asaas,me,viacep,ga,meta ext
    class cliente user

    style borda fill:#F8FAFC,stroke:#94A3B8,color:#334155
    style estatico fill:#F8FAFC,stroke:#94A3B8,color:#334155
    style gateway fill:#FFFBEB,stroke:#F59E0B,color:#78350F
    style compute fill:#FFF7ED,stroke:#EA580C,color:#7C2D12
    style dados fill:#F0FDF4,stroke:#22C55E,color:#14532D
    style externos fill:#F5F3FF,stroke:#8B5CF6,color:#3B0764
```

> Este repositório cobre apenas o storefront. O dashboard administrativo e as Lambdas ficam fora dele.

## Fluxo de compra

```mermaid
sequenceDiagram
    autonumber
    actor C as 👩 Cliente
    participant F as Storefront
    participant API as API REST
    participant O as createOrder
    participant A as 💳 Asaas
    participant W as webhook
    participant WS as WebSocket

    C->>F: Adiciona produtos ao carrinho
    Note over F: carrinho salvo no localStorage
    F->>API: POST /frete/calcular
    API-->>F: Opções de frete (Melhor Envio)
    F->>API: POST /api/coupons/validate
    API-->>F: Desconto do cupom
    C->>F: Finaliza com PIX ou cartão
    F->>API: POST /payments/orders (chave de idempotência)
    API->>O: Cria o pedido
    O->>A: Cria a cobrança
    A-->>O: paymentId (+ QR Code PIX)
    O-->>F: Dados do pagamento
    F->>WS: register (paymentId)
    A-)W: Evento de pagamento
    W->>WS: Notifica PAID / DENIED
    WS-->>F: Status do pagamento
    alt Pago
        F->>C: /checkout/success + GA4 purchase + Pixel Purchase
    else Recusado
        F->>C: Volta ao formulário para tentar outro cartão
    end
```

## Build e deploy

```mermaid
flowchart LR
    subgraph pre["prebuild"]
        img["optimize-images.js<br/>sharp → AVIF · WebP · JPEG"]
    end
    subgraph build["build"]
        craco["craco build<br/>split de vendors + Terser"]
    end
    subgraph post["postbuild.js"]
        urls["prerender-urls.js<br/>busca produtos na API"]
        purge["purge-css.js"]
        snap["react-snap<br/>HTML estático por rota"]
        urls --> purge --> snap
    end
    subgraph deploy["deploy-site.ps1"]
        s3[("S3 sync<br/>/static imutável<br/>*.html no-cache")]
        inv["Invalidação<br/>CloudFront /*"]
        s3 --> inv
    end
    img --> craco --> urls
    snap --> s3

    classDef step fill:#FDF6E3,stroke:#C9A227,color:#5C4400
    classDef aws fill:#FFF4E5,stroke:#FF9900,color:#232F3E
    class img,craco,urls,purge,snap step
    class s3,inv aws
```

O `postbuild` injeta temporariamente o catálogo no `index.html` para o `react-snap` renderizar cada produto com dados reais e remove esse script no final, para não expor o catálogo inteiro em produção.

## Rotas

| Rota | Página |
| --- | --- |
| `/` | Home: hero, grade de produtos, sobre e newsletter |
| `/produtos` | Catálogo completo |
| `/produto/:slug` | Página do produto (pré-renderizada para SEO) |
| `/checkout` | Checkout: dados, endereço, frete, cupom e pagamento |
| `/checkout/success` · `/failure` · `/rejected` | Pedido confirmado · pendente · recusado |
| `/sobre` · `/contato` | Institucionais |
| `/politica-de-frete` · `/trocas-e-devolucoes` · `/privacidade` · `/termos` | Políticas |

URLs antigas (`/shop`, `/loja`, `/about`, `/contact`, `/lgpd`, `/cookies`) redirecionam para as rotas atuais. Qualquer outra rota cai na página 404 com `noindex`.

## Endpoints consumidos

Base: `https://api.meninadourada.shop`

| Método | Endpoint | Lambda | Uso no front |
| --- | --- | --- | --- |
| `GET` | `/produtos/all` | products-lambda | Catálogo (cache de 5 min em memória + `localStorage`) |
| `GET` | `/banners/hero` | banners-lambda | Carrossel da home |
| `POST` | `/frete/calcular` | frete-calcular | Cotação de frete no carrinho e no checkout |
| `POST` | `/payments/orders` | createOrder | Cria pedido e cobrança PIX/cartão |
| `POST` | `/api/coupons/validate` | leads-coupons-lambda | Valida cupom no checkout |
| `POST` | `/api/leads/capture` | leads-coupons-lambda | Pop-up de boas-vindas |
| `POST` | `/newsletter/subscribe` | | Formulário de newsletter |
| `POST` | `/analytics` | products-lambda | Métricas de Web Vitals |
| `WSS` | `register` | webhook | Confirmação do pagamento em tempo real |

## Estrutura de pastas

```text
menina-dourada-react/
├── public/                 # index.html, imagens do hero, verificação do Google
├── scripts/                # otimização de imagens, pós-build (react-snap) e deploy
└── src/
    ├── api/                # cliente axios e chamadas à API
    ├── components/         # UI (Navbar, ProductGrid, CartSidebar, ...)
    │   ├── checkout/       # formulário, frete, cupom e pagamento
    │   ├── leads/          # cupom e pop-up de captura de leads
    │   └── seo/            # breadcrumbs
    ├── config/             # dados do negócio (frete grátis, contato)
    ├── hooks/              # useFreteCalculator, useToast
    ├── lib/                # carregamento tardio de scripts de terceiros
    ├── pages/              # páginas de rota
    ├── seo/                # JSON-LD, slugs e metadados de produto
    ├── styles/             # CSS das páginas
    └── utils/              # carrinho, frete grátis, analytics, Meta Pixel, preços
```

Os testes ficam em pastas `__tests__/` ao lado do código que cobrem.

## Como rodar

Requisitos: Node.js 18+ e npm.

```bash
npm install
npm start        # servidor de desenvolvimento em http://localhost:3000
npm test         # testes em modo watch
npm run build    # build de produção com imagens otimizadas e pré-renderização
```

Para rodar os testes uma vez só (como no CI):

```bash
# bash
CI=true npm test

# PowerShell
$env:CI='true'; npm test
```

Deploy para produção (precisa do AWS CLI autenticado com acesso ao bucket e à distribuição):

```powershell
pwsh ./scripts/deploy-site.ps1
```

> O build de produção consulta a API de produção para pré-renderizar os produtos. Sem acesso à API, só as páginas estáticas são geradas.

## Variáveis de ambiente

Todas as variáveis `REACT_APP_*` entram no bundle do navegador e são públicas. Não coloque segredos aqui.

| Variável | Descrição |
| --- | --- |
| `REACT_APP_API_BASE_URL` | URL base da API REST |
| `REACT_APP_CDN_URL` | CDN das imagens de produtos e banners |
| `REACT_APP_ASAAS_BASE_URL_PROD` | URL do Asaas em produção |
| `REACT_APP_ASAAS_BASE_URL_SANDBOX` | URL do Asaas em sandbox (desenvolvimento) |
| `REACT_APP_META_PIXEL_ID` | ID do Meta Pixel. Vazio desativa o Pixel |

---

<div align="center">
Feito com 💛 para a Menina Dourada
</div>
