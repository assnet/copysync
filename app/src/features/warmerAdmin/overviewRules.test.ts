import { describe, expect, it } from 'vitest';
import { engineBanner, isTrendEmpty, shortDay } from './overviewRules';

describe('engineBanner', () => {
  it('mostra primeiro a chave geral, depois o ambiente, depois o horário', () => {
    expect(engineBanner({ enabled: false, jobsEnabled: false, withinActiveHours: false })).toBe('disabled');
    expect(engineBanner({ enabled: true, jobsEnabled: false, withinActiveHours: false })).toBe('jobsDisabled');
    expect(engineBanner({ enabled: true, jobsEnabled: true, withinActiveHours: false })).toBe('outsideHours');
    expect(engineBanner({ enabled: true, jobsEnabled: true, withinActiveHours: true })).toBe('running');
  });
});

describe('tendência', () => {
  const day = { day: '2026-12-03', sent: 0, received: 0, delivered: 0, read: 0, failed: 0, rateLimited: 0, disconnects: 0, newPartners: 0 };

  it('dia só com falha não é vazio', () => {
    expect(isTrendEmpty([day, day])).toBe(true);
    expect(isTrendEmpty([day, { ...day, failed: 1 }])).toBe(false);
  });

  it('formata o dia sem mudar de data por fuso', () => {
    expect(shortDay('2026-12-03')).toBe('03/12');
  });
});
