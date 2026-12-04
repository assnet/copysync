import { Box, Tooltip } from '@mui/material';

/** Rótulo com explicação no foco, no cursor e no toque (sublinhado pontilhado = tem dica). */
export function HeadHint({ label, hint }: { label: string; hint: string }) {
  return (
    <Tooltip title={hint} arrow describeChild enterTouchDelay={0} leaveTouchDelay={4000}>
      <Box
        component="span"
        tabIndex={0}
        sx={{
          borderBottom: '1px dotted', borderBottomColor: 'text.disabled', cursor: 'help', borderRadius: '2px',
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        }}
      >
        {label}
      </Box>
    </Tooltip>
  );
}
