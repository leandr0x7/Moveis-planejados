-- =============================================================================
-- Dados de exemplo (seed) para desenvolvimento e testes locais.
-- Preços meramente ilustrativos — ajuste conforme sua região/fornecedor.
-- =============================================================================

-- `on conflict` não serve aqui: `name` não é único. Só insere base que ainda não existe.
insert into materials (name, thickness_mm, cost_per_sheet, sheet_width_mm, sheet_height_mm, type)
select v.* from (values
  ('MDF Branco TX 15mm',        15, 289.90, 2750, 1850, 'mdf'),
  ('MDF Branco TX 18mm',        18, 329.90, 2750, 1850, 'mdf'),
  ('MDP Amadeirado 15mm',       15, 219.90, 2750, 1830, 'mdp'),
  ('T-MDF Ultra Branco 18mm',   18, 449.90, 2750, 1850, 't-mdf'),
  ('MDF Preto TX 18mm',         18, 359.90, 2750, 1850, 'mdf'),
  ('MDF Branco TX 6mm',          6, 149.90, 2750, 1850, 'mdf'),
  ('MDF Branco TX 25mm',        25, 469.90, 2750, 1850, 'mdf'),
  ('MDF Preto TX 15mm',         15, 319.90, 2750, 1850, 'mdf'),
  ('MDF Cinza 18mm',            18, 369.90, 2750, 1850, 'mdf'),
  ('MDF Grafite 18mm',          18, 379.90, 2750, 1850, 'mdf'),
  ('MDF Off-white 18mm',        18, 369.90, 2750, 1850, 'mdf'),
  ('MDF Freijó 15mm',           15, 359.90, 2750, 1850, 'mdf'),
  ('MDF Freijó 18mm',           18, 399.90, 2750, 1850, 'mdf'),
  ('MDF Carvalho 18mm',         18, 399.90, 2750, 1850, 'mdf'),
  ('MDF Nogueira 18mm',         18, 409.90, 2750, 1850, 'mdf'),
  ('MDP Branco 15mm',           15, 199.90, 2750, 1830, 'mdp'),
  ('MDP Branco 18mm',           18, 229.90, 2750, 1830, 'mdp')
) as v (name, thickness_mm, cost_per_sheet, sheet_width_mm, sheet_height_mm, type)
where not exists (select 1 from materials m where m.owner_id is null and m.name = v.name);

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
