import type { ReactNode } from 'react';
import { Box, Drawer, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { X } from 'lucide-react';
import { AppIcon } from '@/components';
import { warmerSharedStrings } from '../strings/shared';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Ao lado do fechar. */
  action?: ReactNode;
  children: ReactNode;
}

/** Detalhe lateral; ocupa a tela inteira no celular. */
export function WarmerDrawer({ open, title, onClose, action, children }: Props) {
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ role: 'dialog', 'aria-modal': true, 'aria-label': title, sx: { width: { xs: '100%', sm: 480 }, backgroundImage: 'none' } }}
    >
      <Stack
        direction="row"
        alignItems="center"
        gap={1}
        sx={{ position: 'sticky', top: 0, zIndex: 1, px: 2.5, py: 1.5, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}
      >
        <Typography variant="subtitle1" component="h2" sx={{ flex: 1, minWidth: 0 }}>{title}</Typography>
        {action}
        <Tooltip title={warmerSharedStrings.close} arrow>
          <IconButton onClick={onClose} aria-label={warmerSharedStrings.close} sx={{ width: 44, height: 44 }}>
            <AppIcon icon={X} size="md" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Box sx={{ p: 2.5 }}>{children}</Box>
    </Drawer>
  );
}
