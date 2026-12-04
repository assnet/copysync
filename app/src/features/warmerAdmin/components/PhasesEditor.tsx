import { Box, Button, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Plus, Trash2 } from 'lucide-react';
import { AppIcon } from '@/components';
import { MAX_PHASES, RANGE_RULES, addPhase, removePhase } from '../settingsRules';
import { warmerSettingsStrings as s } from '../strings/settings';
import { FieldGrid, NumberInput, RangeInput, type SettingsForm } from './settingsFields';

const t = s.phases;

/** Fases em sequência: só a última não tem fim, e a nova entra antes dela. */
export function PhasesEditor(props: SettingsForm) {
  const { phases } = props.form.values;
  const full = phases.length >= MAX_PHASES;
  return (
    <Stack gap={2}>
      <Stack component="ol" gap={2} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {phases.map((phase, i) => {
          const from = (phases[i - 1]?.untilDay ?? 0) + 1;
          return (
            <Box component="li" key={i} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
              <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 2, minHeight: 40 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle2" component="h3">{t.title(i + 1)}</Typography>
                  <Typography variant="caption" color="text.secondary">{t.range(from, phase.untilDay)}</Typography>
                </Box>
                {phases.length > 1 && (
                  <Tooltip title={t.remove(i + 1)} arrow>
                    <IconButton aria-label={t.remove(i + 1)} onClick={() => props.edit((form) => removePhase(form, i))} sx={{ width: 44, height: 44 }}>
                      <AppIcon icon={Trash2} size="md" />
                    </IconButton>
                  </Tooltip>
                )}
              </Stack>
              <FieldGrid>
                {phase.untilDay === null
                  ? <Typography variant="body2" color="text.secondary">{t.last}</Typography>
                  : <NumberInput path={`phases.${i}.untilDay`} {...s.phase['phases.*.untilDay']} {...props} />}
                <RangeInput
                  path={`phases.${i}.messagesPerDay`}
                  rule={RANGE_RULES['phases.*.messagesPerDay']}
                  {...s.phase['phases.*.messagesPerDay']}
                  {...props}
                />
                <NumberInput path={`phases.${i}.newPartnersPerDay`} {...s.phase['phases.*.newPartnersPerDay']} {...props} />
                <NumberInput path={`phases.${i}.mediaPercent`} {...s.phase['phases.*.mediaPercent']} {...props} />
              </FieldGrid>
            </Box>
          );
        })}
      </Stack>
      <Tooltip title={full ? t.addFull : ''} arrow>
        <Box component="span" sx={{ alignSelf: 'flex-start' }}>
          <Button variant="outlined" startIcon={<AppIcon icon={Plus} size="sm" />} disabled={full} onClick={() => props.edit(addPhase)} sx={{ minHeight: 44 }}>
            {t.add}
          </Button>
        </Box>
      </Tooltip>
    </Stack>
  );
}
