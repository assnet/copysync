import { useTenant } from '@/contexts/TenantContext';
import { productSessions } from '@/features/sessions/productSessions';
import { sessionService } from '@/services/session.service';
import type { SessionItem } from '@/types/api.types';
import { useSaverResource, type SaverResource } from './useSaverResource';

/** Sessões do tenant para o seletor da tela Grupos (WhatsApp e Telegram; a tela avisa sobre Telegram). */
export function useSaverSessions(): SaverResource<SessionItem[]> {
  const { activeTenantId } = useTenant();
  return useSaverResource(`sessions:${activeTenantId ?? ''}`, async () => productSessions((await sessionService.list()).sessions));
}
