import type { OutboundMedia } from '../../../messaging/domain/contracts/IMessagingEngine';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';

export interface ResolvedWarmerMedia {
  /** Arquivo local pronto para a engine, sem legenda. */
  media: OutboundMedia;
  /** Apaga o temporário, se houver. Chamado sempre, depois do envio ou da desistência; nunca lança. */
  dispose(): Promise<void>;
}

/** Arquivo do acervo da plataforma → mídia de saída da engine. */
export interface IWarmerOutboundMediaResolver {
  /** null = arquivo não existe mais no storage. Erro de leitura lança. */
  resolve(asset: WarmerMediaAsset): Promise<ResolvedWarmerMedia | null>;
}
