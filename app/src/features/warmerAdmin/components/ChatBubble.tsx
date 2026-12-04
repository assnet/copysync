import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';

interface Props {
  /** Quem começou fica à esquerda; quem responde, à direita. */
  side: 'left' | 'right';
  children: ReactNode;
  /** Abaixo do balão, alinhado com ele (horários, erro). */
  footer?: ReactNode;
  /** Ainda não enviada: contorno tracejado, sem preenchimento. */
  pending?: boolean;
  failed?: boolean;
}

/** Balão de conversa em item de lista (`<ol>` do lado de fora). */
export function ChatBubble({ side, children, footer, pending = false, failed = false }: Props) {
  const right = side === 'right';
  return (
    <Box component="li" sx={{ display: 'flex', flexDirection: 'column', alignItems: right ? 'flex-end' : 'flex-start', minWidth: 0 }}>
      <Box
        sx={(theme) => ({
          maxWidth: '88%', minWidth: 72, px: 1.5, py: 1, overflowWrap: 'anywhere',
          borderRadius: right ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
          border: pending ? '1px dashed' : '1px solid',
          borderColor: failed ? 'error.main' : pending ? 'divider' : 'transparent',
          bgcolor: pending
            ? 'transparent'
            : right ? alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.28 : 0.14) : 'action.hover',
          color: pending ? 'text.secondary' : 'text.primary',
        })}
      >
        {children}
      </Box>
      {footer && <Box sx={{ maxWidth: '88%', mt: 0.5, textAlign: right ? 'right' : 'left' }}>{footer}</Box>}
    </Box>
  );
}
