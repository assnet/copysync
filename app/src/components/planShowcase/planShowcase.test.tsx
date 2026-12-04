import { describe, expect, it, vi } from 'vitest';
import { renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Crown } from 'lucide-react';
import { renderWithTheme } from '@/test/renderWithTheme';
import { resetShowcaseLimitsCache, useShowcaseLimits } from './useShowcaseLimits';
import { BillingPeriodToggle, GuaranteeCard, GuaranteeSeal, ShowcaseFaq, ShowcaseFeature, ShowcaseHero, ShowcaseHighlights, ShowcaseNotice, ShowcasePlanFrame, ShowcasePrice, ShowcaseSteps, planShowcaseStrings as t } from '.';

const MODES = ['light', 'dark'] as const;

describe('kit das vitrines de planos', () => {
  it.each(MODES)('seletor de período: marca o atual, mostra o selo e avisa a troca (%s)', async (mode) => {
    const onChange = vi.fn();
    renderWithTheme(<BillingPeriodToggle period="annual" onPeriodChange={onChange} discountLabel="até −33%" gradient="linear-gradient(red, blue)" />, mode);
    expect(screen.getByRole('group', { name: t.period.groupLabel })).toBeInTheDocument();
    const annual = screen.getByRole('button', { name: /Anual/ });
    expect(annual).toHaveAttribute('aria-pressed', 'true');
    expect(annual).toHaveTextContent('até −33%');
    await userEvent.click(screen.getByRole('button', { name: t.period.monthly }));
    expect(onChange).toHaveBeenCalledWith('monthly');
    // Clicar no já selecionado não desmarca o período
    await userEvent.click(annual);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each(MODES)('dois selos na mesma página não dividem ids de gradiente (%s)', (mode) => {
    const { container } = renderWithTheme(<><GuaranteeSeal /><GuaranteeSeal size={90} /></>, mode);
    expect(screen.getAllByRole('img', { name: t.guarantee.aria })).toHaveLength(2);
    const ids = Array.from(container.querySelectorAll('[id]'), (el) => el.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    for (const svg of container.querySelectorAll('svg')) {
      const own = new Set(Array.from(svg.querySelectorAll('[id]'), (el) => el.id));
      const used = Array.from(svg.querySelectorAll('[fill^="url(#"]'), (el) => el.getAttribute('fill')!.slice(5, -1));
      expect(used.length).toBeGreaterThan(0);
      for (const id of used) expect(own.has(id)).toBe(true);
    }
  });

  it.each(MODES)('herói mostra selo, sobretítulo, título, frase e o conteúdo do produto (%s)', (mode) => {
    renderWithTheme(
      <ShowcaseHero icon={Crown} eyebrow="Sobretítulo" title="Título" lead="Frase de valor" tint={{ main: '#ff0000', accent: '#00ff00' }} iconGradient="linear-gradient(red, blue)">
        <p>conteúdo</p>
      </ShowcaseHero>,
      mode,
    );
    expect(screen.getByRole('heading', { name: 'Título' })).toBeInTheDocument();
    expect(screen.getByText('Sobretítulo')).toBeInTheDocument();
    expect(screen.getByText('Frase de valor')).toBeInTheDocument();
    expect(screen.getByText('conteúdo')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: t.guarantee.aria, hidden: true })).toBeInTheDocument();
  });

  it.each(MODES)('preço: riscado e economia só quando informados; cobrança segue o período (%s)', (mode) => {
    const { unmount } = renderWithTheme(<ShowcasePrice price="R$ 19,90" annual savings="economize R$ 10/mês" />, mode);
    expect(screen.getByText('R$ 19,90')).toBeInTheDocument();
    expect(screen.getByText(t.card.billedAnnually)).toBeInTheDocument();
    expect(screen.getByText('economize R$ 10/mês')).toBeInTheDocument();
    expect(screen.queryByText(/^de /)).toBeNull();
    unmount();
    renderWithTheme(<ShowcasePrice price="R$ 97" annual={false} strike="de R$ 127" />, mode);
    expect(screen.getByText(t.card.billedMonthly)).toBeInTheDocument();
    expect(screen.getByText('de R$ 127')).toBeInTheDocument();
    expect(screen.queryByText(/^economize/)).toBeNull();
  });

  it.each(MODES)('moldura: selo nos dois formatos e atributos de dados repassados (%s)', (mode) => {
    const { container, unmount } = renderWithTheme(
      <ShowcasePlanFrame highlighted gradient="linear-gradient(red, blue)" accent="#ff0000" badge="Mais escolhido" data-plan="PRO"><p>corpo</p></ShowcasePlanFrame>,
      mode,
    );
    expect(screen.getByText('Mais escolhido')).toBeInTheDocument();
    expect(container.querySelector('[data-plan="PRO"]')).toHaveTextContent('corpo');
    unmount();
    const plain = renderWithTheme(
      <ShowcasePlanFrame highlighted={false} gradient="linear-gradient(red, blue)" accent="#ff0000" data-plan="LITE"><p>corpo</p></ShowcasePlanFrame>,
      mode,
    );
    expect(plain.container.querySelector('[data-plan="LITE"]')).toHaveTextContent('corpo');
    expect(screen.queryByText('Mais escolhido')).toBeNull();
  });

  it.each(MODES)('cartão da garantia e aviso: título ligado à seção e linhas sempre visíveis (%s)', (mode) => {
    renderWithTheme(<><GuaranteeCard id="g" /><ShowcaseNotice id="n" title="Antes de assinar" rows={[{ icon: Crown, text: 'ressalva um' }, { icon: Crown, text: 'ressalva dois' }]} /></>, mode);
    expect(screen.getByRole('region', { name: t.guarantee.title })).toHaveTextContent(t.guarantee.body);
    const notice = screen.getByRole('region', { name: 'Antes de assinar' });
    expect(notice.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('ressalva dois')).toBeVisible();
  });

  it.each(MODES)('diferenciais e passos: um item por entrada, passo com nome acessível padrão ou informado (%s)', (mode) => {
    const { unmount } = renderWithTheme(
      <>
        <ShowcaseHighlights id="h" title="Diferenciais" items={[{ icon: Crown, title: 'Um', body: 'corpo um' }, { icon: Crown, title: 'Dois', body: 'corpo dois' }]} iconColor="#000" iconBackground="#eee" />
        <ShowcaseSteps id="s" title="Como funciona" items={[{ title: 'A', body: 'a' }, { title: 'B', body: 'b' }, { title: 'C', body: 'c' }]} colors={['#111', '#222']} />
      </>,
      mode,
    );
    expect(screen.getByRole('region', { name: 'Diferenciais' }).querySelectorAll('li')).toHaveLength(2);
    expect(screen.getAllByRole('img', { name: /^Passo \d$/ }).map((el) => el.textContent)).toEqual(['1', '2', '3']);
    unmount();
    renderWithTheme(<ShowcaseSteps id="s" title="Como funciona" items={[{ title: 'A', body: 'a' }]} colors={['#111']} stepLabel={(n) => `Etapa ${n}`} />, mode);
    expect(screen.getByRole('img', { name: 'Etapa 1' })).toBeInTheDocument();
  });

  it.each(MODES)('perguntas: abre a pedida, avisa a troca e o fechamento, ids pelo prefixo (%s)', async (mode) => {
    const onOpenChange = vi.fn();
    const items = [{ id: 'a', question: 'Pergunta A?', answer: 'Resposta A' }, { id: 'b', question: 'Pergunta B?', answer: 'Resposta B' }];
    renderWithTheme(<ShowcaseFaq id="faq" title="Perguntas" items={items} openId="a" onOpenChange={onOpenChange} accent="#000" />, mode);
    const a = screen.getByRole('button', { name: 'Pergunta A?' });
    expect(a).toHaveAttribute('aria-expanded', 'true');
    expect(a).toHaveAttribute('id', 'faq-a');
    expect(a).toHaveAttribute('aria-controls', 'faq-a-content');
    await userEvent.click(screen.getByRole('button', { name: 'Pergunta B?' }));
    expect(onOpenChange).toHaveBeenLastCalledWith('b');
    await userEvent.click(a);
    expect(onOpenChange).toHaveBeenLastCalledWith(null);
  });

  it.each(MODES)('linha de recurso: explicação só quando informada, alcançável por teclado (%s)', async (mode) => {
    renderWithTheme(<ul><ShowcaseFeature color="#000" label="Sem dica" /><ShowcaseFeature color="#000" label="Com dica" hint="Explicação" /></ul>, mode);
    const hints = screen.getAllByRole('img');
    expect(hints).toHaveLength(1);
    expect(hints[0]).toHaveAttribute('tabindex', '0');
    await userEvent.hover(hints[0]!);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Explicação');
  });
});

describe('useShowcaseLimits (limites gravados dos planos)', () => {
  it('sem valor enquanto carrega; depois, o que a API devolveu', async () => {
    resetShowcaseLimitsCache();
    const load = vi.fn(async () => [{ planSlug: 'X', numbers: 8 }]);
    const { result } = renderHook(() => useShowcaseLimits('a:u1:t1', load));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toEqual([{ planSlug: 'X', numbers: 8 }]));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('leitura que falha fica sem valor (a vitrine segue com o catálogo) e não lança', async () => {
    resetShowcaseLimitsCache();
    const load = vi.fn(async () => { throw new Error('offline'); });
    const { result } = renderHook(() => useShowcaseLimits('a:u1:t1', load));
    await waitFor(() => expect(load).toHaveBeenCalled());
    await Promise.resolve();
    expect(result.current).toBeNull();
  });

  it('voltar à vitrine abre com a última leitura boa e relê; falha na releitura mantém a última boa', async () => {
    resetShowcaseLimitsCache();
    const first = renderHook(() => useShowcaseLimits('a:u1:t1', async () => 8));
    await waitFor(() => expect(first.result.current).toBe(8));
    first.unmount();
    const again = renderHook(() => useShowcaseLimits('a:u1:t1', async () => 9));
    expect(again.result.current).toBe(8);
    await waitFor(() => expect(again.result.current).toBe(9));
    again.unmount();
    const failing = renderHook(() => useShowcaseLimits('a:u1:t1', async () => { throw new Error('x'); }));
    await Promise.resolve();
    expect(failing.result.current).toBe(9);
  });

  it('a leitura é de quem pediu: outra conta ou outro usuário não herda, e sem chave nada é lido', async () => {
    resetShowcaseLimitsCache();
    const load = vi.fn(async () => 8);
    const { result, rerender } = renderHook(({ k }: { k: string | null }) => useShowcaseLimits(k, load), { initialProps: { k: 'a:u1:t1' as string | null } });
    await waitFor(() => expect(result.current).toBe(8));
    load.mockImplementation(() => new Promise<number>(() => undefined));
    rerender({ k: 'a:u1:t2' });
    expect(result.current).toBeNull();
    rerender({ k: null });
    expect(result.current).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
