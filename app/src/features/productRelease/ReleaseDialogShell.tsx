import { useMemo, useState, type ReactNode } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, TextField, Typography, useMediaQuery,
  useTheme,
} from '@mui/material';
import { useTenant } from '@/contexts/TenantContext';
import { Blurred } from '@/features/privacy';
import { useServerSearch } from './useServerSearch';

/** Conta achada pela busca do super admin. */
export interface ReleaseTenantMatch {
  id: string;
  name: string;
  slug: string;
}

/** Só o resultado da busca traz endereço, situação e plano. */
export type ReleaseTenantOption<M extends ReleaseTenantMatch> = Pick<M, 'id' | 'name'> & Partial<M>;

export interface ReleaseDialogCopy {
  title: string;
  intro: string;
  tenant: string;
  tenantHelp: string;
  searching: string;
  searchNone: string;
  searchFailed: string;
  notFound: string;
  tenantMissing: string;
  loading: string;
  retry: string;
  cancel: string;
}

interface Props<M extends ReleaseTenantMatch, D> {
  /** Prefixo dos ids do diálogo (`<prefixo>-title`). */
  idPrefix: string;
  copy: ReleaseDialogCopy;
  /** Borrar nome e endereço das contas (flag de privacidade do produto). */
  blurred: boolean;
  /** Conta aberta (id na URL); `null` = nenhuma ainda. */
  tenantId: string | null;
  /** Nome vindo da lista, para conta que não é do super admin. */
  tenantName?: string;
  /** Leitura da conta aberta. */
  resource: { data: D | null; loading: boolean; error: string | null; notFound: boolean; reload: () => Promise<void> };
  /** Nome da conta nos dados lidos; `null` se ainda são de outra conta. */
  nameOf: (data: D) => string | null;
  /** Função estável. */
  search: (query: string) => Promise<M[]>;
  /** Linha de apoio da opção achada pela busca. */
  optionDetail: (option: ReleaseTenantOption<M>) => string | null;
  onSelect: (tenantId: string | null) => void;
  onClose: () => void;
  /** Formulário do produto; monte com `key` da conta. */
  children: (data: D) => ReactNode;
}

/**
 * Moldura de "Liberar conta" de um produto: escolhe a conta (as do super admin ou busca por nome), lê a situação dela
 * e entrega ao formulário do produto. Estados de carregando, erro e conta inexistente ficam aqui.
 */
export function ReleaseDialogShell<M extends ReleaseTenantMatch, D>({
  idPrefix, copy, blurred, tenantId, tenantName, resource, nameOf, search: searchTenants, optionDetail, onSelect, onClose, children,
}: Props<M, D>) {
  type Option = ReleaseTenantOption<M>;
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { tenants } = useTenant();
  /** Nome da recém-escolhida, até os dados dela chegarem. */
  const [picked, setPicked] = useState<string | null>(null);
  const { data, loading, error, notFound, reload } = resource;

  const [text, setText] = useState('');
  const search = useServerSearch(text, 2, searchTenants);

  const own = tenants.map(({ id, name }) => ({ id, name }) as Option);
  // Aberta pelo endereço da página, o nome só chega com os dados da conta.
  const selectedName = (data ? nameOf(data) : null) ?? tenantName ?? own.find((t) => t.id === tenantId)?.name ?? picked ?? '';
  // Mesma referência entre renders: o Autocomplete desfaz o que se digita quando o objeto do valor muda.
  const selected = useMemo<Option | null>(
    () => (tenantId === null ? null : ({ id: tenantId, name: selectedName } as Option)),
    [tenantId, selectedName],
  );
  const found: Option[] = search.active ? search.items : text.trim() ? [] : own;
  // O Autocomplete exige a escolhida entre as opções; `filterOptions` a esconde quando não está no resultado.
  const options = selected && !found.some((t) => t.id === selected.id) ? [selected, ...found] : found;
  const titleId = `${idPrefix}-title`;

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth fullScreen={fullScreen} aria-labelledby={titleId}>
      <DialogTitle id={titleId} sx={{ fontWeight: 700, pb: 0.5 }}>{copy.title}</DialogTitle>
      <Box sx={{ px: 3, pb: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{copy.intro}</Typography>
        <Autocomplete<Option>
          options={options}
          filterOptions={() => found}
          value={selected}
          onInputChange={(_, value, reason) => setText(reason === 'input' ? value : '')}
          onChange={(_, next) => {
            setPicked(next?.name ?? null);
            onSelect(next?.id ?? null);
          }}
          getOptionLabel={(option) => option.name}
          loading={search.loading}
          loadingText={copy.searching}
          noOptionsText={search.failed ? copy.searchFailed : search.active ? copy.searchNone : copy.tenantHelp}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderOption={({ key: _key, ...props }, option) => (
            <Box component="li" key={option.id} {...props}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap><Blurred when={blurred} inline>{option.name}</Blurred></Typography>
                {option.slug && (
                  <Typography variant="caption" component="p" color="text.secondary" noWrap>
                    <Blurred when={blurred} inline>{option.slug}</Blurred>{` · ${optionDetail(option)}`}
                  </Typography>
                )}
              </Box>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label={copy.tenant}
              error={notFound}
              helperText={notFound ? copy.notFound : copy.tenantHelp}
              sx={blurred ? { '& input': { filter: 'blur(6px)' } } : undefined}
            />
          )}
        />
      </Box>
      {data && tenantId ? children(data) : (
        <>
          <DialogContent sx={{ pt: 0 }}>
            {!tenantId && <Typography variant="body2" color="text.secondary">{copy.tenantMissing}</Typography>}
            {tenantId && loading && <Skeleton variant="rounded" height={200} role="status" aria-label={copy.loading} />}
            {tenantId && !loading && error && !notFound && (
              <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void reload()}>{copy.retry}</Button>}>
                {error}
              </Alert>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>{copy.cancel}</Button></DialogActions>
        </>
      )}
    </Dialog>
  );
}
