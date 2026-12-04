import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { warmerContentStrings as s } from '../strings/content';
import { ChatBubble } from './ChatBubble';

export const sideOf = (turn: number): 'left' | 'right' => (turn % 2 === 0 ? 'left' : 'right');

/** Uma versão do roteiro como conversa: quem começa à esquerda, quem responde à direita. */
export function ConversationPreview({ version }: { version: string[] }) {
  return (
    <Stack component="ol" aria-label={s.editor.preview} gap={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {version.map((text, i) => (
        <ChatBubble key={i} side={sideOf(i)} pending={!text.trim()}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{text.trim() || s.editor.previewEmpty}</Typography>
        </ChatBubble>
      ))}
    </Stack>
  );
}

interface TabsProps {
  count: number;
  value: number;
  onChange: (k: number) => void;
  /** Versões com erro ficam em vermelho. */
  invalid?: ReadonlySet<number>;
}

export function VersionTabs({ count, value, onChange, invalid }: TabsProps) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={value}
      onChange={(_, next: number | null) => next !== null && onChange(next)}
      aria-label={s.versions.label}
      sx={{ flexWrap: 'wrap' }}
    >
      {Array.from({ length: count }, (_, k) => (
        <ToggleButton key={k} value={k} sx={{ px: 1.5, ...(invalid?.has(k) && { color: 'error.main' }) }}>{s.versions.name(k + 1)}</ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
