-- =============================================================================
-- Dados de exemplo (seed) para desenvolvimento e testes locais.
-- Preços meramente ilustrativos — ajuste conforme sua região/fornecedor.
-- =============================================================================

insert into materials (name, thickness_mm, cost_per_sheet, sheet_width_mm, sheet_height_mm, type) values
  ('MDF Branco TX 15mm',       15, 289.90, 2750, 1850, 'mdf'),
  ('MDF Branco TX 18mm',       18, 329.90, 2750, 1850, 'mdf'),
  ('MDP Amadeirado 15mm',      15, 219.90, 2750, 1830, 'mdp'),
  ('T-MDF Ultra Branco 18mm',  18, 449.90, 2750, 1850, 't-mdf'),
  ('MDF Preto TX 18mm',        18, 359.90, 2750, 1850, 'mdf')
on conflict do nothing;

insert into hardware (name, unit_cost, unit_type) values
  ('Dobradiça reta 35mm',                 6.90,  'pç'),
  ('Corrediça telescópica 45cm',         38.50,  'par'),
  ('Puxador perfil alumínio',            22.00,  'metro'),
  ('Puxador cava embutida',              14.90,  'pç'),
  ('Suporte de prateleira (pino)',        0.90,  'pç'),
  ('Parafuso cabeça chata 4x40mm (cento)', 12.50, 'pç'),
  ('Fita de borda PVC 22mm (metro)',       1.35, 'metro'),
  ('Sistema basculante a gás',           45.00,  'par')
on conflict do nothing;
