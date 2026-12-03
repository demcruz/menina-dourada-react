<#
  Deploy do site público Menina Dourada para S3 + CloudFront.

  Estratégia de cache (igual ao deploy do dashboard):
    - /static/*  -> imutável e cache longo (nomes têm hash, é seguro)
    - *.html / manifests -> no-cache (sempre revalida, pega chunks novos)

  Bucket e distribuição confirmados via AWS CLI:
    - Bucket S3:        menina-dourada-site (sa-east-1)
    - CloudFront dist.: E2U98EBHF3XURP (meninadourada.shop / www.meninadourada.shop)

  Uso (na pasta menina-dourada-react):
    pwsh ./scripts/deploy-site.ps1
#>

$ErrorActionPreference = 'Stop'

$Bucket         = 'menina-dourada-site'
$DistributionId = 'E2U98EBHF3XURP'
$BuildRegion    = 'sa-east-1'   # região do bucket S3
$CfRegion       = 'us-east-1'   # CloudFront é global, API em us-east-1

Write-Host '==> 1/4 Build de producao...' -ForegroundColor Cyan
npm run build
if (-not (Test-Path 'build/index.html')) {
    throw 'Build falhou: build/index.html nao encontrado.'
}

Write-Host '==> 2/4 Enviando assets com hash (cache imutavel e longo)...' -ForegroundColor Cyan
aws s3 sync build/ "s3://$Bucket" `
    --delete `
    --region $BuildRegion `
    --cache-control 'public, max-age=31536000, immutable' `
    --exclude 'index.html' `
    --exclude '*.html' `
    --exclude 'asset-manifest.json' `
    --exclude 'manifest.json' `
    --exclude 'service-worker.js'

Write-Host '==> 3/4 Enviando *.html e manifests com no-cache...' -ForegroundColor Cyan
aws s3 cp build/ "s3://$Bucket" `
    --recursive `
    --region $BuildRegion `
    --exclude '*' `
    --include 'index.html' `
    --include '*.html' `
    --include 'asset-manifest.json' `
    --include 'manifest.json' `
    --include 'service-worker.js' `
    --cache-control 'no-cache, no-store, must-revalidate' `
    --metadata-directive REPLACE

Write-Host '==> 4/4 Invalidando o cache do CloudFront...' -ForegroundColor Cyan
aws cloudfront create-invalidation `
    --distribution-id $DistributionId `
    --paths '/*' `
    --region $CfRegion | Out-Null

Write-Host 'Deploy concluido com sucesso.' -ForegroundColor Green
