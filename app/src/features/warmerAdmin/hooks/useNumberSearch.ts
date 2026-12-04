import { adminWarmerService } from '@/services/adminWarmer.service';
import { useServerSearch } from '@/features/productRelease/useServerSearch';

const search = (query: string) => adminWarmerService.listNumbers({ search: query }).then((page) => page.items);

/** Procura no servidor os números que ficaram fora do desenho; desligado quando todos já estão nele. */
export const useNumberSearch = (text: string, enabled: boolean) => useServerSearch(enabled ? text : '', 3, search);
