import { shipStyle } from './ships';

/**
 * Small perks for the free score ships, in Endless and the daily challenge.
 * Classic is the plain baseline. The paid ships (SuperPink, Festive, MegaDark)
 * are looks only and never get one, so buying a ship is never pay-to-win.
 */
export type PerkId = 'none' | 'barrels' | 'tractor' | 'reserve';

export interface ShipPerk {
  id: PerkId;
  name: string;
  text: string;
}

const NONE: ShipPerk = { id: 'none', name: '', text: '' };

const PERKS: Record<string, ShipPerk> = {
  ember: { id: 'barrels', name: 'Hot Barrels', text: 'Fires 10% faster' },
  violet: { id: 'tractor', name: 'Tractor Field', text: 'Nearby pickups drift to you' },
  gold: { id: 'reserve', name: 'Reserve Cell', text: 'Starts each run with a shield' },
};

/** The ship whose perk counts in this run: perks are off in the daily challenge and the campaign. */
export function perkShipId(state: { runKind: string; shipId: string; run?: { daily: boolean } }): string {
  if (state.runKind !== 'endless' || state.run?.daily) return 'classic';
  return state.shipId;
}

export function shipPerk(shipId: string): ShipPerk {
  const ship = shipStyle(shipId);
  if (ship.premium) return NONE;
  return PERKS[ship.id] ?? NONE;
}

export function perkFireBonus(shipId: string): number {
  return shipPerk(shipId).id === 'barrels' ? 1.1 : 1;
}

/** Pickup pull reach in pixels from the Violet perk. Pulls power-ups as well as ammo. */
export function perkTractorReach(shipId: string): number {
  return shipPerk(shipId).id === 'tractor' ? 90 : 0;
}

export function perkStartShield(shipId: string): number {
  return shipPerk(shipId).id === 'reserve' ? 1 : 0;
}
