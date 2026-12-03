import { buildInstallmentOptions } from '../CreditCardPaymentForm';

describe('buildInstallmentOptions', () => {
  // ─── Opções geradas ───────────────────────────────────────────────────────

  test('retorna 1x à vista para qualquer valor positivo', () => {
    const opts = buildInstallmentOptions(100);
    expect(opts.length).toBeGreaterThanOrEqual(1);
    expect(opts[0].count).toBe(1);
    expect(opts[0].label).toContain('à vista');
  });

  test('retorna até 5 parcelas para valor suficiente', () => {
    // R$ 60 → até 5x de R$ 12,00 (acima do mínimo de R$ 5,00)
    const opts = buildInstallmentOptions(60);
    expect(opts.length).toBe(5);
  });

  test('limita parcelas quando valor por parcela ficaria abaixo de R$ 5,00', () => {
    // R$ 25 → 5x = R$ 5,00 (ok), 6x = R$ 4,17 (abaixo do mínimo — mas já limitado em 5x)
    const opts = buildInstallmentOptions(25);
    expect(opts.length).toBe(5);
    opts.forEach((opt) => {
      expect(opt.value).toBeGreaterThanOrEqual(5);
    });
  });

  test('retorna somente 1x para valor muito baixo (menor que R$ 10)', () => {
    const opts = buildInstallmentOptions(8);
    expect(opts.length).toBe(1);
    expect(opts[0].count).toBe(1);
  });

  test('nunca retorna mais de 5 parcelas', () => {
    const opts = buildInstallmentOptions(10000);
    expect(opts.length).toBeLessThanOrEqual(5);
    expect(opts[opts.length - 1].count).toBeLessThanOrEqual(5);
  });

  test('retorna [] para valor zero ou negativo', () => {
    expect(buildInstallmentOptions(0)).toHaveLength(0);
    expect(buildInstallmentOptions(-50)).toHaveLength(0);
    expect(buildInstallmentOptions(null)).toHaveLength(0);
    expect(buildInstallmentOptions(undefined)).toHaveLength(0);
  });

  // ─── Formato dos labels ───────────────────────────────────────────────────

  test('label de 2x ou mais contém "sem juros"', () => {
    const opts = buildInstallmentOptions(100);
    const multiOpts = opts.filter((o) => o.count > 1);
    multiOpts.forEach((opt) => {
      expect(opt.label).toContain('sem juros');
    });
  });

  test('label contém o count correto', () => {
    const opts = buildInstallmentOptions(100);
    opts.forEach((opt) => {
      expect(opt.label).toContain(`${opt.count}x`);
    });
  });

  // ─── Valores calculados ───────────────────────────────────────────────────

  test('value de cada opção é total / count', () => {
    const total = 90;
    const opts = buildInstallmentOptions(total);
    opts.forEach((opt) => {
      expect(opt.value).toBeCloseTo(total / opt.count, 5);
    });
  });

  test('count cresce de 1 em 1 sem pular', () => {
    const opts = buildInstallmentOptions(120);
    opts.forEach((opt, i) => {
      expect(opt.count).toBe(i + 1);
    });
  });

  // ─── Casos extremos — ticket médio típico (~R$ 75–100) ───────────────────

  test('ticket de R$ 75 oferece até 5 parcelas', () => {
    const opts = buildInstallmentOptions(75);
    expect(opts.length).toBeGreaterThanOrEqual(1);
    expect(opts.length).toBeLessThanOrEqual(5);
  });

  test('ticket de R$ 100 oferece exatamente 5 parcelas', () => {
    const opts = buildInstallmentOptions(100);
    // 100 / 5 = R$ 20,00 — acima do mínimo de R$ 5,00; limitado em 5x
    expect(opts.length).toBe(5);
  });
});
