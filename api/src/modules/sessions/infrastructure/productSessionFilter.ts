import { SessionIngestionMode } from '../domain/enums/SessionIngestionMode';

/**
 * Filtro `where` das sessões que os produtos (Afiliados, Chat, Saver) podem listar e usar: a sessão
 * só de aquecimento fica fora, inclusive quando o cliente manda o id dela direto. Quem cuida do socket
 * (adoção, lease, teto por worker, boot) não usa: lá toda sessão conta.
 */
export const PRODUCT_SESSION_WHERE = { ingestionMode: { not: SessionIngestionMode.WARMER } } as const;
