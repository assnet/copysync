import { Box, FormControlLabel, IconButton, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { Check, Info } from 'lucide-react';
import { AppIcon } from '@/components';
import { planEntitlementsAdminStrings as t } from './strings';

/** Texto digitado → inteiro na faixa, ou `null` se inválido (vazio, decimal, sinal, fora da faixa). */
export function parseLimitDraft(draft: string, min: number, max: number): number | null {
  const v = draft.trim();
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}

interface Props {
  feature: string;
  plan: string;
  min: number;
  max: number;
  /** A chave aceita "sem limite": mostra a opção Ilimitado. */
  allowUnlimited: boolean;
  /** Número gravado; `null` = sem valor ou ilimitado (ver `unlimited`). */
  current: number | null;
  /** Gravado como ilimitado. */
  unlimited: boolean;
  /** Texto digitado e ainda não salvo; `undefined` = sem rascunho. */
  draft: string | undefined;
  disabled: boolean;
  onDraft: (text: string | undefined) => void;
  /** Pede a confirmação: número novo ou `null` = ilimitado. Nada grava antes dela. */
  onSave: (value: number | null) => void;
}

/**
 * Célula de limite numérico: campo + salvar explícito. Em chave com ilimitado, a opção "Ilimitado" fica embaixo:
 * ligada esconde o campo (não há número a mostrar); desligar só libera o campo, e o número vale ao salvar.
 */
export function PlanLimitCell({ feature, plan, min, max, allowUnlimited, current, unlimited, draft, disabled, onDraft, onSave }: Props) {
  const showUnlimited = allowUnlimited && unlimited && draft === undefined;
  const text = draft ?? (current === null ? '' : String(current));
  const parsed = parseLimitDraft(text, min, max);
  const invalid = text.trim() !== '' && parsed === null;
  const canSave = parsed !== null && (unlimited || parsed !== current) && !disabled;
  const save = () => { if (canSave) onSave(parsed); };
  const toggleUnlimited = (on: boolean) => {
    if (!on) onDraft('');
    else if (unlimited) onDraft(undefined);
    else onSave(null);
  };
  const missing = current === null && !unlimited;

  return (
    <Stack spacing={0.25} alignItems="center">
      {showUnlimited ? null : (
        <Stack direction="row" spacing={0.25} alignItems="flex-start" justifyContent="center">
          <TextField
            size="small"
            value={text}
            error={invalid}
            disabled={disabled}
            placeholder={t.number.placeholder}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
            helperText={invalid ? t.number.invalid(min, max) : undefined}
            inputProps={{
              inputMode: 'numeric',
              pattern: '[0-9]*',
              'aria-label': t.number.aria(feature, plan),
              title: t.number.range(min, max),
            }}
            // Largura pelo maior número da faixa: 10.000.000 não cabe no campo de 3 dígitos
            sx={{ width: `${Math.max(String(max).length, 3) + 4}ch`, minWidth: 64, '& .MuiFormHelperText-root': { mx: 0, textAlign: 'center' } }}
          />
          <Tooltip title={t.number.saveTooltip} arrow describeChild enterTouchDelay={0}>
            <span>{/* span: Tooltip segue funcionando com o botão desabilitado */}
              <IconButton size="small" color="primary" disabled={!canSave} onClick={save} aria-label={t.number.save(feature, plan)}>
                <AppIcon icon={Check} size="sm" />
              </IconButton>
            </span>
          </Tooltip>
          {missing ? (
            <Tooltip title={t.notPresetHintNumber} arrow describeChild enterTouchDelay={0}>
              <Box component="span" tabIndex={0} aria-label={t.notPresetHintNumber} sx={{ display: 'inline-flex', color: 'text.disabled', pt: 1 }}>
                <AppIcon icon={Info} size="sm" />
              </Box>
            </Tooltip>
          ) : null}
        </Stack>
      )}
      {allowUnlimited ? (
        <Tooltip title={showUnlimited ? t.unlimited.tooltipOn : unlimited ? t.unlimited.tooltipDraft : t.unlimited.tooltipOff} arrow describeChild enterTouchDelay={0}>
          <FormControlLabel
            sx={{ m: 0 }}
            label={<Typography variant="caption" color={showUnlimited ? 'text.primary' : 'text.secondary'}>{t.unlimited.label}</Typography>}
            control={(
              <Switch
                size="small"
                checked={showUnlimited}
                disabled={disabled}
                onChange={(e) => toggleUnlimited(e.target.checked)}
                inputProps={{ 'aria-label': t.unlimited.aria(feature, plan) }}
              />
            )}
          />
        </Tooltip>
      ) : null}
    </Stack>
  );
}
