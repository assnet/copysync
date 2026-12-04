import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '@/test/renderWithTheme';
import { PrivacyProvider } from '@/features/privacy';
import { readPersisted, writePersisted } from '@/hooks/usePersistedState';

const svc = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn() }));
vi.mock('@/services/adminWarmer.service', () => ({ adminWarmerService: svc }));

import SettingsTab from './SettingsTab';
import { SETTINGS_DRAFT_KEY } from '../hooks/useEngineSettings';
import { warmerSettingsStrings as s } from '../strings/settings';
import { engineSettings } from '../testFixtures';

const SAVED_AT = '2026-12-03T12:00:00.000Z';
const view = (over = {}) => ({ settings: engineSettings(), defaults: engineSettings(), updatedAt: SAVED_AT, updatedById: 'u1', ...over });
const open = (...groups: (keyof typeof s.groups)[]) =>
  groups.forEach((g) => writePersisted(`warmerAdmin.settings.${g}`, true, { scope: 'browser' }));
const field = (path: keyof typeof s.fields) => screen.findByRole('textbox', { name: s.fields[path].label });
const type = async (user: ReturnType<typeof userEvent.setup>, path: keyof typeof s.fields, text: string) => {
  const input = await field(path);
  await user.clear(input);
  await user.type(input, text);
};
const tab = () => renderWithTheme(<PrivacyProvider><SettingsTab /></PrivacyProvider>);
const review = () => screen.getByRole('button', { name: s.actions.review });

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  svc.getSettings.mockResolvedValue(view());
});

describe('SettingsTab', () => {
  it('ligar o motor avisa, repete o aviso na revisão e grava com a versão lida', async () => {
    const on = engineSettings({ enabled: true });
    svc.updateSettings.mockResolvedValue(view({ settings: on }));
    const user = userEvent.setup();
    tab();
    await user.click(await screen.findByRole('checkbox', { name: s.fields.enabled.label }));
    expect(screen.getByText(s.engine.willTurnOn)).toBeInTheDocument();
    await user.click(review());
    const dialog = within(screen.getByRole('dialog', { name: s.confirm.title }));
    expect(dialog.getByText(s.engine.willTurnOn)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: s.confirm.saveOn }));
    expect(svc.updateSettings).toHaveBeenCalledWith({ settings: on, expectedUpdatedAt: SAVED_AT });
    expect(await screen.findByText(s.saved)).toBeInTheDocument();
    expect(readPersisted(SETTINGS_DRAFT_KEY, { version: 1 })).toBeUndefined();
  });

  it('valor fora da faixa marca o campo e trava a revisão; o rascunho sobrevive ao reload', async () => {
    open('protection');
    const user = userEvent.setup();
    const first = tab();
    await type(user, 'breaker.consecutiveFailures', '99');
    expect(screen.getByText(s.errors.integer(1, 50))).toBeInTheDocument();
    expect(review()).toBeDisabled();
    first.unmount();
    tab();
    expect(await field('breaker.consecutiveFailures')).toHaveValue('99');
  });

  it('a revisão mostra o antes e o depois em linguagem de gente', async () => {
    open('protection');
    const user = userEvent.setup();
    tab();
    await type(user, 'breaker.openMinutes', '90');
    await user.click(review());
    const list = within(screen.getByRole('list', { name: s.confirm.title }));
    expect(list.getByText(s.fields['breaker.openMinutes'].label)).toBeInTheDocument();
    expect(list.getByText('6 h')).toBeInTheDocument();
    expect(list.getByText('1 h 30 min')).toBeInTheDocument();
  });

  it('recusa do servidor abre o grupo fechado e marca o campo', async () => {
    open('limits');
    svc.updateSettings.mockRejectedValue({ status: 400, code: 'WARMER_SETTINGS_INVALID', field: 'phases.1.untilDay' });
    const user = userEvent.setup();
    tab();
    await type(user, 'retentionDays', '60');
    await user.click(review());
    await user.click(screen.getByRole('button', { name: s.confirm.save }));
    expect(await screen.findByText(s.errors.invalid)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(s.groups.phases.title) })).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText(s.errors.rejected)).toBeInTheDocument();
  });

  it('409 relê as configurações e descarta o rascunho', async () => {
    open('limits');
    svc.updateSettings.mockRejectedValue({ status: 409, code: 'WARMER_SETTINGS_CONFLICT' });
    const user = userEvent.setup();
    tab();
    await type(user, 'retentionDays', '60');
    svc.getSettings.mockResolvedValue(view({ settings: engineSettings({ retentionDays: 45 }) }));
    await user.click(review());
    await user.click(screen.getByRole('button', { name: s.confirm.save }));
    expect(await screen.findByText(s.errors.conflict)).toBeInTheDocument();
    await waitFor(async () => expect(await field('retentionDays')).toHaveValue('45'));
  });

  it('restaurar padrão muda só o formulário e não mexe na chave do motor', async () => {
    svc.getSettings.mockResolvedValue(view({ settings: engineSettings({ enabled: true, retentionDays: 60 }) }));
    open('limits');
    const user = userEvent.setup();
    tab();
    expect(await field('retentionDays')).toHaveValue('60');
    await user.click(screen.getByRole('button', { name: s.actions.defaults }));
    await user.click(screen.getByRole('button', { name: s.defaultsDialog.confirm }));
    expect(await field('retentionDays')).toHaveValue('30');
    expect(screen.getByRole('checkbox', { name: s.fields.enabled.label })).toBeChecked();
    expect(svc.updateSettings).not.toHaveBeenCalled();
  });

  it('e-mails borram pela flag própria, no campo e na revisão', async () => {
    window.localStorage.setItem('privacy.blur', JSON.stringify(['warmerAdmin.platformEmails']));
    open('notifications');
    const user = userEvent.setup();
    tab();
    await user.type(await screen.findByRole('combobox', { name: s.fields['notifications.platformEmails'].label }), 'Dono@Loja.com{Enter}');
    expect((await screen.findByText('dono@loja.com')).closest('[data-blurred]')).not.toBeNull();
    await user.click(review());
    const dialog = within(screen.getByRole('dialog', { name: s.confirm.title }));
    expect(dialog.getByText('dono@loja.com')).toHaveAttribute('data-blurred');
  });
});
