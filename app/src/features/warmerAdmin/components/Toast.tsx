import { Alert, Snackbar } from '@mui/material';

export interface ToastMessage {
  severity: 'success' | 'warning' | 'error';
  text: string;
}

export function Toast({ message, onClose }: { message: ToastMessage | null; onClose: () => void }) {
  return (
    <Snackbar open={message !== null} autoHideDuration={6000} onClose={onClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      {message ? <Alert severity={message.severity} variant="filled" onClose={onClose}>{message.text}</Alert> : undefined}
    </Snackbar>
  );
}
