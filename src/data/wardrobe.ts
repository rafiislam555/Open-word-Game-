import { PlayerAppearance } from '../game/types';

export interface WardrobeOption {
  id: string;
  label: string;
  price: number;
}

export const JACKET_OPTIONS: WardrobeOption[] = [
  { id: 'bomber', label: 'Street Bomber', price: 0 },
  { id: 'racer', label: 'Apex Racing Jacket', price: 350 },
  { id: 'trench', label: 'Nightline Coat', price: 600 },
  { id: 'hoodie', label: 'District Tech Hoodie', price: 250 },
];

export const PAINT_SWATCHES: { name: string; hex: string }[] = [
  { name: 'Amber Gold', hex: '#d97706' },
  { name: 'Crimson Red', hex: '#dc2626' },
  { name: 'Cobalt Blue', hex: '#0284c7' },
  { name: 'Midnight Onyx', hex: '#18181b' },
  { name: 'Pearl White', hex: '#e4e4e7' },
  { name: 'Emerald Racing', hex: '#15803d' },
  { name: 'Ultraviolet', hex: '#7c3aed' },
  { name: 'Titanium Grey', hex: '#52525b' },
  { name: 'Sunset Copper', hex: '#ea580c' },
  { name: 'Teal Surge', hex: '#0d9488' },
];

export const CLOTHING_SWATCHES: string[] = [
  '#18181b',
  '#3f3f46',
  '#d97706',
  '#dc2626',
  '#0284c7',
  '#15803d',
  '#7c3aed',
  '#e4e4e7',
];

export const DEFAULT_APPEARANCE: PlayerAppearance = {
  jacketId: 'bomber',
  jacketColor: '#1e293b',
  pantsColor: '#18181b',
  shoeColor: '#e4e4e7',
  skinTone: '#d49a73',
  hairColor: '#1c1917',
  hatId: 'none',
  glasses: true,
};
