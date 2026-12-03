import type { TypographyProps } from '@mui/material';
import { OverflowTooltipText } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { formatInternationalPhone } from '@/features/sessions/utils';

interface Props {
  typographyProps?: Omit<TypographyProps, 'noWrap' | 'ref' | 'children'>;
  /** Desligue dentro de botão ou área clicável. */
  focusable?: boolean;
}

/** Nome da conta em uma linha, borrado por `warmerAdmin.tenantName`. */
export function WarmerTenantName({ name, ...rest }: Props & { name: string }) {
  const blurred = useBlur('warmerAdmin.tenantName');
  return (
    <OverflowTooltipText text={name} disabled={blurred} {...rest}>
      <Blurred when={blurred} inline>{name}</Blurred>
    </OverflowTooltipText>
  );
}

/** Telefone formatado em uma linha, borrado por `warmerAdmin.phone`. */
export function WarmerPhone({ phone, ...rest }: Props & { phone: string }) {
  const blurred = useBlur('warmerAdmin.phone');
  const text = formatInternationalPhone(phone);
  return (
    <OverflowTooltipText text={text} disabled={blurred} {...rest}>
      <Blurred when={blurred} inline>{text}</Blurred>
    </OverflowTooltipText>
  );
}
