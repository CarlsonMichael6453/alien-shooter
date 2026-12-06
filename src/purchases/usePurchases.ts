import { useEffect, useState } from 'react';
import type { PurchasesService, PurchasesState } from './types';

export function usePurchasesState(service: PurchasesService): PurchasesState {
  const [state, setState] = useState(service.getState());
  useEffect(() => {
    setState(service.getState());
    return service.subscribe(setState);
  }, [service]);
  return state;
}
