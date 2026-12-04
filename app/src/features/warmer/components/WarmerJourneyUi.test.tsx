import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PrivacyProvider } from '@/features/privacy';
import { renderWithTheme } from '@/test/renderWithTheme';
import { buildJourney } from '../journey';
import { warmerStrings as s } from '../strings';
import type { WarmerNumber, WarmerPlan, WarmerSessionItem } from '../types';
import { NumberRow } from './NumberRow';
import { PhaseJourney } from './PhaseJourney';
import { SlotsSummary } from './SlotsSummary';
import { WarmerEmptyState } from './WarmerEmptyState';

const plan: WarmerPlan = {
  phases: [{ phase: 1, fromDay: 1, untilDay: 3 }, { phase: 2, fromDay: 4, untilDay: 7 }, { phase: 3, fromDay: 8, untilDay: 14 }, { phase: 4, fromDay: 15, untilDay: null }],
};
const number = (over: Partial<WarmerNumber> = {}): WarmerNumber => ({ id: 'n1', state: 'WARMING', pauseReason: null, day: 5, phase: 2, ...over });
const item = (over: Partial<WarmerSessionItem> = {}): WarmerSessionItem => ({
  sessionId: 's1', name: 'Vendas', phone: '5511999990000', sessionStatus: 'CONNECTED', dedicated: false, number: number(), unavailableReason: null, ...over,
});
const MODES = ['light', 'dark'] as const;
const wrap = (ui: React.ReactElement, mode: 'light' | 'dark' = 'light') => renderWithTheme(<PrivacyProvider><MemoryRouter>{ui}</MemoryRouter></PrivacyProvider>, mode);
const row = (it: WarmerSessionItem, mode: 'light' | 'dark' = 'light') => wrap(<ul><NumberRow item={it} plan={plan} canManage busy={false} onAction={() => undefined} /></ul>, mode);

describe('PhaseJourney', () => {
  it.each(MODES)('aquecendo: progresso com dia e fase, chama no dia atual e próxima fase (%s)', (mode) => {
    renderWithTheme(<PhaseJourney journey={buildJourney(plan, 5)!} moving />, mode);
    const bar = screen.getByRole('progressbar', { name: s.journey.label });
    expect(bar).toHaveAttribute('aria-valuenow', '36');
    expect(bar).toHaveAttribute('aria-valuetext', 'Dia 5 de 14 até a manutenção. Fase 2 de 4.');
    expect(screen.getByText('Dia 5 de 14')).toBeInTheDocument();
    expect(screen.getByText('A fase 3 começa em 3 dias.')).toBeInTheDocument();
    expect(screen.getByTestId('journey-marker').querySelector('.lucide-flame')).not.toBeNull();
    expect(screen.getByTestId('journey-maintenance')).toHaveAttribute('data-reached', 'false');
    // Fase atual também no texto, não só na cor
    expect(screen.getByText('Fase 2 de 4')).toHaveAttribute('tabindex', '0');
    expect(screen.getByText(s.journey.maintenanceLabel)).toBeInTheDocument();
  });

  it.each(MODES)('manutenção: marco final alcançado, sem marcador de dia (%s)', (mode) => {
    renderWithTheme(<PhaseJourney journey={buildJourney(plan, 20)!} moving />, mode);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Em manutenção. Dia 20.');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByTestId('journey-maintenance')).toHaveAttribute('data-reached', 'true');
    expect(screen.queryByTestId('journey-marker')).toBeNull();
    expect(screen.getByText(s.journey.maintenanceNext)).toBeInTheDocument();
  });

  it('parado: sem chama, com o aviso de contagem parada; com outra orientação na linha, sem o aviso', () => {
    const { rerender } = renderWithTheme(<PhaseJourney journey={buildJourney(plan, 5)!} moving={false} />);
    expect(screen.getByTestId('journey-marker').querySelector('svg')).toBeNull();
    expect(screen.getByText(s.journey.stopped)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Dia 5 de 14 até a manutenção. Fase 2 de 4.');
    rerender(<PhaseJourney journey={buildJourney(plan, 5)!} moving={false} showStopped={false} />);
    expect(screen.queryByText(s.journey.stopped)).toBeNull();
  });

  it('plano com muitas fases usa só o número na legenda', () => {
    const long: WarmerPlan = { phases: [1, 2, 3, 4, 5].map((p) => ({ phase: p, fromDay: p * 2 - 1, untilDay: p * 2 })).concat([{ phase: 6, fromDay: 11, untilDay: null as unknown as number }]) };
    renderWithTheme(<PhaseJourney journey={buildJourney(long, 3)!} moving />);
    expect(screen.queryByText('Fase 1')).toBeNull();
    expect(screen.getByText('Fase 2 de 6')).toBeInTheDocument();
  });
});

describe('NumberRow com o mostrador', () => {
  it.each(MODES)('aquecendo fica quente; os textos e o liga/desliga continuam (%s)', (mode) => {
    row(item(), mode);
    expect(screen.getByRole('listitem')).toHaveAttribute('data-status', 'WARMING');
    expect(screen.getByText(s.status.WARMING.label)).toBeInTheDocument();
    expect(screen.getByRole('progressbar').closest('[data-moving]')).toHaveAttribute('data-moving', 'true');
    expect(screen.queryByText('Dia 5 · Fase 2')).toBeNull();
  });

  it.each([
    ['pausado', item({ number: number({ state: 'PAUSED', pauseReason: 'USER' }) }), s.status.PAUSED_USER.label, s.journey.stopped],
    ['aguardando', item({ number: number({ state: 'WAITING' }) }), s.status.WAITING.label, s.journey.stopped],
    ['possível restrição', item({ number: number({ state: 'RESTRICTED', pauseReason: 'RESTRICTION' }) }), s.status.RESTRICTED.label, s.status.RESTRICTED.hint],
    ['desconectado', item({ sessionStatus: 'DISCONNECTED', number: number({ state: 'DISCONNECTED' }) }), s.status.DISCONNECTED.label, s.status.DISCONNECTED.hint],
  ])('%s fica frio e mantém estado, orientação e progresso', (_, it_, label, text) => {
    row(it_, 'dark');
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('progressbar').closest('[data-moving]')).toHaveAttribute('data-moving', 'false');
    expect(screen.getByTestId('journey-marker').querySelector('svg')).toBeNull();
  });

  it('com orientação própria, o aviso de contagem parada não repete', () => {
    row(item({ number: number({ state: 'RESTRICTED', pauseReason: 'RESTRICTION' }) }));
    expect(screen.queryByText(s.journey.stopped)).toBeNull();
    expect(screen.getByRole('button', { name: s.row.resumeAria('Vendas') })).toBeInTheDocument();
  });

  it('sessão sem número não mostra evolução', () => {
    row(item({ number: null }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText(s.status.OFF.label)).toBeInTheDocument();
  });
});

describe('SlotsSummary', () => {
  const rows = [item(), item({ sessionId: 's2', number: number({ id: 'n2', state: 'PAUSED', pauseReason: 'USER' }) })];

  it.each(MODES)('uma marca por vaga, com legenda em texto, e o resumo da conta (%s)', (mode) => {
    wrap(<SlotsSummary slots={{ used: 2, limit: 5 }} sessions={rows} plan={plan} />, mode);
    const cells = screen.getByRole('img', { name: `${s.slots.title}: ${s.slots.used(2, 5)}` });
    expect([...cells.querySelectorAll('[data-slot]')].map((c) => c.getAttribute('data-slot'))).toEqual(['hot', 'held', 'free', 'free', 'free']);
    for (const legend of [s.slots.legendHot, s.slots.legendHeld, s.slots.legendFree]) expect(screen.getByText(legend)).toBeInTheDocument();
    expect(screen.getByTestId('account-summary')).toHaveTextContent('1 número aquecendo agora.');
    expect(screen.queryByRole('link', { name: s.slots.seePlans })).toBeNull();
  });

  it('plano cheio oferece os planos; acima do limite avisa', () => {
    const { unmount } = wrap(<SlotsSummary slots={{ used: 2, limit: 2 }} sessions={rows} plan={plan} />);
    expect(screen.getByRole('link', { name: s.slots.seePlans })).toBeInTheDocument();
    expect(screen.getByText(`${s.slots.full} ${s.slots.hint}`)).toBeInTheDocument();
    unmount();
    wrap(<SlotsSummary slots={{ used: 3, limit: 2 }} sessions={rows} plan={plan} />);
    expect(screen.getByText(s.slots.over)).toBeInTheDocument();
  });

  it('sem plano: sem marcas nem resumo; plano muito grande: só o texto', () => {
    const { unmount } = wrap(<SlotsSummary slots={{ used: 0, limit: 0 }} />);
    expect(screen.getByText(s.slots.none)).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByTestId('account-summary')).toBeNull();
    unmount();
    wrap(<SlotsSummary slots={{ used: 30, limit: 515 }} sessions={rows} plan={plan} />);
    expect(screen.getByText(s.slots.used(30, 515))).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('WarmerEmptyState', () => {
  it.each(MODES)('convida, mostra os passos e as fases planejadas (%s)', (mode) => {
    wrap(<WarmerEmptyState plan={plan} canManage action={<button type="button">ação</button>} />, mode);
    expect(screen.getByRole('heading', { name: s.empty.title })).toBeInTheDocument();
    for (const step of s.empty.steps) expect(screen.getByText(step)).toBeInTheDocument();
    const planned = within(screen.getByRole('region', { name: s.empty.planTitle }));
    expect(planned.getAllByRole('listitem')).toHaveLength(4);
    expect(planned.getByText('Dias 1 a 3')).toBeInTheDocument();
    expect(planned.getByText(s.journey.maintenanceLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ação' })).toBeInTheDocument();
  });

  it('operador não vê os passos; sem plano válido, sem a legenda', () => {
    wrap(<WarmerEmptyState plan={null} canManage={false} />);
    expect(screen.getByText(s.empty.readOnlyDescription)).toBeInTheDocument();
    expect(screen.queryByText(s.empty.steps[0])).toBeNull();
    expect(screen.queryByRole('region', { name: s.empty.planTitle })).toBeNull();
  });
});
