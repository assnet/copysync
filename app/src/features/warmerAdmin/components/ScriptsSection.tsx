import { useId, useState } from 'react';
import { Alert, Box, Button, Collapse, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { ChevronDown, ChevronUp, MessagesSquare, Pencil, Plus } from 'lucide-react';
import { AppIcon, EmptyState, SectionCard } from '@/components';
import { usePersistedState } from '@/hooks/usePersistedState';
import { adminWarmerService } from '@/services/adminWarmer.service';
import { newScriptDraft, scriptDraftOf, toVersions, type ScriptDraft } from '../contentRules';
import { useWarmerResource } from '../hooks/useWarmerResource';
import { warmerContentStrings } from '../strings/content';
import type { WarmerScript } from '../types';
import { ConversationPreview, VersionTabs } from './ConversationPreview';
import { ResourceGate } from './ResourceGate';
import { ScriptDialog } from './ScriptDialog';
import type { ToastMessage } from './Toast';

const s = warmerContentStrings.scripts;

interface ItemProps {
  script: WarmerScript;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
}

function ScriptItem({ script, busy, onToggle, onEdit }: ItemProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const previewId = useId();
  const versions = toVersions(script.turns);
  const version = versions[tab] ?? versions[0]!;
  return (
    <Box component="li" sx={{ py: 1.5, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} gap={{ xs: 0.5, sm: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" component="h3" sx={{ overflowWrap: 'anywhere' }}>{script.title}</Typography>
          <Typography variant="caption" color="text.secondary">{s.summary(script.turns.length, versions.length)}</Typography>
        </Box>
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Button
            size="small"
            startIcon={<AppIcon icon={open ? ChevronUp : ChevronDown} size="sm" />}
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={previewId}
            sx={{ minHeight: 40 }}
          >
            {open ? s.hide : s.show}
          </Button>
          <Button size="small" startIcon={<AppIcon icon={Pencil} size="sm" />} onClick={onEdit} sx={{ minHeight: 40 }}>{s.edit}</Button>
          <FormControlLabel
            sx={{ m: 0 }}
            control={(
              <Switch
                checked={script.enabled}
                disabled={busy}
                onChange={(_, checked) => onToggle(checked)}
                inputProps={{ 'aria-label': s.toggle(script.title) }}
                sx={{ mr: 1 }}
              />
            )}
            label={<Typography variant="body2" color="text.secondary" sx={{ minWidth: 72 }}>{script.enabled ? s.on : s.off}</Typography>}
          />
        </Stack>
      </Stack>
      <Collapse in={open} id={previewId} mountOnEnter unmountOnExit>
        <Stack gap={1.5} sx={{ mt: 1.5, maxWidth: 560 }}>
          {versions.length > 1 && <VersionTabs count={versions.length} value={Math.min(tab, versions.length - 1)} onChange={setTab} />}
          <ConversationPreview version={version} />
        </Stack>
      </Collapse>
    </Box>
  );
}

/** Conversas prontas da plataforma. Não há exclusão: desligar basta. */
export function ScriptsSection({ onToast }: { onToast: (message: ToastMessage) => void }) {
  const scripts = useWarmerResource<WarmerScript[]>('scripts', adminWarmerService.listScripts);
  const [draft, setDraft, clearDraft] = usePersistedState<ScriptDraft | null>('warmerAdmin.script.draft', null, { version: 1 });
  const [busyId, setBusyId] = useState<string | null>(null);

  const put = (script: WarmerScript) => scripts.setData((prev) =>
    prev?.some((it) => it.id === script.id) ? prev.map((it) => (it.id === script.id ? script : it)) : [...(prev ?? []), script]);

  const toggle = async (script: WarmerScript, enabled: boolean) => {
    setBusyId(script.id);
    try {
      put(await adminWarmerService.updateScript(script.id, { enabled }));
    } catch {
      onToast({ severity: 'error', text: s.toggleFailed });
    } finally {
      setBusyId(null);
    }
  };

  const saved = draft?.id ? scripts.data?.find((it) => it.id === draft.id) : undefined;
  const original = saved ? scriptDraftOf(saved) : newScriptDraft();
  const add = (
    <Button variant="contained" startIcon={<AppIcon icon={Plus} size="sm" />} onClick={() => setDraft(newScriptDraft())} sx={{ flexShrink: 0, minHeight: 44 }}>
      {s.add}
    </Button>
  );

  return (
    <SectionCard title={s.title} subtitle={s.subtitle} action={add} headerSx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' } }}>
      <ResourceGate resource={scripts}>
        {(items) => (items.length === 0 ? (
          <EmptyState icon={<AppIcon icon={MessagesSquare} size="lg" />} title={s.empty} description={s.emptyDescription} sx={{ py: 5 }} />
        ) : (
          <>
            {!items.some((it) => it.enabled) && <Alert severity="warning" sx={{ mb: 1 }}>{s.noneEnabled}</Alert>}
            <Box component="ul" aria-label={s.title} sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {items.map((script) => (
                <ScriptItem
                  key={script.id}
                  script={script}
                  busy={busyId === script.id}
                  onToggle={(enabled) => void toggle(script, enabled)}
                  onEdit={() => setDraft(scriptDraftOf(script))}
                />
              ))}
            </Box>
          </>
        ))}
      </ResourceGate>
      {draft && (
        <ScriptDialog
          draft={draft}
          dirty={JSON.stringify(draft) !== JSON.stringify(original)}
          onChange={setDraft}
          onClose={clearDraft}
          onSaved={(script) => {
            put(script);
            clearDraft();
            onToast({ severity: 'success', text: s.saved });
          }}
        />
      )}
    </SectionCard>
  );
}
