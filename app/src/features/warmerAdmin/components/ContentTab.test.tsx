import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '@/test/renderWithTheme';

const svc = vi.hoisted(() => ({
  listScripts: vi.fn(), createScript: vi.fn(), updateScript: vi.fn(), listMedia: vi.fn(), createMedia: vi.fn(), setMediaEnabled: vi.fn(), getSettings: vi.fn(),
}));
const uploadInParts = vi.hoisted(() => vi.fn());
const tenant = vi.hoisted(() => ({ activeTenantId: 't1' as string | null }));
vi.mock('@/services/adminWarmer.service', () => ({ adminWarmerService: svc }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => tenant }));
vi.mock('@/features/chat/media/chunkedUpload', async (original) => ({ ...(await original<object>()), uploadInParts }));

import ContentTab from './ContentTab';
import { toTurns, toVersions } from '../contentRules';
import { warmerContentStrings as s } from '../strings/content';
import { engineSettings } from '../testFixtures';
import type { WarmerMediaAsset, WarmerScript } from '../types';

const script = (over: Partial<WarmerScript> = {}): WarmerScript => ({
  id: 'r1', title: 'Combinando almoço', turns: [['Oi!', 'E aí'], ['Oi, tudo bem?', 'Opa']], enabled: true, updatedById: null,
  updatedAt: '2026-12-03T12:00:00.000Z', ...over,
});
const asset = (over: Partial<WarmerMediaAsset> = {}): WarmerMediaAsset => ({
  id: 'a1', kind: 'IMAGE', url: 'https://cdn.example/a1.jpg', mimeType: 'image/jpeg', sizeBytes: 102_400, enabled: true,
  createdAt: '2026-12-03T12:00:00.000Z', ...over,
});
const turnField = (i: number) => screen.getByRole('textbox', { name: s.editor.turn(i + 1, i % 2 === 0 ? s.sides.left : s.sides.right) });
const save = () => screen.getByRole('button', { name: s.editor.save });

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  tenant.activeTenantId = 't1';
  svc.listScripts.mockResolvedValue([script()]);
  svc.listMedia.mockResolvedValue([asset()]);
  svc.getSettings.mockResolvedValue({ settings: engineSettings(), defaults: engineSettings(), updatedAt: null, updatedById: null });
});

describe('roteiros', () => {
  it('edita uma versão sem mexer na outra e grava no formato da API', async () => {
    svc.updateScript.mockImplementation((id: string, input: object) => Promise.resolve({ ...script(), id, ...input }));
    const user = userEvent.setup();
    renderWithTheme(<ContentTab />);
    await user.click(await screen.findByRole('button', { name: s.scripts.edit }));
    await user.click(screen.getByRole('button', { name: s.versions.name(2) }));
    await user.clear(turnField(1));
    await user.type(turnField(1), 'Beleza?');
    expect(within(screen.getByRole('list', { name: s.editor.preview })).getByText('Beleza?')).toBeInTheDocument();
    await user.click(save());
    expect(svc.updateScript).toHaveBeenCalledWith('r1', {
      title: 'Combinando almoço', turns: [['Oi!', 'E aí'], ['Oi, tudo bem?', 'Beleza?']], enabled: true,
    });
    expect(await screen.findByText(s.scripts.saved)).toBeInTheDocument();
    expect(screen.queryByText(s.editor.editTitle)).not.toBeInTheDocument();
  });

  it('texto recusado pela API abre a versão certa e marca a fala', async () => {
    svc.updateScript.mockRejectedValue({ status: 400, code: 'VALIDATION_ERROR', field: 'turns.1.1', meta: { field: 'turns.1.1', reason: 'LINK', maxChars: 220 } });
    const user = userEvent.setup();
    renderWithTheme(<ContentTab />);
    await user.click(await screen.findByRole('button', { name: s.scripts.edit }));
    await user.type(turnField(0), ' Bom dia');
    await user.click(save());
    expect(await screen.findByText(s.textIssues.LINK(null))).toBeInTheDocument();
    expect(turnField(1)).toHaveValue('Opa');
    expect(turnField(1)).toBeInvalid();
  });

  it('fala vazia não chega na API; o rascunho volta depois do reload e fechar pede confirmação', async () => {
    const user = userEvent.setup();
    const first = renderWithTheme(<ContentTab />);
    await user.click(await screen.findByRole('button', { name: s.scripts.add }));
    await user.type(screen.getByRole('textbox', { name: s.editor.title }), 'Novo');
    await user.click(save());
    expect(screen.getAllByText(s.textIssues.EMPTY(null))).toHaveLength(4);
    expect(svc.createScript).not.toHaveBeenCalled();
    first.unmount();
    renderWithTheme(<ContentTab />);
    expect(await screen.findByRole('textbox', { name: s.editor.title })).toHaveValue('Novo');
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: s.editor.discard }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: s.editor.title })).not.toBeInTheDocument());
  });

  it('desliga pela lista e avisa quando nenhum sobra', async () => {
    svc.updateScript.mockResolvedValue(script({ enabled: false }));
    const user = userEvent.setup();
    renderWithTheme(<ContentTab />);
    await user.click(await screen.findByRole('checkbox', { name: s.scripts.toggle('Combinando almoço') }));
    expect(svc.updateScript).toHaveBeenCalledWith('r1', { enabled: false });
    expect(await screen.findByText(s.scripts.noneEnabled)).toBeInTheDocument();
  });

  it('turno com menos variantes repete em ciclo e volta igual', () => {
    const versions = toVersions([['a', 'b'], ['c']]);
    expect(versions).toEqual([['a', 'c'], ['b', 'c']]);
    expect(toTurns(versions)).toEqual([['a', 'b'], ['c', 'c']]);
  });
});

describe('acervo de mídia', () => {
  const send = async (file: File) => {
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(screen.getByTestId('warmer-media-input'), file);
  };

  it('envia em partes, registra e mostra no acervo', async () => {
    uploadInParts.mockResolvedValue({ uploadId: 'u1' });
    svc.createMedia.mockResolvedValue(asset({ id: 'a2', kind: 'VOICE' }));
    const user = userEvent.setup();
    renderWithTheme(<ContentTab />);
    await user.click(await screen.findByRole('button', { name: s.media.kinds.VOICE.label }));
    await send(new File(['x'], 'oi.ogg', { type: 'audio/ogg' }));
    expect(await screen.findByText(s.media.added)).toBeInTheDocument();
    expect(uploadInParts).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'document', fileName: 'oi.ogg' }));
    expect(svc.createMedia).toHaveBeenCalledWith({ uploadId: 'u1', kind: 'VOICE' });
    expect(within(screen.getByRole('list', { name: s.media.title })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('tipo e tamanho errados nem sobem; recusa da API é explicada', async () => {
    renderWithTheme(<ContentTab />);
    expect(await screen.findByText(new RegExp(s.media.maxSize('300 KB')))).toBeInTheDocument();
    await send(new File(['x'], 'nota.pdf'));
    expect(await screen.findByText(s.media.kinds.IMAGE.wrongType)).toBeInTheDocument();
    await send(new File([new Uint8Array(307_201)], 'grande.png'));
    expect(await screen.findByText(s.media.errors.tooLarge('300 KB'))).toBeInTheDocument();
    expect(uploadInParts).not.toHaveBeenCalled();
    uploadInParts.mockResolvedValue({ uploadId: 'u1' });
    svc.createMedia.mockRejectedValue({ status: 404, code: 'UPLOAD_NOT_FOUND' });
    await send(new File(['x'], 'ok.png'));
    expect(await screen.findByText(s.media.errors.uploadLost)).toBeInTheDocument();
  });

  it('sem conta ativa o envio fica travado e diz por quê', async () => {
    tenant.activeTenantId = null;
    renderWithTheme(<ContentTab />);
    expect(await screen.findByText(s.media.noTenant)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s.media.choose })).toBeDisabled();
  });
});
