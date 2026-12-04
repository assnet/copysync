import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PrivacyProvider, readStoredFlags, useBlur, usePrivacy } from './PrivacyContext';
import { Blurred } from './components/Blurred';
import { ALL_PRIVACY_FLAGS, PRIVACY_SCREENS, isPrivacyFlag } from './privacyFlags';

const wrapper = ({ children }: { children: ReactNode }) => <PrivacyProvider>{children}</PrivacyProvider>;

beforeEach(() => localStorage.clear());

describe('PrivacyProvider', () => {
  it('liga/desliga flag, tela inteira e tudo; persiste no navegador', () => {
    const { result } = renderHook(() => usePrivacy(), { wrapper });
    expect(result.current.active).toBe(false);

    act(() => result.current.setFlag('offers.groupNames', true));
    expect(result.current.isBlurred('offers.groupNames')).toBe(true);
    expect(result.current.active).toBe(true);
    expect([...readStoredFlags()]).toEqual(['offers.groupNames']);

    act(() => result.current.setScreen('offers', true));
    expect(result.current.flags.size).toBe(PRIVACY_SCREENS.find((s) => s.id === 'offers')!.flags.length);

    act(() => result.current.setAll(false));
    expect(result.current.active).toBe(false);
    expect(readStoredFlags().size).toBe(0);
  });

  it('ignora lixo salvo no navegador', () => {
    localStorage.setItem('privacy.blur', JSON.stringify(['offers.groupNames', 'invalida', 42]));
    expect([...readStoredFlags()]).toEqual(['offers.groupNames']);
    localStorage.setItem('privacy.blur', '{not json');
    expect(readStoredFlags().size).toBe(0);
  });

  it('Página de Ofertas tem uma flag por tipo de dado', () => {
    const screen = PRIVACY_SCREENS.find((s) => s.id === 'storefront')!;
    expect(screen.flags.map((f) => f.id)).toEqual([
      'storefront.name', 'storefront.photo', 'storefront.cover',
      'storefront.subdomain', 'storefront.offerTitle', 'storefront.offerImage',
    ]);
  });

  it('Story de Oferta tem uma flag por tipo de dado', () => {
    const screen = PRIVACY_SCREENS.find((s) => s.id === 'offerStory')!;
    expect(screen.flags.map((f) => f.id)).toEqual(['offerStory.art', 'offerStory.link']);
  });

  it('tela offerHunter: sessão, grupos (nome e foto) e produtos (imagem e texto)', () => {
    const screen = PRIVACY_SCREENS.find((s) => s.id === 'offerHunter')!;
    expect(screen.flags.map((f) => f.id)).toEqual([
      'offerHunter.sessionName', 'offerHunter.groupNames', 'offerHunter.groupAvatars',
      'offerHunter.productImages', 'offerHunter.productText',
    ]);
  });

  it('Saver: grupos e equipe no tenant; base da plataforma com nome, telefone/LID e conta', () => {
    expect(PRIVACY_SCREENS.find((s) => s.id === 'saver')!.flags.map((f) => f.id)).toEqual(['saver.groupNames', 'saver.teamNames']);
    expect(PRIVACY_SCREENS.find((s) => s.id === 'saverAdmin')!.flags.map((f) => f.id)).toEqual([
      'saverAdmin.contactNames', 'saverAdmin.contactPhones', 'saverAdmin.tenantNames',
    ]);
  });

  it('Aquecedor: sessão no tenant; conta, número, texto das mensagens, e-mails e usuário no super admin', () => {
    expect(PRIVACY_SCREENS.find((s) => s.id === 'warmer')!.flags.map((f) => f.id)).toEqual(['warmer.sessionName', 'warmer.phone']);
    expect(PRIVACY_SCREENS.find((s) => s.id === 'warmerAdmin')!.flags.map((f) => f.id)).toEqual([
      'warmerAdmin.tenantName', 'warmerAdmin.phone', 'warmerAdmin.messageText', 'warmerAdmin.platformEmails',
      'warmerAdmin.userName',
    ]);
  });

  it('Grupos de disparo tem uma flag por tipo de dado, todas registradas', () => {
    const screen = PRIVACY_SCREENS.find((s) => s.id === 'broadcastGroups')!;
    const ids = ['broadcastGroups.groupNames', 'broadcastGroups.groupAvatars', 'broadcastGroups.sessionName'];
    expect(screen.flags.map((f) => f.id)).toEqual(ids);
    for (const id of ids) {
      expect(ALL_PRIVACY_FLAGS).toContain(id);
      expect(isPrivacyFlag(id)).toBe(true);
    }
  });

  it('useBlur fora do provider devolve false (prévias e testes não quebram)', () => {
    const { result } = renderHook(() => useBlur('offers.groupNames'));
    expect(result.current).toBe(false);
  });
});

describe('Blurred', () => {
  it('desligado devolve o filho puro; ligado envolve com desfoque e sem seleção', () => {
    const { rerender } = render(<Blurred when={false}><span>Grupo X</span></Blurred>);
    expect(screen.getByText('Grupo X').closest('[data-blurred]')).toBeNull();
    rerender(<Blurred when><span>Grupo X</span></Blurred>);
    const wrap = screen.getByText('Grupo X').closest('[data-blurred]') as HTMLElement;
    expect(wrap).not.toBeNull();
    expect(getComputedStyle(wrap).filter).toContain('blur');
  });
});
