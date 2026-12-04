import { useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Snackbar, Stack, Switch, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import { Info, SlidersHorizontal } from 'lucide-react';
import { AppIcon, ConfirmDialog, EmptyState, PageHeader, SectionCard } from '@/components';
import { usePersistedState } from '@/hooks/usePersistedState';
import { usePlanEntitlementsAdmin } from '@/features/planEntitlementsAdmin/usePlanEntitlementsAdmin';
import { PlanLimitCell } from '@/features/planEntitlementsAdmin/PlanLimitCell';
import {
  confirmDetails, featureLabel, planEntitlementsAdminStrings as t, planName, productName,
} from '@/features/planEntitlementsAdmin/strings';
import type { AdminPlanEntitlementRow, EditablePlanEntitlementValue, PlanEntitlementValue } from '@/features/planEntitlementsAdmin/types';

interface PendingChange {
  planSlug: string; key: string; value: EditablePlanEntitlementValue; from: PlanEntitlementValue;
  /** O valor atual é ilimitado (a confirmação diz "de ilimitado para N"). */
  fromUnlimited?: boolean;
}

const cellId = (key: string, planSlug: string) => `${key}:${planSlug}`;

const PRODUCT_ORDER = ['AFFILIATES', 'SAVER', 'WARMER'];
const productOf = (row: AdminPlanEntitlementRow) => row.product ?? 'AFFILIATES';
/** Produto em que a conta com o plano ativo segue vendo com "Só super admin" ligado. */
const keepsPlan = (key: string) => t.audience.keepsActivePlan.includes(key);

/**
 * Super admin: recursos da allowlist por plano, uma tabela por produto (só com os planos daquele produto: 9 colunas de
 * plano numa tabela só espremiam a de "Recurso"). Booleano: Switch, cada troca confirma e grava.
 * Numérico: campo com salvar explícito + confirmação; chave com ilimitado ganha a opção "Ilimitado". O texto digitado e
 * não salvo fica em `usePersistedState` (aba) e some ao gravar.
 */
export function AdminPlanEntitlementsPage() {
  const pe = usePlanEntitlementsAdmin();
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [pendingAudience, setPendingAudience] = useState<{ key: string; value: boolean } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = usePersistedState<Record<string, string>>('admin.planEntitlements.numberDrafts', {});

  const dropDraft = (id: string) => setDrafts((prev) => {
    if (!(id in prev)) return prev;
    const { [id]: _removed, ...rest } = prev;
    return rest;
  });

  const confirm = async () => {
    if (!pending) return;
    const change = pending;
    setPending(null);
    const out = await pe.set(change.planSlug, change.key, change.value);
    if (!out) return;
    const feature = featureLabel(out.key);
    const plan = planName(out.planSlug);
    if (out.value === null) {
      dropDraft(cellId(out.key, out.planSlug));
      setNotice(t.savedUnlimited(feature, plan, out.tenantsUpdated));
    } else if (typeof out.value === 'number') {
      dropDraft(cellId(out.key, out.planSlug));
      setNotice(t.savedNumber(feature, plan, out.value, out.tenantsUpdated));
    } else {
      setNotice(t.saved(feature, plan, out.value, out.tenantsUpdated));
    }
  };

  const confirmAudience = async () => {
    if (!pendingAudience) return;
    const change = pendingAudience;
    setPendingAudience(null);
    const out = await pe.setAudience(change.key, change.value);
    if (out) setNotice((keepsPlan(out.key) ? t.audience.savedKeepsPlan : t.audience.saved)(featureLabel(out.key), out.superAdminOnly));
  };
  const audienceFeature = pendingAudience ? featureLabel(pendingAudience.key) : '';

  const rows = pe.data?.entitlements ?? [];
  const products = [...PRODUCT_ORDER, ...rows.map(productOf).filter((p) => !PRODUCT_ORDER.includes(p))]
    .filter((p, i, all) => all.indexOf(p) === i);
  const groups = products.map((product) => {
    const groupRows = rows.filter((r) => productOf(r) === product);
    // Plano sem nenhum recurso editável do produto seria uma coluna inteira de "—", empurrando as outras para fora da tela
    const plans = (pe.data?.plans ?? []).filter((p) => groupRows.some((r) => r.type && (r.editablePlans?.includes(p) ?? true)));
    return { product, rows: groupRows, plans };
  }).filter((g) => g.rows.length > 0);
  const pendingFeature = pending ? featureLabel(pending.key) : '';
  const pendingPlan = pending ? planName(pending.planSlug) : '';
  const pendingBase = !pending ? ''
    : pending.value === null ? t.confirm.descriptionUnlimited(typeof pending.from === 'number' ? pending.from : null, pendingPlan)
      : typeof pending.value === 'number'
        ? t.confirm.descriptionNumber(pending.fromUnlimited ? 'unlimited' : typeof pending.from === 'number' ? pending.from : null, pending.value, pendingPlan)
        : t.confirm.description(pendingPlan);
  // Nota de "não apaga nada" só quando a mudança aperta: bloquear, sair de ilimitado ou baixar o número
  const pendingReduces = pending !== null && (pending.value === false
    || (typeof pending.value === 'number' && (pending.fromUnlimited === true || (typeof pending.from === 'number' && pending.value < pending.from))));

  return (
    // Espaço no fim: o botão flutuante de suporte não cobre o controle da última linha.
    <Box sx={{ pb: 10 }}>
      <PageHeader title={t.pageTitle} subtitle={t.pageSubtitle} />

      {pe.loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label={t.pageTitle} />
        </Box>
      ) : pe.loadError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void pe.reload()}>{t.retry}</Button>}>
          {pe.loadError}
        </Alert>
      ) : rows.length === 0 ? (
        <SectionCard title={t.listTitle}>
          <EmptyState icon={<AppIcon icon={SlidersHorizontal} size="lg" />} title={t.empty} description={t.emptyHint} sx={{ py: 5 }} />
        </SectionCard>
      ) : (
        <Stack spacing={3}>
          {groups.map(({ product, rows: groupRows, plans }) => (
          <SectionCard key={product} title={productName(product)} noPadding>
            {/* Rolagem lateral só dentro da tabela (a coluna "Só super admin" não cabe em 360 px), nunca da página */}
            <TableContainer sx={{ overflowX: 'auto' }}>
              {/* 360 px: padding padrão (16 px) das 4 colunas estourava a largura; no celular encolhe. */}
              <Table
                size="small"
                aria-label={t.tableAria(productName(product))}
                sx={{
                  '& .MuiTableCell-root': { px: { xs: 0.75, sm: 2 } },
                  // Sem largura mínima a coluna "Recurso" quebrava letra a letra; a tabela rola no container.
                  '& .MuiTableCell-root:first-of-type': { overflowWrap: 'anywhere', minWidth: { xs: 176, sm: 220 } },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>{t.columns.feature}</TableCell>
                    {plans.map((p) => <TableCell key={p} align="center">{planName(p)}</TableCell>)}
                    <TableCell align="center">{t.columns.audience}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {groupRows.map((row) => {
                    const label = featureLabel(row.key);
                    return (
                      <TableRow key={row.key}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{label}</Typography>
                          {t.features[row.key] && (
                            <Typography variant="caption" color="text.secondary">{t.features[row.key].description}</Typography>
                          )}
                        </TableCell>
                        {plans.map((p) => {
                          const raw = row.plans[p];
                          const plan = planName(p);
                          const missing = raw === null || raw === undefined;
                          const type = row.type;
                          // Linha só de audiência (produto, não preset): nada a gravar por plano
                          if (!type) {
                            return (
                              <TableCell key={p} align="center">
                                <Typography component="span" variant="body2" color="text.secondary" aria-label={t.audience.noneAria}>{t.audience.none}</Typography>
                              </TableCell>
                            );
                          }
                          // Chave de outro produto (ex.: Shein em plano Saver): sem controle, a API recusa
                          if (row.editablePlans && !row.editablePlans.includes(p)) {
                            return (
                              <TableCell key={p} align="center" data-testid={`cell-${cellId(row.key, p)}`}>
                                <Tooltip title={t.otherProduct.tooltip} arrow describeChild enterTouchDelay={0}>
                                  <Typography component="span" variant="body2" color="text.disabled" tabIndex={0} aria-label={t.otherProduct.aria(label, plan)}>
                                    {t.otherProduct.text}
                                  </Typography>
                                </Tooltip>
                              </TableCell>
                            );
                          }
                          if (type.kind === 'integer') {
                            const id = cellId(row.key, p);
                            const current = typeof raw === 'number' ? raw : null;
                            const unlimited = type.allowUnlimited === true && (row.unlimitedPlans?.includes(p) ?? false);
                            return (
                              <TableCell key={p} align="center">
                                <PlanLimitCell
                                  feature={label}
                                  plan={plan}
                                  min={type.min}
                                  max={type.max}
                                  allowUnlimited={type.allowUnlimited === true}
                                  current={current}
                                  unlimited={unlimited}
                                  draft={drafts[id]}
                                  disabled={pe.busy !== null}
                                  onDraft={(text) => (text === undefined ? dropDraft(id) : setDrafts((prev) => ({ ...prev, [id]: text })))}
                                  onSave={(value) => setPending({ planSlug: p, key: row.key, value, from: current, fromUnlimited: unlimited })}
                                />
                              </TableCell>
                            );
                          }
                          // Booleano: só `true` liga (número nunca cai aqui)
                          const on = raw === true;
                          return (
                            <TableCell key={p} align="center">
                              <Stack direction="row" spacing={0.25} alignItems="center" justifyContent="center">
                                <Tooltip title={t.switchTooltip(label, plan, on)} arrow describeChild enterTouchDelay={0}>
                                  <span>{/* span: Tooltip segue funcionando com o Switch desabilitado */}
                                  <Switch
                                    checked={on}
                                    disabled={pe.busy !== null}
                                    onChange={(e) => setPending({ planSlug: p, key: row.key, value: e.target.checked, from: raw ?? null })}
                                    inputProps={{ 'aria-label': t.switchAria(label, plan) }}
                                  />
                                  </span>
                                </Tooltip>
                                {missing ? (
                                  <Tooltip title={t.notPresetHint} arrow describeChild enterTouchDelay={0}>
                                    <Box component="span" tabIndex={0} aria-label={t.notPresetHint} sx={{ display: 'inline-flex', color: 'text.disabled' }}>
                                      <AppIcon icon={Info} size="sm" />
                                    </Box>
                                  </Tooltip>
                                ) : null}
                              </Stack>
                            </TableCell>
                          );
                        })}
                        <TableCell align="center" data-testid={`audience-${row.key}`}>
                          {typeof row.superAdminOnly === 'boolean' ? (
                            <Tooltip title={keepsPlan(row.key) ? (row.superAdminOnly ? t.audience.tooltipOnKeepsPlan : t.audience.tooltipOffKeepsPlan) : row.superAdminOnly ? t.audience.tooltipOn : t.audience.tooltipOff} arrow describeChild enterTouchDelay={0}>
                              <span>{/* span: Tooltip segue funcionando com o Switch desabilitado */}
                              <Switch
                                checked={row.superAdminOnly}
                                disabled={pe.busy !== null}
                                onChange={(e) => setPendingAudience({ key: row.key, value: e.target.checked })}
                                inputProps={{ 'aria-label': t.audience.aria(label) }}
                              />
                              </span>
                            </Tooltip>
                          ) : (
                            <Typography component="span" variant="body2" color="text.secondary" aria-label={t.audience.noneAria}>{t.audience.none}</Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </SectionCard>
          ))}
        </Stack>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={pending?.value === null
          ? t.confirm.titleUnlimited(pendingFeature, pendingPlan)
          : typeof pending?.value === 'number'
            ? t.confirm.titleNumber(pendingFeature, pendingPlan)
            : pending?.value ? t.confirm.titleOn(pendingFeature, pendingPlan) : t.confirm.titleOff(pendingFeature, pendingPlan)}
        description={pending ? confirmDetails(pendingBase, pe.data?.tenantCounts?.[pending.planSlug], pendingReduces, pending.key) : ''}
        confirmLabel={pending?.value === null
          ? t.confirm.confirmUnlimited
          : typeof pending?.value === 'number'
            ? t.confirm.confirmNumber
            : pending?.value ? t.confirm.confirmOn : t.confirm.confirmOff}
        cancelLabel={t.confirm.cancel}
        confirmColor={pending?.value === false ? 'error' : 'primary'}
        onConfirm={() => void confirm()}
        onClose={() => setPending(null)}
      />

      <ConfirmDialog
        open={pendingAudience !== null}
        title={pendingAudience?.value ? t.audience.titleOn(audienceFeature) : t.audience.titleOff(audienceFeature)}
        description={pendingAudience && keepsPlan(pendingAudience.key)
          ? (pendingAudience.value ? t.audience.descriptionOnKeepsPlan : t.audience.descriptionOffKeepsPlan)(audienceFeature)
          : (pendingAudience?.value ? t.audience.descriptionOn : t.audience.descriptionOff)(audienceFeature)}
        confirmLabel={pendingAudience?.value ? t.audience.confirmOn : t.audience.confirmOff}
        cancelLabel={t.confirm.cancel}
        onConfirm={() => void confirmAudience()}
        onClose={() => setPendingAudience(null)}
      />

      <Snackbar open={Boolean(pe.actionError)} autoHideDuration={6000} onClose={pe.clearActionError} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" variant="filled" onClose={pe.clearActionError}>{pe.actionError}</Alert>
      </Snackbar>
      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="success" variant="filled" onClose={() => setNotice(null)}>{notice}</Alert>
      </Snackbar>
    </Box>
  );
}
