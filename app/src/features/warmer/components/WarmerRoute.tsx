import { Navigate, Outlet } from 'react-router-dom';
import { ProductAccessLoading, SUBSCRIPTION_PATH } from '@/features/products';
import { useWarmerAccess } from '../hooks/useWarmerAccess';

/**
 * Guard de audiência das rotas do Aquecedor (vitrine inclusive). Invisível → assinatura, nunca o índice: o início de
 * uma conta só com este produto é `/warmer`, e voltar a ele daria laço.
 */
export function WarmerRoute() {
  const { visible, loading } = useWarmerAccess();
  if (loading) return <ProductAccessLoading />;
  return visible ? <Outlet /> : <Navigate to={SUBSCRIPTION_PATH} replace />;
}
