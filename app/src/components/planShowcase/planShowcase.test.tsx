import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Crown } from 'lucide-react';
import { renderWithTheme } from '@/test/renderWithTheme';
import { BillingPeriodToggle, GuaranteeSeal, ShowcaseHero, ShowcasePlanFrame, ShowcasePrice, planShowcaseStrings as t } from '.';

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
});
