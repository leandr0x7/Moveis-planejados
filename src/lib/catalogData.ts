/**
 * Catálogo local de exemplo, usado como fallback enquanto o Supabase não
 * está configurado (ver `isSupabaseConfigured` em `supabaseClient.ts`).
 * Os valores espelham `supabase/seed.sql` para manter os dois ambientes
 * consistentes durante o desenvolvimento.
 */
import type { Hardware, Material } from '../types';

export const LOCAL_MATERIALS: Material[] = [
  {
    id: 'mat-mdf-branco-15',
    name: 'MDF Branco TX 15mm',
    thickness_mm: 15,
    cost_per_sheet: 289.9,
    sheet_width_mm: 2750,
    sheet_height_mm: 1850,
    type: 'mdf',
  },
  {
    id: 'mat-mdf-branco-18',
    name: 'MDF Branco TX 18mm',
    thickness_mm: 18,
    cost_per_sheet: 329.9,
    sheet_width_mm: 2750,
    sheet_height_mm: 1850,
    type: 'mdf',
  },
  {
    id: 'mat-mdp-amadeirado-15',
    name: 'MDP Amadeirado 15mm',
    thickness_mm: 15,
    cost_per_sheet: 219.9,
    sheet_width_mm: 2750,
    sheet_height_mm: 1830,
    type: 'mdp',
  },
  {
    id: 'mat-tmdf-ultra-18',
    name: 'T-MDF Ultra Branco 18mm',
    thickness_mm: 18,
    cost_per_sheet: 449.9,
    sheet_width_mm: 2750,
    sheet_height_mm: 1850,
    type: 't-mdf',
  },
  {
    id: 'mat-mdf-preto-18',
    name: 'MDF Preto TX 18mm',
    thickness_mm: 18,
    cost_per_sheet: 359.9,
    sheet_width_mm: 2750,
    sheet_height_mm: 1850,
    type: 'mdf',
  },
];

export const LOCAL_HARDWARE: Hardware[] = [
  { id: 'hw-dobradica-reta', name: 'Dobradiça reta 35mm', unit_cost: 6.9, unit_type: 'pç' },
  { id: 'hw-corredica-45', name: 'Corrediça telescópica 45cm', unit_cost: 38.5, unit_type: 'par' },
  { id: 'hw-puxador-perfil', name: 'Puxador perfil alumínio', unit_cost: 22.0, unit_type: 'metro' },
  { id: 'hw-puxador-cava', name: 'Puxador cava embutida', unit_cost: 14.9, unit_type: 'pç' },
  { id: 'hw-suporte-prateleira', name: 'Suporte de prateleira (pino)', unit_cost: 0.9, unit_type: 'pç' },
  { id: 'hw-fita-borda', name: 'Fita de borda PVC 22mm', unit_cost: 1.35, unit_type: 'metro' },
  { id: 'hw-basculante-gas', name: 'Sistema basculante a gás', unit_cost: 45.0, unit_type: 'par' },
];

/** Nomes sugeridos para acelerar o preenchimento do formulário de peças. */
export const COMMON_PIECE_NAMES = [
  'Lateral Esquerda',
  'Lateral Direita',
  'Fundo',
  'Tampo Superior',
  'Base Inferior',
  'Prateleira',
  'Porta',
  'Gaveta - Frente',
  'Gaveta - Lateral',
  'Gaveta - Fundo',
  'Divisória Vertical',
] as const;
