import { useState } from 'react';
import { Alert, Snackbar } from '@mui/material';

export interface ToastMessage {
  severity: 'success' | 'warning' | 'error';
  text: string;
}

export function Toast({ message, onClose }: { message: ToastMessage | null; onClose: () => void }) {
  // Fica na tela durante a saída: sem filho, o Snackbar mostraria uma barra vazia.
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);
  return (
    <Snackbar open={message !== null} autoHideDuration={6000} onClose={onClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      {shown ? <Alert severity={shown.severity} variant="filled" onClose={onClose}>{shown.text}</Alert> : undefined}
    </Snackbar>
  );
}
