import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Alert, Box, Button, Card, FormControlLabel, FormHelperText, LinearProgress, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { Image, ImagePlus, Mic, Sticker, Upload, type LucideIcon } from 'lucide-react';
import { AppIcon, EmptyState, SectionCard } from '@/components';
import { useTenant } from '@/contexts/TenantContext';
import { UploadAbortedError, uploadInParts } from '@/features/chat/media/chunkedUpload';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { mediaService } from '@/services/media.service';
import { acceptOf, checkMediaFile, formatBytes, mediaUploadError } from '../contentRules';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { warmerContentStrings } from '../strings/content';
import { formatDay } from '../tabFormat';
import type { WarmerMediaAsset, WarmerMediaKind } from '../types';
import { ResourceGate } from './ResourceGate';
import type { ToastMessage } from './Toast';

const s = warmerContentStrings.media;
const { on, off } = warmerContentStrings.scripts;
const KIND_ICON: Record<WarmerMediaKind, LucideIcon> = { IMAGE: Image, VOICE: Mic, STICKER: Sticker };
const KINDS = Object.keys(s.kinds) as WarmerMediaKind[];

function MediaPreview({ asset }: { asset: WarmerMediaAsset }) {
  const label = s.alt(s.kinds[asset.kind].label);
  if (!asset.url) return <Typography variant="caption" color="text.secondary">{s.noPreview}</Typography>;
  if (asset.kind === 'VOICE') return <Box component="audio" controls preload="none" src={asset.url} aria-label={label} sx={{ width: '100%' }} />;
  return (
    <Box
      component="img"
      src={asset.url}
      alt={label}
      loading="lazy"
      sx={{ width: '100%', height: '100%', objectFit: asset.kind === 'STICKER' ? 'contain' : 'cover', display: 'block' }}
    />
  );
}

function MediaCard({ asset, busy, onToggle }: { asset: WarmerMediaAsset; busy: boolean; onToggle: (enabled: boolean) => void }) {
  const kind = s.kinds[asset.kind].label;
  return (
    <Card component="li" variant="outlined" sx={{ display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ height: 140, bgcolor: 'action.hover', display: 'flex', alignItems: 'center', justifyContent: 'center', p: asset.kind === 'IMAGE' ? 0 : 1.5 }}>
        <MediaPreview asset={asset} />
      </Box>
      <Box sx={{ p: 1.5 }}>
        <Stack direction="row" alignItems="center" gap={0.75}>
          <AppIcon icon={KIND_ICON[asset.kind]} size="sm" />
          <Typography variant="subtitle2" component="h3">{kind}</Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" component="p">
          {`${formatBytes(asset.sizeBytes)} · ${s.addedAt(formatDay(asset.createdAt) ?? '')}`}
        </Typography>
        <FormControlLabel
          sx={{ m: 0, mt: 1 }}
          control={(
            <Switch checked={asset.enabled} disabled={busy} onChange={(_, checked) => onToggle(checked)} inputProps={{ 'aria-label': s.toggle(kind) }} sx={{ mr: 1 }} />
          )}
          label={<Typography variant="body2" color="text.secondary">{asset.enabled ? on : off}</Typography>}
        />
      </Box>
    </Card>
  );
}

/** Acervo de mídia da plataforma: envio em partes, prévia e liga/desliga (não há exclusão). */
export function MediaSection({ onToast }: { onToast: (message: ToastMessage) => void }) {
  const assets = useWarmerResource<WarmerMediaAsset[]>('media', adminWarmerService.listMedia);
  // Só para o limite de tamanho e o aviso de mídia desligada: sem ela a API continua conferindo.
  const settings = useWarmerResource('settings', adminWarmerService.getSettings).data?.settings.media ?? null;
  const maxBytes = settings?.maxBytes ?? null;
  const { activeTenantId } = useTenant();
  const [kind, setKind] = usePersistedState<WarmerMediaKind>('warmerAdmin.media.kind', 'IMAGE');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = checkMediaFile(file, kind, maxBytes);
    setError(problem);
    if (problem) return;
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    try {
      const { uploadId } = await uploadInParts({
        file,
        fileName: file.name,
        // Áudio já vem pronto (OGG/Opus): como documento, o upload não tenta converter.
        purpose: kind === 'VOICE' ? 'document' : 'media',
        declaredMimeType: file.type || undefined,
        client: mediaService,
        signal: controller.signal,
        onProgress: setProgress,
      });
      const asset = await adminWarmerService.createMedia({ uploadId, kind });
      const repeated = assets.data?.some((it) => it.id === asset.id) ?? false;
      if (!repeated) assets.setData((prev) => [asset, ...(prev ?? [])]);
      onToast({ severity: 'success', text: repeated ? s.repeated : s.added });
    } catch (err) {
      if (!(err instanceof UploadAbortedError)) setError(mediaUploadError(err, kind, maxBytes));
    } finally {
      setProgress(null);
    }
  };

  const toggle = async (asset: WarmerMediaAsset, enabled: boolean) => {
    setBusyId(asset.id);
    try {
      const next = await adminWarmerService.setMediaEnabled(asset.id, enabled);
      assets.setData((prev) => prev?.map((it) => (it.id === next.id ? next : it)) ?? null);
    } catch {
      onToast({ severity: 'error', text: s.toggleFailed });
    } finally {
      setBusyId(null);
    }
  };

  const uploading = progress !== null;
  return (
    <SectionCard title={s.title} subtitle={s.subtitle}>
      <Stack gap={2.5}>
        {settings && !settings.enabled && <Alert severity="info">{s.disabledNotice}</Alert>}
        <Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1.5}>
            <ToggleButtonGroup
              exclusive
              size="small"
              color="primary"
              value={kind}
              disabled={uploading}
              onChange={(_, next: WarmerMediaKind | null) => {
                if (!next) return;
                setKind(next);
                setError(null);
              }}
              aria-label={s.kind}
            >
              {KINDS.map((id) => (
                <ToggleButton key={id} value={id} sx={{ px: 1.5, gap: 0.75, minHeight: 44 }}>
                  <AppIcon icon={KIND_ICON[id]} size="sm" />
                  {s.kinds[id].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Button
              variant="contained"
              startIcon={<AppIcon icon={Upload} size="sm" />}
              disabled={uploading || !activeTenantId}
              onClick={() => input.current?.click()}
              sx={{ minHeight: 44 }}
            >
              {s.choose}
            </Button>
          </Stack>
          <input ref={input} type="file" hidden accept={acceptOf(kind)} onChange={(e) => void upload(e)} data-testid="warmer-media-input" />
          <FormHelperText sx={{ mt: 1 }}>
            {activeTenantId ? [s.kinds[kind].rule, maxBytes !== null && s.maxSize(formatBytes(maxBytes))].filter(Boolean).join(' ') : s.noTenant}
          </FormHelperText>
          {uploading && (
            <Stack direction="row" alignItems="center" gap={2} sx={{ mt: 1, maxWidth: 420 }}>
              <LinearProgress variant="determinate" value={progress} aria-label={s.uploading} sx={{ flex: 1 }} />
              <Button size="small" onClick={() => abort.current?.abort()}>{s.cancelUpload}</Button>
            </Stack>
          )}
          {error && <FormHelperText error role="alert">{error}</FormHelperText>}
        </Box>
        <ResourceGate resource={assets}>
          {(items) => (items.length === 0 ? (
            <EmptyState icon={<AppIcon icon={ImagePlus} size="lg" />} title={s.empty} description={s.emptyDescription} sx={{ py: 5 }} />
          ) : (
            <Box
              component="ul"
              aria-label={s.title}
              sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(auto-fill, minmax(220px, 1fr))' } }}
            >
              {items.map((asset) => (
                <MediaCard key={asset.id} asset={asset} busy={busyId === asset.id} onToggle={(enabled) => void toggle(asset, enabled)} />
              ))}
            </Box>
          ))}
        </ResourceGate>
      </Stack>
    </SectionCard>
  );
}
