import { prisma } from '../../../../shared/database/prisma.client';
import { CachedWarmerPeerSuppression } from './CachedWarmerPeerSuppression';
import { PrismaSuppressionSessionSource } from './PrismaSuppressionSessionSource';

let instance: CachedWarmerPeerSuppression | undefined;

/** Uma por processo: quem habilita número chama `invalidate()` na mesma instância que o chat consulta. */
export function warmerPeerSuppression(): CachedWarmerPeerSuppression {
  instance ??= new CachedWarmerPeerSuppression(new PrismaSuppressionSessionSource(prisma));
  return instance;
}
