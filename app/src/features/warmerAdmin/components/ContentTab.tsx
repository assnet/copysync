import { useState } from 'react';
import { Stack } from '@mui/material';
import { MediaSection } from './MediaSection';
import { ScriptsSection } from './ScriptsSection';
import { Toast, type ToastMessage } from './Toast';

/** O que os números falam: roteiros e acervo de mídia da plataforma. */
export default function ContentTab() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  return (
    <Stack gap={3} sx={{ minWidth: 0 }}>
      <ScriptsSection onToast={setToast} />
      <MediaSection onToast={setToast} />
      <Toast message={toast} onClose={() => setToast(null)} />
    </Stack>
  );
}
