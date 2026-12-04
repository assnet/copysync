import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTheme } from '@/test/renderWithTheme';
import { readPersisted } from '@/hooks/usePersistedState';

const svc = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn() }));
vi.mock('@/services/saverAdmin.service', () => ({ saverAdminService: svc }));

import SettingsTab from './SettingsTab';
import { SAVER_SETTINGS_DRAFT_KEY } from '../hooks/useSaverEngineSettings';
import { PLAN_ENTITLEMENTS_PATH } from '../paths';
import { saverSettingsStrings as s } from '../strings/settings';
import { engineSettings, settingsView } from '../testFixtures';

const SAVED_AT = '2026-12-03T12:00:00.000Z';
const tab = () => renderWithTheme(<MemoryRouter><SettingsTab /></MemoryRouter>);
const field = (key: keyof typeof s.fields) => screen.findByRole('textbox', { name: s.fields[key].label });
const type = async (user: ReturnType<typeof userEvent.setup>, key: keyof typeof s.fields, text: string) => {
  const input = await field(key);
  await user.clear(input);
  await user.type(input, text);
};
const review = () => screen.getByRole('button', { name: s.actions.review });

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.clearAllMocks();
  svc.getSettings.mockResolvedValue(settingsView());
});

describe('SettingsTab do Saver', () => {
  it('pausar as extrações avisa, repete o aviso na revisão e grava com a versão lida', async () => {
    const paused = engineSettings({ extractionPaused: true });
    svc.updateSettings.mockResolvedValue(settingsView({ settings: paused }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('checkbox', { name: s.fields.extractionPaused.label }));
    expect(screen.getByText(s.pause.willPause)).toBeInTheDocument();
    await user.click(review());
    const dialog = within(screen.getByRole('dialog', { name: s.confirm.title }));
    expect(dialog.getByText(s.pause.willPause)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: s.confirm.savePause }));
    expect(svc.updateSettings).toHaveBeenCalledWith({ settings: paused, expectedUpdatedAt: SAVED_AT });
    expect(await screen.findByText(s.saved)).toBeInTheDocument();
    expect(readPersisted(SAVER_SETTINGS_DRAFT_KEY, { version: 1 })).toBeUndefined();
  });

  it('valor fora da faixa do servidor marca o campo e trava a revisão; o rascunho sobrevive ao reload', async () => {
    const user = userEvent.setup();
    const first = tab();
    await type(user, 'maxAttempts', '99');
    expect(screen.getByText(s.errors.integer(1, 10))).toBeInTheDocument();
    expect(review()).toBeDisabled();
    first.unmount();
    tab();
    expect(await field('maxAttempts')).toHaveValue('99');
  });

  it('a revisão mostra o antes e o depois em texto', async () => {
    const user = userEvent.setup();
    tab();
    await type(user, 'pauseMinutes', '90');
    await user.click(review());
    const item = within(screen.getByRole('list', { name: s.confirm.title })).getByRole('listitem');
    expect(item).toHaveTextContent(s.fields.pauseMinutes.label);
    expect(item).toHaveTextContent('15 min');
    expect(item).toHaveTextContent('1 h 30 min');
  });

  it('409: recarrega o que está gravado, descarta o rascunho e avisa', async () => {
    svc.updateSettings.mockRejectedValue({ status: 409, code: 'SAVER_SETTINGS_CONFLICT' });
    const user = userEvent.setup();
    tab();
    await type(user, 'pauseMinutes', '20');
    svc.getSettings.mockResolvedValue(settingsView({ settings: engineSettings({ pauseMinutes: 45 }), updatedAt: '2026-12-04T09:00:00.000Z' }));
    await user.click(review());
    await user.click(within(screen.getByRole('dialog', { name: s.confirm.title })).getByRole('button', { name: s.confirm.save }));
    expect(await screen.findByText(s.errors.conflict)).toBeInTheDocument();
    expect(await field('pauseMinutes')).toHaveValue('45');
    expect(readPersisted(SAVER_SETTINGS_DRAFT_KEY, { version: 1 })).toBeUndefined();
  });

  it('400 com `meta.field` marca o campo recusado e mantém o rascunho', async () => {
    svc.updateSettings.mockRejectedValue({ status: 400, code: 'SAVER_SETTINGS_INVALID', field: 'backoffBaseSeconds' });
    const user = userEvent.setup();
    tab();
    await type(user, 'backoffBaseSeconds', '60');
    await user.click(review());
    await user.click(within(screen.getByRole('dialog', { name: s.confirm.title })).getByRole('button', { name: s.confirm.save }));
    expect(await screen.findByText(s.errors.rejected)).toBeInTheDocument();
    expect(await field('backoffBaseSeconds')).toHaveValue('60');
    expect(review()).toBeDisabled();
  });

  it('restaurar padrão volta os valores de fábrica sem mexer na pausa, e o cartão da audiência leva a Recursos por plano', async () => {
    svc.getSettings.mockResolvedValue(settingsView({ settings: engineSettings({ extractionPaused: true, maxAttempts: 7 }) }));
    const user = userEvent.setup();
    tab();
    expect(await field('maxAttempts')).toHaveValue('7');
    await user.click(screen.getByRole('button', { name: s.actions.defaults }));
    await user.click(screen.getByRole('button', { name: s.defaultsDialog.confirm }));
    expect(await field('maxAttempts')).toHaveValue('3');
    expect(screen.getByRole('checkbox', { name: s.fields.extractionPaused.label })).toBeChecked();
    expect(screen.getByRole('link', { name: s.audience.link })).toHaveAttribute('href', PLAN_ENTITLEMENTS_PATH);
  });
});
