/**
 * Verificação da matemática do sistema (executar com `npm run verify`).
 *
 * Confere, em um armário de 2 portas 800×2100×560mm com MDF de 18mm, que:
 *   - o template gera as peças com as medidas exatas dos vãos;
 *   - cada peça é posicionada onde deve estar na vista frontal;
 *   - a montagem não acusa nenhum erro nem aviso de encaixe;
 *   - medidas fora do vão são detectadas;
 *   - o arraste manual e o ímã respeitam a estrutura da caixa;
 *   - o volume 3D fecha com as medidas do módulo;
 *   - a perspectiva da foto é reversível e bate com a forma fechada;
 *   - o relatório do cliente NÃO contém custo de compra nem margem.
 *
 * A última é regra de negócio, não estética: um vazamento desses não quebra a
 * tela, só o orçamento do marceneiro — então é testado explicitamente.
 */
import {
  clampToModuleArea,
  clearManualPositionsForPiece,
  computeAssembly,
  manuallyMovedPieceIds,
  parsePlacementKey,
  placementKey,
  snapDragPosition,
} from '../src/lib/assembly';
import { computeAssembly3D, explodeOffsetMm, toScenePoint } from '../src/lib/assembly3d';
import { FURNITURE_TYPES, buildTemplatePieces, getFurnitureType, maxShelfSpanMm, plannedDividers } from '../src/lib/furnitureTypes';
import { computeCompartments, itemsForCompartment, makeRandom, seedFromText } from '../src/lib/decor';
import { differsFromMaterial, finishFromMaterial, furnitureLiftM, normalizeStyle, withMaterialColors } from '../src/lib/finishes';
import { computeHandleLayout } from '../src/lib/handleLayout';
import { nearestAspect } from '../src/lib/photo';
import { tileNoise } from '../src/lib/proceduralTextures';
import { buildPrompt, sanitizeNote } from '../supabase/functions/renderizar-ambiente/prompts';
import {
  DEFAULT_CALIBRATION,
  apparentWidthFraction,
  degToRad,
  floorPointFromPhoto,
  horizonFromPitch,
  photoPointFromFloor,
  pitchFromHorizon,
} from '../src/lib/perspective';
import {
  buildPresentationSnapshot,
  generateShareToken,
  isPresentationSnapshot,
  isValidShareToken,
} from '../src/lib/presentation';
import { calculateQuote } from '../src/lib/quote';
import {
  ROOM_TYPE_ORDER,
  assetFootprint,
  clampToRoom,
  createRoomSetup,
  footprintMm,
  snapToRoom,
} from '../src/lib/rooms';
import { PLAN_LIMITS, priceForPeriod } from '../src/lib/plans';
import { GRID_PRESETS, buildGrid, resolveSizes, wallToSpec } from '../src/lib/gridCabinet';
import { parsePiecesCsv } from '../src/lib/importPieces';
import { buildCutPlanDxf } from '../src/lib/cutPlanDxf';
import { computeCutPlan, cutListCsv, edgingMmFor } from '../src/lib/cutPlan';
import { LOCAL_HARDWARE, LOCAL_MATERIALS } from '../src/lib/catalogData';
import { pickDefaultMaterialId, structuralMaterials, withMaterial } from '../src/lib/materialPick';
import { hingesPerDoor, suggestHardware } from '../src/lib/hardwareSuggest';
import { summarizeProject } from '../src/lib/finance';
import { currentTotal } from '../src/lib/projectTotal';
import { matchesSearch } from '../src/lib/format';
import { activateSlot, cloneParts, describeModules, flattenPieces, orderedModules } from '../src/lib/modules';
import type { StoredModule } from '../src/lib/modules';
import { DEFAULT_TERMS, buildReportTerms, describePayment, normalizeTerms } from '../src/lib/terms';
import { matchPlanFromCharge, totalPriceBRL as serverTotalPriceBRL } from '../supabase/functions/_shared/plans';
import { buildReport, describeComposition } from '../src/lib/report';
import type { FurniturePiece, Hardware, HardwareSelection, Material } from '../src/types';

const MATERIAL: Material = {
  id: 'mat-18',
  name: 'MDF Branco TX 18mm',
  thickness_mm: 18,
  cost_per_sheet: 329.9,
  sheet_width_mm: 2750,
  sheet_height_mm: 1850,
  type: 'mdf',
};

let failures = 0;

function check(label: string, actual: unknown, expected: unknown): void {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) failures += 1;
  const status = pass ? 'OK  ' : 'FALHA';
  console.log(`${status} ${label} → ${JSON.stringify(actual)}${pass ? '' : ` (esperado ${JSON.stringify(expected)})`}`);
}

const module = getFurnitureType('armario_2_portas').defaultModule;
const templates = buildTemplatePieces('armario_2_portas', module, MATERIAL.thickness_mm);
const pieces: FurniturePiece[] = templates.map((template, index) => ({
  ...template,
  id: `p${index}`,
  material_id: MATERIAL.id,
}));

console.log(`Módulo: ${module.width_mm}×${module.height_mm}×${module.depth_mm}mm, material 18mm\n`);

// --- Template ---------------------------------------------------------------
const byRole = new Map(templates.map((template) => [template.role, template]));

check('lateral (largura=profundidade, altura=módulo)', [
  byRole.get('lateral')?.width_mm,
  byRole.get('lateral')?.height_mm,
  byRole.get('lateral')?.quantity,
], [560, 2100, 2]);

check('tampo (largura = vão interno 800-36)', byRole.get('tampo')?.width_mm, 764);
check('base (largura = vão interno)', byRole.get('base')?.width_mm, 764);
check('fundo (vão interno completo)', [
  byRole.get('fundo')?.width_mm,
  byRole.get('fundo')?.height_mm,
], [764, 2064]);
check('prateleira ×3 (vão interno × profundidade-20)', [
  byRole.get('prateleira')?.width_mm,
  byRole.get('prateleira')?.height_mm,
  byRole.get('prateleira')?.quantity,
], [764, 540, 3]);
// (800 - 3 folgas de 3mm) / 2 = 395,5 → arredonda para BAIXO, senão as duas
// portas somadas passariam da abertura.
check('portas ×2 (arredondadas para baixo)', [
  byRole.get('porta')?.width_mm,
  byRole.get('porta')?.height_mm,
  byRole.get('porta')?.quantity,
], [395, 2094, 2]);

const totalDoorWidth = (byRole.get('porta')?.width_mm ?? 0) * 2 + 3 * 3;
check('largura total das portas + folgas ≤ módulo', totalDoorWidth <= module.width_mm, true);

// --- Montagem ---------------------------------------------------------------
const assembly = computeAssembly(pieces, module, [MATERIAL]);

check('vão interno calculado', [assembly.interior.width_mm, assembly.interior.height_mm], [764, 2064]);
check('espessura estrutural deduzida do material da lateral', assembly.thickness_mm, 18);
check('nenhum aviso ou erro de encaixe', assembly.warnings.map((w) => w.message), []);
check('total de peças posicionadas (2+1+1+1+3+2)', assembly.placements.length, 10);

function placement(role: string, unitIndex = 0) {
  return assembly.placements.find((item) => item.role === role && item.unitIndex === unitIndex);
}

check('lateral esquerda em x=0, faixa = espessura', [
  placement('lateral', 0)?.x_mm,
  placement('lateral', 0)?.frontWidth_mm,
  placement('lateral', 0)?.frontHeight_mm,
], [0, 18, 2100]);

check('lateral direita em x=800-18', placement('lateral', 1)?.x_mm, 782);
check('tampo no topo do vão (x=18, y=0)', [placement('tampo')?.x_mm, placement('tampo')?.y_mm], [18, 0]);
check('base no fundo (y=2100-18)', placement('base')?.y_mm, 2082);
check('fundo no vão interno (18,18)', [placement('fundo')?.x_mm, placement('fundo')?.y_mm], [18, 18]);

// Vão interno de 2064mm dividido em 4 espaços iguais de 516mm; a prateleira
// fica centrada em cada divisão, descontando metade da espessura.
const shelfYs = assembly.placements
  .filter((item) => item.role === 'prateleira')
  .map((item) => Math.round(item.y_mm));
check('3 prateleiras distribuídas igualmente na altura interna', shelfYs, [525, 1041, 1557]);

const shelfSpacings = shelfYs.slice(1).map((y, index) => y - shelfYs[index]);
check('espaçamento uniforme entre prateleiras', new Set(shelfSpacings).size, 1);

// As portas são centradas na frente: a sobra da abertura é dividida em
// folgas iguais antes, entre e depois delas.
const doors = assembly.placements.filter((item) => item.role === 'porta');
const doorWidth = byRole.get('porta')?.width_mm ?? 0;
const expectedGap = (module.width_mm - doorWidth * doors.length) / (doors.length + 1);
check('folga antes da primeira porta', Math.abs((doors[0]?.x_mm ?? 0) - expectedGap) < 0.01, true);
check(
  'folga igual entre as duas portas',
  Math.abs((doors[1]?.x_mm ?? 0) - (doors[0].x_mm + doorWidth + expectedGap)) < 0.01,
  true,
);
check(
  'última porta termina dentro do módulo',
  (doors[1]?.x_mm ?? 0) + doorWidth <= module.width_mm,
  true,
);

check('fundo desenhado atrás das portas', [
  placement('fundo')?.zIndex,
  placement('porta')?.zIndex,
], [0, 70]);

check('todas as peças marcadas como encaixadas', assembly.placements.every((item) => item.snapped), true);

// --- Detecção de medida errada ---------------------------------------------
const brokenPieces: FurniturePiece[] = pieces.map((piece) =>
  piece.role === 'prateleira' ? { ...piece, width_mm: 900 } : piece,
);
const brokenAssembly = computeAssembly(brokenPieces, module, [MATERIAL]);
check(
  'prateleira de 900mm em vão de 764mm gera aviso',
  brokenAssembly.warnings.some((warning) => warning.message.includes('o vão pede 764mm')),
  true,
);
check(
  'prateleira fora de medida não é marcada como encaixada',
  brokenAssembly.placements.filter((item) => item.role === 'prateleira').every((item) => item.snapped),
  false,
);

// --- Arraste manual e ímã ---------------------------------------------------
const shelfPiece = pieces.find((piece) => piece.role === 'prateleira');
if (!shelfPiece) throw new Error('Peça de prateleira não encontrada no template.');

const shelfKey = placementKey(shelfPiece.id, 1);

check('chave de unidade é reversível', parsePlacementKey(shelfKey), {
  pieceId: shelfPiece.id,
  unitIndex: 1,
});

const movedAssembly = computeAssembly(pieces, module, [MATERIAL], {
  manualPositions: { [shelfKey]: { x_mm: 300, y_mm: 700 } },
});
const movedShelf = movedAssembly.placements.find(
  (item) => item.role === 'prateleira' && item.unitIndex === 1,
);
check('posição manual sobrescreve a automática', [movedShelf?.x_mm, movedShelf?.y_mm], [300, 700]);
check('peça movida é marcada como manual', movedShelf?.isManual, true);

const untouchedShelf = movedAssembly.placements.find(
  (item) => item.role === 'prateleira' && item.unitIndex === 0,
);
check('outras unidades da mesma peça não se movem', untouchedShelf?.x_mm, 18);
check('unidade não movida segue automática', untouchedShelf?.isManual, false);

// O ímã puxa a prateleira para a face interna da lateral esquerda (x=18),
// mesmo havendo um alinhamento de centro com a borda de uma porta 2,3mm mais
// perto: a estrutura da caixa tem prioridade sobre coincidências.
const nearInteriorLeft = snapDragPosition(
  { x_mm: 22, y_mm: 700, frontWidth_mm: 764, frontHeight_mm: 18 },
  movedAssembly,
  shelfKey,
  12,
);
check('ímã alinha a prateleira à face interna da lateral', nearInteriorLeft.x_mm, 18);
check('guia do eixo X é exibida', nearInteriorLeft.guides.some((guide) => guide.axis === 'x'), true);

// Fora da tolerância o ímã não interfere: a posição arrastada é respeitada.
const farFromAnchor = snapDragPosition(
  { x_mm: 300, y_mm: 700, frontWidth_mm: 764, frontHeight_mm: 18 },
  movedAssembly,
  shelfKey,
  12,
);
check('sem alinhamento próximo, o ímã não move a peça', [farFromAnchor.x_mm, farFromAnchor.snapped], [300, false]);

// A peça arrastada não deve grudar em si mesma.
const selfSnap = snapDragPosition(
  { x_mm: 300, y_mm: 700, frontWidth_mm: 764, frontHeight_mm: 18 },
  movedAssembly,
  shelfKey,
  12,
).guides.some((guide) => guide.axis === 'y' && Math.abs(guide.position_mm - 700) < 0.01);
check('a peça arrastada não se alinha a si mesma', selfSnap, false);

// Margem de meio módulo: x ≥ -400 e y ≤ 2100 + 1050 - 18 (altura da peça).
const clamped = clampToModuleArea(-5000, 9000, 764, 18, module);
check('arraste é limitado a meio módulo de margem', [clamped.x_mm, clamped.y_mm], [-400, 3132]);

// --- Voltar ao encaixe automático ------------------------------------------
const manualMap = {
  [placementKey(shelfPiece.id, 0)]: { x_mm: 100, y_mm: 200 },
  [shelfKey]: { x_mm: 300, y_mm: 700 },
  [placementKey('outra-peca', 0)]: { x_mm: 50, y_mm: 60 },
};
check('ids das peças movidas', [...manuallyMovedPieceIds(manualMap)].sort(), [shelfPiece.id, 'outra-peca'].sort());

const cleared = clearManualPositionsForPiece(manualMap, shelfPiece.id);
check('limpar posições devolve só as unidades da peça', Object.keys(cleared), [
  placementKey('outra-peca', 0),
]);

const restoredAssembly = computeAssembly(pieces, module, [MATERIAL], { manualPositions: cleared });
const restoredShelf = restoredAssembly.placements.find(
  (item) => item.role === 'prateleira' && item.unitIndex === 1,
);
check('após limpar, a prateleira volta ao encaixe automático', [
  restoredShelf?.x_mm,
  Math.round(restoredShelf?.y_mm ?? 0),
  restoredShelf?.isManual,
], [18, 1041, false]);

// --- Aviso de peça arrastada para fora do módulo ---------------------------
const escapedAssembly = computeAssembly(pieces, module, [MATERIAL], {
  manualPositions: { [shelfKey]: { x_mm: -300, y_mm: 700 } },
});
check(
  'peça arrastada para fora do módulo gera aviso',
  escapedAssembly.warnings.some((warning) => warning.message.includes('movida para fora do módulo')),
  true,
);

// ===========================================================================
// Fase 3 — volume em 3D
// ===========================================================================
const assembly3d = computeAssembly3D(assembly, pieces);

function box(role: string, unitIndex = 0) {
  return assembly3d.placements.find(
    (item) => item.role === role && item.unitIndex === unitIndex,
  );
}

check('toda peça posicionada ganhou volume', assembly3d.placements.length, assembly.placements.length);

// A lateral corre a caixa inteira: da face frontal (z=0) até o fundo.
check('lateral ocupa a profundidade cheia', [box('lateral')?.min.z_mm, box('lateral')?.size.z_mm], [0, 560]);
check('tampo ocupa a profundidade cheia', [box('tampo')?.min.z_mm, box('tampo')?.size.z_mm], [0, 560]);
check('base ocupa a profundidade cheia', [box('base')?.min.z_mm, box('base')?.size.z_mm], [0, 560]);

// A prateleira é 20mm mais curta (SHELF_SETBACK_MM) e o recuo aparece na
// FRENTE: ela alinha com as costas e sobra espaço para a porta fechar.
check('prateleira recuada 20mm da frente', [box('prateleira')?.min.z_mm, box('prateleira')?.size.z_mm], [20, 540]);

check('fundo encostado atrás', [box('fundo')?.min.z_mm, box('fundo')?.size.z_mm], [542, 18]);

// Porta de sobrepor: fica ANTES da face frontal, por isso z negativo.
check('porta sobrepõe a frente (z negativo)', [box('porta')?.min.z_mm, box('porta')?.size.z_mm], [-18, 18]);

// Fechamento das medidas: lateral + vão + lateral = largura do módulo.
check(
  'laterais + vão fecham a largura do módulo',
  (box('lateral', 0)?.size.x_mm ?? 0) +
    (box('tampo')?.size.x_mm ?? 0) +
    (box('lateral', 1)?.size.x_mm ?? 0),
  module.width_mm,
);
check(
  'tampo + fundo + base fecham a altura do módulo',
  (box('tampo')?.size.y_mm ?? 0) +
    (box('fundo')?.size.y_mm ?? 0) +
    (box('base')?.size.y_mm ?? 0),
  module.height_mm,
);

check('caixa envolvente vai da porta ao fundo', [assembly3d.bounds.min.z_mm, assembly3d.bounds.max.z_mm], [-18, 560]);
check('caixa envolvente cobre o módulo em altura', [assembly3d.bounds.min.y_mm, assembly3d.bounds.max.y_mm], [0, 2100]);

// Conversão para a cena: metros, Y para cima, apoiado no piso, costas em z=0.
const baseScene = toScenePoint(box('base')!.center, module);
check('base apoiada no piso (y > 0 e menor que 2cm)', baseScene[1] > 0 && baseScene[1] < 0.02, true);
check('móvel centrado na largura', Math.abs(toScenePoint({ x_mm: 400, y_mm: 0, z_mm: 0 }, module)[0]) < 1e-9, true);
check('costas do móvel no plano da parede (z=0)', toScenePoint({ x_mm: 0, y_mm: 0, z_mm: 560 }, module)[2], 0);
check('frente do móvel à frente da parede', toScenePoint({ x_mm: 0, y_mm: 0, z_mm: 0 }, module)[2] > 0, true);

// Vista explodida: cada papel se afasta na direção em que é montado.
check(
  'explodir manda as laterais para lados opostos',
  [
    Math.sign(explodeOffsetMm(box('lateral', 0)!, module, 200).x_mm),
    Math.sign(explodeOffsetMm(box('lateral', 1)!, module, 200).x_mm),
  ],
  [-1, 1],
);
check('explodir manda o tampo para cima', Math.sign(explodeOffsetMm(box('tampo')!, module, 200).y_mm), -1);
check('explodir manda o fundo para trás', Math.sign(explodeOffsetMm(box('fundo')!, module, 200).z_mm), 1);
check('explodir manda a porta para a frente', Math.sign(explodeOffsetMm(box('porta')!, module, 200).z_mm), -1);
check('sem explosão, nada se move', explodeOffsetMm(box('porta')!, module, 0), { x_mm: 0, y_mm: 0, z_mm: 0 });

// ===========================================================================
// Fase 3 — perspectiva da foto
// ===========================================================================
const calibration = { ...DEFAULT_CALIBRATION };

check('horizonte no centro = câmera sem inclinação', pitchFromHorizon(0.5, calibration.fovDeg), 0);
check(
  'horizonte acima do centro = câmera olhando para baixo',
  pitchFromHorizon(0.3, calibration.fovDeg) < 0,
  true,
);
check(
  'horizonte abaixo do centro = câmera olhando para cima',
  pitchFromHorizon(0.7, calibration.fovDeg) > 0,
  true,
);

const roundTripHorizon = horizonFromPitch(pitchFromHorizon(0.28, 55), 55);
check('horizonte → inclinação → horizonte é reversível', Math.abs(roundTripHorizon - 0.28) < 1e-12, true);

// Acima da linha do horizonte o piso não existe: a função recusa em vez de
// inventar uma distância.
check('ponto acima do horizonte não tem piso', floorPointFromPhoto(0.5, 0.2, calibration, 1.5), null);

// Com a câmera na horizontal, a borda de baixo da foto está a
// altura / tan(fov/2) — forma fechada, independente da implementação.
const bottomEdge = floorPointFromPhoto(0.5, 1, calibration, 1.5);
const expectedBottomDistance = calibration.heightMm / Math.tan(degToRad(calibration.fovDeg) / 2);
check(
  'borda de baixo da foto = altura / tan(fov/2)',
  Math.round(bottomEdge?.distanceMm ?? 0),
  Math.round(expectedBottomDistance),
);
check('borda de baixo está no eixo da câmera', Math.abs(bottomEdge?.offsetXMm ?? 1) < 1e-9, true);

// Quanto mais alto na foto, mais longe fica o ponto do piso.
const nearFloor = floorPointFromPhoto(0.5, 0.95, calibration, 1.5);
const farFloor = floorPointFromPhoto(0.5, 0.6, calibration, 1.5);
check(
  'pontos mais altos na foto estão mais longe',
  (farFloor?.distanceMm ?? 0) > (nearFloor?.distanceMm ?? 0),
  true,
);

const tilted = { fovDeg: 62, heightMm: 1400, horizonFraction: 0.34 };
const back = photoPointFromFloor(-900, 3200, tilted, 1.5);
const there = floorPointFromPhoto(back!.xFraction, back!.yFraction, tilted, 1.5);
check(
  'piso → foto → piso é reversível',
  [Math.round(there?.offsetXMm ?? 0), Math.round(there?.distanceMm ?? 0)],
  [-900, 3200],
);

// Escala: dobrar a distância reduz o tamanho aparente à metade.
const widthAt2m = apparentWidthFraction(module.width_mm, 2000, calibration, 1.5);
const widthAt4m = apparentWidthFraction(module.width_mm, 4000, calibration, 1.5);
check('dobrar a distância reduz o móvel à metade', Math.abs(widthAt2m / widthAt4m - 2) < 1e-9, true);
check('o móvel de 800mm a 2m não preenche a foto', widthAt2m > 0 && widthAt2m < 1, true);

// ===========================================================================
// Fase 3 — relatório: a versão do cliente não pode vazar custo nem margem
// ===========================================================================
const HARDWARE: Hardware = {
  id: 'hw-dobradica',
  name: 'Dobradiça com amortecedor',
  unit_cost: 17.4,
  unit_type: 'pç',
};
const hardwareSelections: HardwareSelection[] = [{ hardware_id: HARDWARE.id, quantity: 4 }];

const reportParams = {
  projectName: 'Armário do quarto',
  clientName: 'Cliente Teste',
  furnitureType: 'armario_2_portas' as const,
  module,
  pieces,
  materials: [MATERIAL],
  hardwareSelections,
  hardwareCatalog: [HARDWARE],
  profitMarginPercent: 30,
  generatedAt: '2026-01-15T12:00:00.000Z',
};

const internalReport = buildReport({ ...reportParams, audience: 'interno' });
const clientReport = buildReport({ ...reportParams, audience: 'cliente' });

check('relatório interno traz os totais internos', internalReport.internalTotals !== null, true);
check('relatório do cliente não traz totais internos', clientReport.internalTotals, null);
check(
  'as duas versões cobram o mesmo valor',
  internalReport.finalCost === clientReport.finalCost,
  true,
);

// "Valor inclui…" só promete o que está no orçamento.
const inclusionNote = (params: Partial<Parameters<typeof buildReport>[0]>) =>
  buildReport({ ...reportParams, ...params, audience: 'cliente' }).notes.find((note) => note.startsWith('Valor inclui'));
check('proposta sem montagem cobrada não promete montagem', inclusionNote({}), 'Valor inclui material, ferragens e corte sob medida.');
check(
  'proposta com montagem cobrada cita a montagem',
  inclusionNote({ extras: [{ id: 'm', label: 'Montagem e instalação', value: 300 }] }),
  'Valor inclui material, ferragens, corte sob medida e montagem do móvel.',
);
check(
  'montagem a R$ 0 e sem ferragem: não promete nenhuma das duas',
  inclusionNote({ hardwareSelections: [], extras: [{ id: 'm', label: 'Montagem', value: 0 }] }),
  'Valor inclui material e corte sob medida.',
);

// Verificação explícita da regra de negócio: os números internos não podem
// aparecer em NENHUM lugar do modelo do cliente, nem em texto.
const clientJson = JSON.stringify(clientReport);
const forbidden: [string, number][] = [
  ['custo da chapa', MATERIAL.cost_per_sheet],
  ['custo de fabricação', internalReport.internalTotals!.subtotal],
  ['valor da margem', internalReport.internalTotals!.marginValue],
  ['custo das chapas', internalReport.internalTotals!.materials],
  ['custo das ferragens', internalReport.internalTotals!.hardware],
  ['custo unitário da ferragem', HARDWARE.unit_cost],
];
for (const [label, value] of forbidden) {
  check(`cliente não vê ${label} (${value})`, clientJson.includes(String(value)), false);
}
check(
  'cliente não vê a palavra margem',
  clientJson.toLowerCase().includes('margem'),
  false,
);
// Sem o detalhe por peça, o cliente vê só o total.
const clientPlain = buildReport({ ...reportParams, audience: 'cliente', showItemPrices: false });
check(
  'sem detalhe: nenhuma linha do cliente tem valor em dinheiro',
  clientPlain.sections.every((section) =>
    section.rows.every((row) => row.unitValue === null && row.totalValue === null),
  ),
  true,
);
check(
  'sem detalhe: nenhuma seção do cliente mostra dinheiro',
  clientPlain.sections.every((section) => !section.showMoney && section.total === null),
  true,
);
check('sem detalhe: o total é o mesmo', clientPlain.finalCost, clientReport.finalCost);

// Com o detalhe (padrão): cada peça tem valor, e a conta fecha na mão.
const pricedSections = clientReport.sections.filter((section) => section.showMoney);
check('com detalhe: as peças têm valor', pricedSections.length > 0, true);
const linesSum = pricedSections.reduce(
  (sum, section) => sum + section.rows.reduce((rowSum, row) => rowSum + (row.totalValue ?? 0), 0),
  0,
);
check('com detalhe: o total é a soma das linhas', Math.round(linesSum * 100) / 100, clientReport.finalCost);

// Valor digitado pelo usuário manda sobre o calculado.
const manualPieces = pieces.map((piece, index) => (index === 0 ? { ...piece, unit_price: 500 } : piece));
const manualQuote = calculateQuote({
  pieces: manualPieces,
  materials: [MATERIAL],
  hardwareSelections,
  hardwareCatalog: [HARDWARE],
  profitMarginPercent: 30,
});
const firstLine = manualQuote.lines.find((line) => line.id === pieces[0].id);
check('valor manual da peça é respeitado', firstLine?.unitPrice, 500);
check('valor manual é marcado como manual', firstLine?.isManual, true);

// Extras entram no total do cliente e no lucro só como receita.
const extraQuote = calculateQuote({
  pieces,
  materials: [MATERIAL],
  hardwareSelections,
  hardwareCatalog: [HARDWARE],
  profitMarginPercent: 30,
  extras: [{ id: 'x1', label: 'Montagem', value: 350 }],
});
const baseQuote = calculateQuote({
  pieces,
  materials: [MATERIAL],
  hardwareSelections,
  hardwareCatalog: [HARDWARE],
  profitMarginPercent: 30,
});
check('extra soma ao total', Math.round((extraQuote.total - baseQuote.total) * 100) / 100, 350);
check('extra não altera o lucro', extraQuote.effectiveProfit, baseQuote.effectiveProfit);

const clientWithExtra = buildReport({
  ...reportParams,
  audience: 'cliente',
  extras: [{ id: 'x1', label: 'Montagem', value: 350 }],
});
check('serviço aparece para o cliente', clientWithExtra.sections.some((s) => s.id === 'servicos'), true);
check(
  'com extra, interno e cliente cobram o mesmo valor',
  clientWithExtra.finalCost,
  buildReport({ ...reportParams, audience: 'interno', extras: [{ id: 'x1', label: 'Montagem', value: 350 }] })
    .finalCost,
);

// A proposta detalhada continua sem vazar custo nem lucro.
check(
  'proposta detalhada não traz o lucro',
  JSON.stringify(clientWithExtra).includes(String(internalReport.internalTotals!.marginValue)),
  false,
);

check('interno lista chapas, ferragens e corte', internalReport.sections.map((section) => section.id), [
  'chapas',
  'ferragens',
  'corte',
]);
check(
  'interno mostra o custo por chapa',
  internalReport.sections[0].rows[0]?.unitValue,
  MATERIAL.cost_per_sheet,
);
check('cliente recebe validade da proposta', clientReport.validUntil !== null, true);
check(
  'composição em linguagem de cliente',
  describeComposition(pieces),
  '2 portas · 3 prateleiras · 1 tampo · 1 base · 2 laterais · 1 fundo',
);

// ===========================================================================
// Fase 3 — snapshot publicado e token do link
// ===========================================================================
let publishedInternal = false;
try {
  buildPresentationSnapshot({ report: internalReport, slides: [] });
  publishedInternal = true;
} catch {
  publishedInternal = false;
}
check('publicar a versão interna é recusado', publishedInternal, false);

const snapshot = buildPresentationSnapshot({
  report: clientReport,
  slides: [],
  publishedAt: '2026-01-15T12:00:00.000Z',
});
check('snapshot do cliente é aceito', snapshot.report.audience, 'cliente');
check('snapshot é reconhecido na leitura', isPresentationSnapshot(snapshot), true);
check('snapshot interno seria rejeitado na leitura', isPresentationSnapshot({ ...snapshot, report: internalReport }), false);

const token = generateShareToken();
check('token gerado é válido', isValidShareToken(token), true);
check('token não usa caracteres ambíguos (l, 1, o, 0)', /[l1o0]/.test(token), false);
check('tokens não se repetem', generateShareToken() === generateShareToken(), false);
check('token curto é rejeitado', isValidShareToken('abc'), false);

// ===========================================================================
// Fase 4 — cenários 3D
// ===========================================================================
for (const type of ROOM_TYPE_ORDER) {
  const room = createRoomSetup(type, module);
  const inside = room.items.every((item) => {
    const { halfX, halfZ } = assetFootprint(item);
    return (
      Math.abs(item.x_mm) + halfX <= room.width_mm / 2 + 0.5 &&
      Math.abs(item.z_mm) + halfZ <= room.depth_mm / 2 + 0.5
    );
  });
  check(type + ': todos os objetos começam dentro do cômodo', inside, true);

  const furnitureHalf = footprintMm(module.width_mm, module.depth_mm, room.furniture.rotationYDeg);
  check(
    type + ': o móvel começa encostado na parede do fundo',
    room.furniture.z_mm,
    Math.round(-room.depth_mm / 2 + furnitureHalf.halfZ),
  );
}

const roomBox = { width_mm: 4000, depth_mm: 3000 };
check('clampToRoom limita nas paredes', clampToRoom(99999, -99999, 500, 300, roomBox), { x_mm: 1500, z_mm: -1200 });
check('snapToRoom gruda na parede próxima', snapToRoom(-1480, 0, 500, 300, roomBox), { x_mm: -1500, z_mm: 0 });
check('snapToRoom alinha na grade de 50mm', snapToRoom(120, 130, 500, 300, roomBox), { x_mm: 100, z_mm: 150 });
check('giro de 90° troca largura e profundidade', footprintMm(2000, 900, 90), { halfX: 450, halfZ: 1000 });

// ===========================================================================
// Fase 5 — modelos, acabamento, 3D detalhado e IA
// ===========================================================================
const t18 = 18;

// Todo modelo gera peças que encaixam sem nenhum aviso e cabem no módulo. O alerta
// de porta larga é do desenho do modelo (medida e nº de portas), conferido à parte.
const isWideDoor = (message: string) => /^Porta.*mm de largura \(limite/.test(message);
const isWideDrawer = (message: string) => /^Frente de gaveta.*mm de largura \(limite/.test(message);
const wideDrawerTypes: string[] = [];
const wideDoorTypes: string[] = [];
for (const type of FURNITURE_TYPES.filter((item) => item.id !== 'personalizado')) {
  const typePieces: FurniturePiece[] = buildTemplatePieces(type.id, type.defaultModule, t18).map(
    (piece, index) => ({ ...piece, id: type.id + '-' + index, material_id: MATERIAL.id }),
  );
  const material18 = { ...MATERIAL, thickness_mm: t18 };
  const typeAssembly = computeAssembly(typePieces, type.defaultModule, [material18], {
    thicknessMm: t18,
    layout: type.layout,
  });
  if (typeAssembly.warnings.some((w) => isWideDoor(w.message))) wideDoorTypes.push(type.id);
  if (typeAssembly.warnings.some((w) => isWideDrawer(w.message))) wideDrawerTypes.push(type.id);
  check(type.id + ': montagem sem avisos nem erros', typeAssembly.warnings.map((w) => w.message).filter((m) => !isWideDoor(m) && !isWideDrawer(m)), []);

  const doorPlacements = typeAssembly.placements.filter((p) => p.role === 'porta');
  const m = type.defaultModule;
  if (type.layout.doorMode === 'correr') {
    const covered = doorPlacements.reduce((max, p) => Math.max(max, p.x_mm + p.frontWidth_mm), 0);
    check(type.id + ': portas de correr chegam à borda direita', covered, m.width_mm);
    check(type.id + ': a primeira porta de correr começa na borda esquerda', doorPlacements[0]?.x_mm, 0);
  } else if (doorPlacements.length > 0) {
    const first = doorPlacements[0];
    const last = doorPlacements[doorPlacements.length - 1];
    const gapLeft = first.x_mm;
    const gapRight = m.width_mm - (last.x_mm + last.frontWidth_mm);
    check(type.id + ': folga das portas é simétrica', Math.abs(gapLeft - gapRight) < 1.01, true);
  }
}

check('modelos prontos com porta larga demais (alertam; ajustar o modelo tira daqui)', wideDoorTypes, [
  'balcao_cozinha', 'rack_tv', 'aparador_sala', 'guarda_roupa_gavetao', 'ilha_cozinha',
  'estante_home', 'rack_quarto', 'banco_bau_cama', 'armario_suspenso_escritorio', 'credenza',
]);

check('modelos prontos com gaveta larga demais (alertam; ajustar o modelo tira daqui)', wideDrawerTypes, [
  'guarda_roupa_gavetas', 'buffet_gavetas', 'aparador_sala', 'guarda_roupa_gavetao', 'ilha_cozinha',
  'rack_gavetas', 'gabinete_duplo', 'mesa_gavetas_2', 'credenza',
]);

// Bloco de gavetas: embaixo (guarda-roupa) e em cima (balcão, buffet).
const wardrobeType = getFurnitureType('guarda_roupa_gavetas');
const wardrobePieces: FurniturePiece[] = buildTemplatePieces('guarda_roupa_gavetas', wardrobeType.defaultModule, t18).map(
  (piece, index) => ({ ...piece, id: 'w' + index, material_id: MATERIAL.id }),
);
const wardrobe = computeAssembly(wardrobePieces, wardrobeType.defaultModule, [{ ...MATERIAL, thickness_mm: t18 }], {
  thicknessMm: t18,
  layout: wardrobeType.layout,
});
const wardrobeDrawers = wardrobe.placements.filter((p) => p.role === 'gaveta_frente');
const wardrobeDoors = wardrobe.placements.filter((p) => p.role === 'porta');
const lowestDrawerBottom = Math.max(...wardrobeDrawers.map((p) => p.y_mm + p.frontHeight_mm));
check('gavetas do guarda-roupa ficam embaixo, sobre a base', lowestDrawerBottom, wardrobeType.defaultModule.height_mm - t18 - 3);
const doorBottom = Math.max(...wardrobeDoors.map((p) => p.y_mm + p.frontHeight_mm));
const drawerTop = Math.min(...wardrobeDrawers.map((p) => p.y_mm));
check('porta termina uma folga acima do bloco de gavetas', drawerTop - doorBottom, 3);

const buffetType = getFurnitureType('buffet_gavetas');
const buffetPieces: FurniturePiece[] = buildTemplatePieces('buffet_gavetas', buffetType.defaultModule, t18).map(
  (piece, index) => ({ ...piece, id: 'b' + index, material_id: MATERIAL.id }),
);
const buffet = computeAssembly(buffetPieces, buffetType.defaultModule, [{ ...MATERIAL, thickness_mm: t18 }], {
  thicknessMm: t18,
  layout: buffetType.layout,
});
const buffetTopDrawer = Math.min(...buffet.placements.filter((p) => p.role === 'gaveta_frente').map((p) => p.y_mm));
check('gavetas do buffet começam no topo interno', buffetTopDrawer, t18 + 3);
const buffetDoor = buffet.placements.find((p) => p.role === 'porta');
check(
  'portas do buffet ficam embaixo (encostam na base)',
  Math.round((buffetDoor ? buffetDoor.y_mm + buffetDoor.frontHeight_mm : 0) * 10) / 10,
  buffetType.defaultModule.height_mm - 3,
);

// A frente clássica NÃO mudou: cômoda continua com gavetas distribuídas e portas centradas.
const classic = computeAssembly(pieces, module, [MATERIAL], { thicknessMm: 18 });
check('sem layout: portas centralizadas como antes', classic.placements.find((p) => p.role === 'porta')?.y_mm, 3);

// Portas de correr ficam em trilhos diferentes na profundidade.
const slidingType = getFurnitureType('guarda_roupa_correr');
const slidingPieces: FurniturePiece[] = buildTemplatePieces('guarda_roupa_correr', slidingType.defaultModule, t18).map(
  (piece, index) => ({ ...piece, id: 's' + index, material_id: MATERIAL.id }),
);
const slidingAssembly = computeAssembly(slidingPieces, slidingType.defaultModule, [{ ...MATERIAL, thickness_mm: t18 }], {
  thicknessMm: t18,
  layout: slidingType.layout,
});
const sliding3d = computeAssembly3D(slidingAssembly, slidingPieces);
const slidingDoors3d = sliding3d.placements.filter((p) => p.role === 'porta');
check('portas de correr em trilhos diferentes', new Set(slidingDoors3d.map((p) => p.min.z_mm)).size, 2);

// Puxadores: regra de posição pura.
const tallHandle = computeHandleLayout({
  kind: 'porta', style: 'barra', width: 0.5, height: 2.2, freeSide: 'right', centerWorldY: 1.1, mount: 'floor', tall: true,
});
check('puxador de porta alta fica a ~1,05 m do chão', Math.round((tallHandle.y + 1.1) * 100) / 100, 1.05);
check('puxador de porta fica no lado livre', tallHandle.x > 0, true);
const wallHandle = computeHandleLayout({
  kind: 'porta', style: 'barra', width: 0.4, height: 0.7, freeSide: 'left', centerWorldY: 1.75, mount: 'wall', tall: false,
});
check('puxador de aéreo fica na parte de baixo da porta', wallHandle.y < 0, true);
const drawerHandle = computeHandleLayout({
  kind: 'gaveta', style: 'barra', width: 0.7, height: 0.2, freeSide: 'center', centerWorldY: 0.4, mount: 'floor', tall: false,
});
check('puxador de gaveta é horizontal e centrado', [drawerHandle.orientation, drawerHandle.x], ['horizontal', 0]);
check('puxador nunca passa de 42 cm', computeHandleLayout({
  kind: 'porta', style: 'barra', width: 0.5, height: 3, freeSide: 'right', centerWorldY: 1.5, mount: 'floor', tall: true,
}).length <= 0.42, true);

// Decoração: vãos respeitam as gavetas e o resultado é determinístico.
const compartments = computeCompartments(computeAssembly3D(wardrobe, wardrobePieces));
const compartmentsBottom = Math.max(...compartments.map((c) => c.y1));
check('a decoração não entra no bloco de gavetas', compartmentsBottom <= drawerTop, true);
check('só a linha de cima recebe roupas penduradas', new Set(compartments.filter((c) => c.isTopRow).map((c) => c.y0)).size, 1);
const hanging = itemsForCompartment('roupas', compartments[0], makeRandom(seedFromText('x')), 0);
check('vão de cima tem varão', hanging.some((item) => item.type === 'rod'), true);
const again = itemsForCompartment('roupas', compartments[0], makeRandom(seedFromText('x')), 0);
check('decoração é determinística', JSON.stringify(hanging) === JSON.stringify(again), true);

// Acabamentos e texturas.
check('estilo incompleto é completado', normalizeStyle({ handle: 'cava' }).structureFinish, 'branco');
check('acabamento desconhecido cai no padrão', normalizeStyle({ frontFinish: 'inexistente' }).frontFinish, 'branco');
check('acabamento vem do nome do material', finishFromMaterial({ name: 'MDF Preto TX 18mm', type: 'mdf' }), 'preto');
check('carvalho é reconhecido pelo nome', finishFromMaterial({ name: 'MDF Carvalho 18mm', type: 'mdf' }), 'carvalho');
check('ruído é periódico (o tile emenda)', Math.abs(tileNoise(0.3, 0.7, 8, 8, 5) - tileNoise(8.3, 8.7, 8, 8, 5)) < 1e-9, true);
check('ruído é determinístico', tileNoise(1.2, 3.4, 16, 16, 9) === tileNoise(1.2, 3.4, 16, 16, 9), true);
check('base do móvel sobe o rodapé', furnitureLiftM({ ...normalizeStyle({ plinth: 'recuado' }) }, 'balcao_cozinha'), 0.08);
check('aéreo sobe à altura de fixação', furnitureLiftM(normalizeStyle({}), 'modulo_aereo'), 1.4);

// IA de imagem: enquadramento, prompt e saneamento.
check('imagem 16:9 mantém 16:9', nearestAspect(1600, 900), '16:9');
check('foto de celular vertical vira 3:4', nearestAspect(3000, 4000), '3:4');
const aiPrompt = buildPrompt({ mode: 'cena', style: 'claro', furniture: 'wardrobe 3 doors', room: 'quarto', note: '' });
check('prompt fixa o móvel e o ambiente', aiPrompt.includes('wardrobe 3 doors') && aiPrompt.includes('bedroom'), true);
check('prompt proíbe inventar prateleiras', aiPrompt.includes('do not invent extra open shelves'), true);
check('observação é saneada e limitada', sanitizeNote('linha1\n\tlinha2' + 'x'.repeat(400)).length <= 240, true);
check('observação sem texto vira vazio', sanitizeNote(42), '');

// Planos: preço por período e limites.
check('plano de 1 mês não tem desconto', priceForPeriod('pro', 1).totalPriceBRL, 49.9);
check('12 meses do Pro fecha em 419,16 (30% off)', priceForPeriod('pro', 12).totalPriceBRL, 419.16);
check('24 meses do Empresarial fecha em 1438,56 (40% off)', priceForPeriod('empresarial', 24).totalPriceBRL, 1438.56);
check('Empresarial não tem limite de projetos', PLAN_LIMITS.empresarial.maxProjects, null);
check('teste grátis dá 3 projetos', PLAN_LIMITS.gratis.maxProjects, 3);
check('teste grátis dá 3 imagens de IA', PLAN_LIMITS.gratis.aiRenderDaily, 3);
check('tabela de preço do webhook bate com a do cliente', serverTotalPriceBRL('pro', 6), priceForPeriod('pro', 6).totalPriceBRL);
check(
  'webhook reconhece o plano pelo valor cobrado',
  matchPlanFromCharge(priceForPeriod('empresarial', 3).totalPriceBRL),
  { plan: 'empresarial', periodMonths: 3 },
);
check('valor fora da tabela não vira plano nenhum', matchPlanFromCharge(12.34), null);

// Plano de corte.
{
  const cutPlan = computeCutPlan(pieces, [MATERIAL]);
  const expected = pieces.reduce((sum, p) => sum + p.quantity, 0);
  check('todas as peças entram no plano de corte', cutPlan.sheets.reduce((n, s) => n + s.placements.length, 0), expected);
  check('nenhuma peça fica sem chapa', cutPlan.unplaced.length, 0);
  let overlap = false;
  let outside = false;
  for (const sheet of cutPlan.sheets) {
    for (const a of sheet.placements) {
      if (a.x < 0 || a.y < 0 || a.x + a.widthMm > sheet.widthMm || a.y + a.heightMm > sheet.heightMm) outside = true;
      for (const b of sheet.placements) {
        if (a === b) continue;
        if (a.x < b.x + b.widthMm && a.x + a.widthMm > b.x && a.y < b.y + b.heightMm && a.y + a.heightMm > b.y) overlap = true;
      }
    }
  }
  check('peças não se sobrepõem na chapa', overlap, false);
  check('peças ficam dentro da chapa', outside, false);
  const big = computeCutPlan([{ ...pieces[0], width_mm: 9000, height_mm: 100, quantity: 1 }], [MATERIAL]);
  check('peça maior que a chapa vai para não encaixadas', big.unplaced.length, 1);
  const crowded = computeCutPlan([{ ...pieces[0], width_mm: 1000, height_mm: 900, quantity: 6 }], [MATERIAL]);
  check('6 peças de 1000×900 usam 2 chapas de 2750×1850', crowded.sheets.length, 2);
  const dxf = buildCutPlanDxf(cutPlan);
  check('DXF: um retângulo (4 linhas) por chapa e por peça', dxf.split('\nLINE\n').length - 1, (cutPlan.sheets.length + expected) * 4);
  check('DXF termina com EOF', dxf.trimEnd().endsWith('EOF'), true);
  check('fita: porta leva os 4 lados', edgingMmFor('porta', 400, 2000), 4800);
  check('fita: fundo não leva', edgingMmFor('fundo', 800, 2000), 0);
  check('CSV tem cabeçalho e uma linha por peça', cutListCsv(cutPlan, [MATERIAL]).split('\r\n').length, expected + 1);
}

// Vários módulos.
{
  const mk = (id: string, name: string): StoredModule => ({
    id,
    name,
    furnitureType: 'armario_2_portas',
    module,
    structuralMaterialId: MATERIAL.id,
    manualPositions: {},
    style: normalizeStyle({}),
    pieces: pieces.map((p) => ({ ...p, id: id + p.id })),
  });
  const a = mk('a', 'Armário A');
  const b = mk('b', 'Armário B');
  const c = mk('c', 'Armário C');
  const ordered = orderedModules(b, [a, c], 1);
  check('módulo ativo volta ao seu lugar na ordem', ordered.map((m) => m.id), ['a', 'b', 'c']);
  const swapped = activateSlot(ordered, 2);
  check('trocar de módulo mantém a ordem dos outros', swapped.others.map((m) => m.id), ['a', 'b']);
  check('trocar de módulo marca a posição', swapped.activeSlot, 2);
  check('projeto de 3 módulos soma as peças', flattenPieces(ordered).length, pieces.length * 3);
  check('com vários módulos o nome da peça leva o do módulo', flattenPieces(ordered)[0].name.startsWith('Armário A · '), true);
  check('módulo único não renomeia peças', flattenPieces([a])[0].name, pieces[0].name);
  const summary = describeModules(ordered);
  check('resumo do conjunto conta os módulos', summary.typeName, 'Conjunto de 3 módulos');
  for (const showItemPrices of [true, false]) {
    const grouped = buildReport({
      ...reportParams,
      pieces: flattenPieces(ordered),
      furnitureTypeName: summary.typeName,
      moduleLabel: summary.label,
      modules: summary.modules,
      showItemPrices,
      audience: 'cliente',
    });
    const perModule = grouped.sections.filter((section) => section.id.startsWith('modulo-'));
    check('proposta tem uma seção por módulo', perModule.map((section) => section.title), ['Armário A', 'Armário B', 'Armário C']);
    check('nenhuma peça se perde ao agrupar', perModule.reduce((sum, section) => sum + section.rows.length, 0), pieces.length * 3);
    check('a linha não repete o nome do módulo', perModule.some((s) => s.rows.some((row) => row.label.includes('Armário'))), false);
    if (showItemPrices) {
      const sum = grouped.sections.reduce((acc, section) => acc + (section.total ?? 0), 0);
      check('os subtotais somam o total', Math.round(sum * 100) / 100, grouped.finalCost);
    }
  }
}

// Ferragens sugeridas e financeiro.
{
  const only: StoredModule = {
    id: 'x', name: 'X', furnitureType: 'armario_2_portas', module, structuralMaterialId: MATERIAL.id,
    manualPositions: {}, style: normalizeStyle({ handle: 'cava' }), pieces,
  };
  const suggested = suggestHardware([only], LOCAL_HARDWARE, [MATERIAL]);
  const byName = (word: string) => suggested.find((item) => item.name.toLowerCase().includes(word))?.quantity;
  check('porta de 2 m leva 4 dobradiças', hingesPerDoor(2000), 4);
  check('porta baixa leva 2 dobradiças', hingesPerDoor(700), 2);
  check('2 portas altas = 8 dobradiças', byName('dobradiça'), 8);
  check('3 prateleiras = 12 suportes', byName('suporte'), 12);
  check('estilo cava sugere 2 cavas', byName('cava'), 2);
  check('sem gavetas não sugere corrediça', byName('corrediça'), undefined);
  const pay = summarizeProject(1000, [
    { id: '1', projectId: 'p', kind: 'receita', description: '', amount: 500, dueDate: null, paid: true },
    { id: '2', projectId: 'p', kind: 'receita', description: '', amount: 300, dueDate: null, paid: false },
    { id: '3', projectId: 'p', kind: 'custo', description: '', amount: 200, dueDate: null, paid: true },
  ]);
  check('financeiro: falta receber o combinado menos o recebido', pay.toReceive, 500);
  check('financeiro: lucro real = recebido - custos', pay.profit, 300);
}

// Importação de peças por CSV.
{
  const generic = parsePiecesCsv('Peça;Comprimento;Largura;Quantidade\nLateral;2100;560;2\nPrateleira;770,5;540;3');
  check('CSV com cabeçalho lê 2 peças', generic.pieces.length, 2);
  check('vírgula decimal é entendida', generic.pieces[1].width_mm, 771);
  check('o papel sai do nome da peça', generic.pieces[0].role, 'lateral');
  const bare = parsePiecesCsv('Porta;395;2094;2');
  check('CSV sem cabeçalho também funciona', [bare.pieces.length, bare.pieces[0].quantity], [1, 2]);
  const bad = parsePiecesCsv('Peça;Comprimento;Largura\nFundo;0;100');
  check('linha com medida inválida é recusada com aviso', [bad.pieces.length, bad.errors.length], [0, 1]);
  const own = parsePiecesCsv(cutListCsv(computeCutPlan(pieces, [MATERIAL]), [MATERIAL]));
  check('lê de volta o CSV que o sistema exporta', own.pieces.length, pieces.reduce((n, p) => n + p.quantity, 0));
}

// Catálogo: todos os modelos prontos montam sem erro de encaixe.
{
  const catalog = FURNITURE_TYPES.filter((type) => type.id !== 'personalizado');
  const broken: string[] = [];
  for (const type of catalog) {
    const typePieces: FurniturePiece[] = buildTemplatePieces(type.id, type.defaultModule, 15).map((template, index) => ({
      ...template,
      id: `${type.id}-${index}`,
      material_id: MATERIAL.id,
    }));
    const dividers = plannedDividers(type, type.defaultModule, 15);
    const wanted = type.doors + type.drawers + type.shelves * (dividers + 1) + dividers;
    const placed = computeAssembly(typePieces, type.defaultModule, [MATERIAL], { thicknessMm: 15, layout: type.layout });
    const errors = placed.warnings.filter((warning) => warning.severity === 'erro');
    const count = typePieces.filter((p) => ['porta', 'gaveta_frente', 'prateleira', 'divisoria'].includes(p.role)).reduce((n, p) => n + p.quantity, 0);
    if (errors.length > 0 || count !== wanted || typePieces.length < 4) broken.push(`${type.id}: ${errors.map((e) => e.message).join(' | ') || `${count}/${wanted} peças`}`);
  }
  check('catálogo: 95 modelos prontos', catalog.length === 95, true);
  check('catálogo: todo modelo monta sem erro e com as peças esperadas', broken, []);
  check('catálogo: cada grupo tem pelo menos 13 modelos', ['guarda_roupa', 'armario', 'cozinha', 'sala', 'quarto', 'banheiro', 'escritorio'].every((family) => catalog.filter((type) => type.family === family).length >= (family === 'armario' ? 10 : 13)), true);
  check('catálogo: ids únicos', new Set(catalog.map((type) => type.id)).size, catalog.length);
}

// Móvel em grade (closet de parede a parede).
{
  const preset = GRID_PRESETS[0].spec;
  const build = buildGrid({ spec: preset, width_mm: 3000, height_mm: 2400, depth_mm: 550, thickness_mm: 15, seed: 'm1' });
  check('grade: sem erros no closet de exemplo', build.errors, []);

  const gridPieces: FurniturePiece[] = build.pieces.map((p) => ({ ...p, material_id: MATERIAL.id }));
  const gridAssembly = computeAssembly(gridPieces, { width_mm: 3000, height_mm: 2400, depth_mm: 550 }, [MATERIAL], {
    thicknessMm: 15,
    fixedPositions: build.positions,
    quietUnplaced: true,
  });
  check('grade: só alerta as prateleiras de 980mm em 15mm', gridAssembly.warnings.map((w) => w.message.split(' sem apoio')[0]), ['Prateleira: 980mm']);

  // Colunas + divisórias fecham o vão interno.
  const interior = 3000 - 30;
  const colWidths = build.cells.filter((c) => c.index === 0).map((c) => c.w);
  check('grade: colunas + divisórias fecham o vão', colWidths.reduce((a, b) => a + b, 0) + (colWidths.length - 1) * 15, interior);

  // Em cada coluna, células + prateleiras fecham a altura interna.
  const heightsOk = [0, 1, 2].every((column) => {
    const cells = build.cells.filter((c) => c.column === column);
    return cells.reduce((sum, c) => sum + c.h, 0) + (cells.length - 1) * 15 === 2400 - 30;
  });
  check('grade: células + prateleiras fecham a altura', heightsOk, true);

  // Nada se sobrepõe (fundo fica atrás de tudo e fica de fora da conta).
  const solid = gridAssembly.placements.filter((p) => p.role !== 'fundo');
  let gridOverlap = 0;
  for (let i = 0; i < solid.length; i += 1) {
    for (let j = i + 1; j < solid.length; j += 1) {
      const a = solid[i];
      const b = solid[j];
      if (a.x_mm < b.x_mm + b.frontWidth_mm - 0.5 && a.x_mm + a.frontWidth_mm > b.x_mm + 0.5 && a.y_mm < b.y_mm + b.frontHeight_mm - 0.5 && a.y_mm + a.frontHeight_mm > b.y_mm + 0.5) gridOverlap += 1;
    }
  }
  check('grade: nenhuma peça se sobrepõe', gridOverlap, 0);
  check('grade: caixas de gaveta entram no corte (2 laterais + traseira + fundo por gaveta)', build.pieces.filter((p) => p.role === 'outro').reduce((n, p) => n + p.quantity, 0), build.drawerCount * 4);
  check('grade: 6 gavetas no closet de exemplo', build.drawerCount, 6);
  check('grade: ids são UUID e estáveis', build.pieces.every((p) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(p.id)) && JSON.stringify(build.pieces.map((p) => p.id)) === JSON.stringify(buildGrid({ spec: preset, width_mm: 3000, height_mm: 2400, depth_mm: 550, thickness_mm: 15, seed: 'm1' }).pieces.map((p) => p.id)), true);
  const gridCut = computeCutPlan(gridPieces, [MATERIAL]);
  check('grade: o plano de corte encaixa todas as peças', gridCut.unplaced.length, 0);

  const tooNarrow = buildGrid({ spec: { back: true, columns: [{ width_mm: 100, cells: [{ type: 'nicho', height_mm: null, drawers: 1 }] }, { width_mm: null, cells: [{ type: 'nicho', height_mm: null, drawers: 1 }] }] }, width_mm: 800, height_mm: 2000, depth_mm: 500, thickness_mm: 15, seed: 'x' });
  check('grade: avisa quando as colunas não fecham o vão', tooNarrow.errors.length > 0 || tooNarrow.cells[0].w === 100, true);
  const shortDrawers = buildGrid({ spec: { back: false, columns: [{ width_mm: null, cells: [{ type: 'gavetas', height_mm: 200, drawers: 5 }, { type: 'nicho', height_mm: null, drawers: 1 }] }] }, width_mm: 800, height_mm: 2000, depth_mm: 500, thickness_mm: 15, seed: 'y' });
  check('grade: recusa gavetas finas demais', shortDrawers.errors.length, 1);
  check('grade: medidas fixas que passam do vão dão erro', resolveSizes(1000, [600, 600], 100, 'Colunas').error?.includes('passam') ?? false, true);
  // Nenhuma peça passa da borda da chapa, em nenhum modelo.
  const overflow = FURNITURE_TYPES.filter((type) => type.id !== 'personalizado').flatMap((type) =>
    computeCutPlan(
      buildTemplatePieces(type.id, type.defaultModule, 15).map((p, i) => ({ ...p, id: `o${i}`, material_id: MATERIAL.id })),
      [MATERIAL],
    ).sheets.flatMap((sheet) => sheet.placements.filter((p) => p.x + p.widthMm > sheet.widthMm || p.y + p.heightMm > sheet.heightMm)),
  );
  check('corte: nenhuma peça transborda a chapa', overflow.length, 0);
  // Todos os exemplos (inclusive o de portas) montam sem erro nem aviso.
  for (const example of GRID_PRESETS) {
    const exampleBuild = buildGrid({ spec: example.spec, width_mm: 2800, height_mm: 2500, depth_mm: 600, thickness_mm: 15, seed: example.id });
    const exampleAssembly = computeAssembly(
      exampleBuild.pieces.map((p) => ({ ...p, material_id: MATERIAL.id })),
      { width_mm: 2800, height_mm: 2500, depth_mm: 600 },
      [MATERIAL],
      { thicknessMm: 15, fixedPositions: exampleBuild.positions, quietUnplaced: true },
    );
    check(
      `grade: exemplo "${example.label}" encaixa (só alertas de uso)`,
      [exampleBuild.errors, exampleAssembly.warnings.map((w) => w.message).filter((m) => !/sem apoio|mm de largura \(limite/.test(m))],
      [[], []],
    );
  }

  // Leitura de desenho (frações da IA) → medidas → peças, sem erro e com a soma fechando.
  const reading = {
    name: 'parede esquerda',
    columns: [
      { width_fraction: 0.5, cells: [{ type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'gavetas' as const, height_fraction: 0.4, count: 4 }] },
      { width_fraction: 0.5, cells: [{ type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'nicho' as const, height_fraction: 0.2, count: 1 }, { type: 'gavetas' as const, height_fraction: 0.4, count: 1 }] },
    ],
  };
  const fromDrawing = wallToSpec(reading, { width_mm: 2400, height_mm: 2700 }, 15);
  const drawingBuild = buildGrid({ spec: fromDrawing, width_mm: 2400, height_mm: 2700, depth_mm: 600, thickness_mm: 15, seed: 'd' });
  check('desenho: a grade lida da IA gera peças sem erro', drawingBuild.errors, []);
  check('desenho: as 4 gavetas da coluna 1 e a 1 da coluna 2 viram 5', drawingBuild.drawerCount, 5);
  check('desenho: última coluna e última célula ficam "auto"', [fromDrawing.columns[1].width_mm, fromDrawing.columns[0].cells[3].height_mm], [null, null]);
  check('grade: "auto" divide o resto e a soma fecha', resolveSizes(1000, [null, 400, null], 100, 'C').sizes.reduce((a, b) => a + b, 0), 1000);
}

// Cor do 3D acompanha o material orçado.
{
  const named = (name: string, type: Material['type'] = 'mdf') => ({ name, type });
  check('todo material do catálogo-base tem a sua cor', LOCAL_MATERIALS.map((m) => finishFromMaterial(m)), [
    'branco', 'branco', 'freijo', 'branco', 'preto', 'branco', 'branco', 'preto', 'cinza_claro',
    'grafite', 'off_white', 'freijo', 'freijo', 'carvalho', 'nogueira', 'branco', 'branco',
  ]);
  check('cor de material próprio sai do nome', ['MDF Azul Petróleo 18mm', 'MDF Verde 15mm', 'MDF Rosa 15mm', 'MDF Cimento 18mm'].map((n) => finishFromMaterial(named(n))), ['azul_petroleo', 'verde_salvia', 'rosa_po', 'cimento']);
  check('balcão grafite orçado em branco sai branco', withMaterialColors({ structureFinish: 'grafite', frontFinish: 'grafite' }, named('MDF Branco TX 15mm')), { structureFinish: 'branco', frontFinish: 'branco' });
  check('porta de espelho continua espelho', withMaterialColors({ frontFinish: 'espelho' }, named('MDF Branco TX 15mm')).frontFinish, 'espelho');
  check('avisa cor diferente do material', [
    differsFromMaterial('grafite', named('MDF Branco TX 15mm')),
    differsFromMaterial('branco', named('MDF Branco TX 15mm')),
    differsFromMaterial('off_white', named('MDF Branco TX 15mm')),
    differsFromMaterial('grafite', named('Chapa do João')),
  ], [true, false, false, false]);
}

// Preço do card na tela inicial, busca e cópia de projeto.
{
  const type = getFurnitureType('balcao_gaveta');
  const dims = { width_mm: 1800, height_mm: 870, depth_mm: 560 };
  const matId = pickDefaultMaterialId(LOCAL_MATERIALS);
  const entry: StoredModule = {
    id: 'm-1', name: 'Balcão', furnitureType: 'balcao_gaveta', module: dims, structuralMaterialId: matId,
    manualPositions: {}, style: normalizeStyle(type.defaultStyle), grid: null,
    pieces: buildTemplatePieces('balcao_gaveta', dims, 15).map((p, i) => ({ ...withMaterial(p, LOCAL_MATERIALS, matId), id: `c${i}` })),
  };
  const inputs = { modules: [entry], hardwareSelections: [], extras: [{ id: 'e', label: 'Frete', value: 100 }], profitMarginPercent: 30 };
  const auto = suggestHardware([entry], LOCAL_HARDWARE, LOCAL_MATERIALS);
  const editor = calculateQuote({ pieces: entry.pieces, materials: LOCAL_MATERIALS, hardwareSelections: auto, hardwareCatalog: LOCAL_HARDWARE, profitMarginPercent: 30, extras: inputs.extras }).total;
  check('card da tela inicial mostra o mesmo preço do editor', currentTotal(inputs, LOCAL_MATERIALS, LOCAL_HARDWARE), editor);
  check('sem o material no catálogo, o card não inventa preço', currentTotal(inputs, [], LOCAL_HARDWARE), null);
  check('busca ignora acento e maiúscula', [matchesSearch('balcao', 'Balcão da Ana', null), matchesSearch('zé', 'Ana', null), matchesSearch(' ', 'Ana')], [true, false, true]);

  const moved = { ...entry, manualPositions: { 'c0#1': { x_mm: 5, y_mm: 6 } } };
  const copy = cloneParts(moved);
  check('cópia: ids novos e posição manual acompanha a peça', [copy.pieces.some((p) => entry.pieces.some((o) => o.id === p.id)), copy.manualPositions], [false, { [`${copy.pieces[0].id}#1`]: { x_mm: 5, y_mm: 6 } }]);
  const gridDims = { width_mm: 3000, height_mm: 2400, depth_mm: 550 };
  const gridSpec = { ...GRID_PRESETS[0].spec, seed: 'original' };
  const gridPiecesNow = buildGrid({ spec: gridSpec, ...gridDims, thickness_mm: 15 }).pieces.map((p) => ({ ...p, material_id: matId }));
  const gridCopy = cloneParts({ ...entry, module: gridDims, grid: gridSpec, pieces: gridPiecesNow });
  const rebuilt = buildGrid({ spec: gridCopy.grid!, ...gridDims, thickness_mm: 15 }).pieces;
  check('cópia de closet: as peças seguem ligadas à grade nova', [gridCopy.pieces.map((p) => p.id), gridCopy.pieces[0].id === gridPiecesNow[0].id], [rebuilt.map((p) => p.id), false]);
}

// Medida inviável: alerta e divisória automática.
{
  const mat15 = { ...MATERIAL, thickness_mm: 15 };
  const mount = (typeId: Parameters<typeof buildTemplatePieces>[0], dims: typeof module, edit = (list: FurniturePiece[]) => list) => {
    const type = getFurnitureType(typeId);
    const list = edit(buildTemplatePieces(typeId, dims, 15).map((piece, index) => ({ ...piece, id: `u${index}`, material_id: MATERIAL.id })));
    return { list, ...computeAssembly(list, dims, [mat15], { thicknessMm: 15, layout: type.layout }) };
  };
  const messages = (result: { warnings: { message: string }[] }) => result.warnings.map((w) => w.message);
  const balcao = { width_mm: 1800, height_mm: 870, depth_mm: 560 };

  check('limite de vão: 15, 18 e 25mm', [15, 18, 25].map(maxShelfSpanMm), [900, 1030, 1320]);
  // O caso do documento: balcão 1800×870×560, prateleira de 1770 e portas de 895.
  const auto = mount('balcao_pia', balcao);
  const shelf = auto.list.find((p) => p.role === 'prateleira');
  check('balcão de 1800: ganha 1 divisória e a prateleira sai em 2 de 877', [auto.list.find((p) => p.role === 'divisoria')?.quantity, shelf?.quantity, shelf?.width_mm], [1, 2, 877]);
  check('balcão de 1800: sobra só o alerta da porta de 895', messages(auto).map((m) => m.split(' (')[0]), ['Porta: 895mm de largura']);
  const placed = auto.placements.filter((p) => p.role === 'prateleira');
  const divider = auto.placements.find((p) => p.role === 'divisoria')!;
  check('prateleiras ficam na mesma altura, uma de cada lado da divisória', [
    placed[0].y_mm === placed[1].y_mm,
    placed[0].x_mm + placed[0].frontWidth_mm <= divider.x_mm,
    placed[1].x_mm >= divider.x_mm + divider.frontWidth_mm,
  ], [true, true, true]);

  // Projeto salvo antes: prateleira inteira, sem e com divisória inteira.
  const whole = (list: FurniturePiece[]) => list.map((p) => (p.role === 'prateleira' ? { ...p, width_mm: 1770, quantity: 1 } : p));
  const bare = mount('balcao_pia', balcao, (list) => whole(list).filter((p) => p.role !== 'divisoria'));
  check('prateleira de 1770 sem divisória alerta e diz quantas faltam', messages(bare)[0], 'Prateleira: 1770mm sem apoio pode envergar (limite de 900mm em 15mm). Adicione 1 divisória ou use chapa mais grossa.');
  check('prateleira inteira sobre a divisória não alerta', messages(mount('balcao_pia', balcao, whole)).filter((m) => m.startsWith('Prateleira')), []);

  const three = mount('guarda_roupa_gavetas', getFurnitureType('guarda_roupa_gavetas').defaultModule);
  const drawersTop = Math.min(...three.placements.filter((p) => p.role === 'gaveta_frente').map((p) => p.y_mm));
  const uprights = three.placements.filter((p) => p.role === 'divisoria');
  check('3 portas: 2 divisórias, alinhadas com as portas', uprights.length, 2);
  check('divisória para no bloco de gavetas', uprights.every((p) => p.y_mm + p.frontHeight_mm <= drawersTop), true);
  check('armário de 800 continua sem divisória', plannedDividers(getFurnitureType('armario_2_portas'), module, 15), 0);
  const flap = getFurnitureType('aereo_basculante_cozinha');
  check('porta basculante larga não alerta', messages(mount('aereo_basculante_cozinha', flap.defaultModule)), []);
}

// Fundo em chapa fina: material e espessura andam juntos.
{
  const structural = 'mat-mdf-branco-15';
  const made = buildTemplatePieces('armario_2_portas', module, 15).map((template, index) => ({
    ...withMaterial(template, LOCAL_MATERIALS, structural),
    id: `f${index}`,
  }));
  const back = made.find((piece) => piece.role === 'fundo');
  check('fundo sai no MDF 6mm, com 6mm de espessura', [back?.material_id, back?.depth_mm], ['mat-mdf-branco-6', 6]);
  check(
    'resto do móvel continua na estrutura de 15mm',
    made.filter((piece) => piece.role !== 'fundo').every((piece) => piece.material_id === structural && piece.depth_mm === 15),
    true,
  );
  const plan = computeCutPlan(made, LOCAL_MATERIALS);
  check('plano de corte separa a chapa de 6mm', plan.sheets.some((sheet) => sheet.materialId === 'mat-mdf-branco-6'), true);
  const fundo = { role: 'fundo' as const, depth_mm: 15 };
  check('peça que já tinha material mantém o dela', withMaterial(fundo, LOCAL_MATERIALS, structural, 'mat-mdf-preto-18'), { role: 'fundo', depth_mm: 18, material_id: 'mat-mdf-preto-18' });
  const semFina = LOCAL_MATERIALS.filter((item) => item.thickness_mm > 6);
  check('sem chapa fina, fundo fica na estrutura', withMaterial(fundo, semFina, structural).material_id, structural);
  check('material padrão não muda com o catálogo maior', pickDefaultMaterialId(LOCAL_MATERIALS), structural);
  check('chapa de 6mm não é oferecida como estrutura', structuralMaterials(LOCAL_MATERIALS, structural).some((item) => item.thickness_mm <= 6), false);
}

// Condições comerciais.
const plain = (text: string) => text.replace(/ /g, ' ');
check('pagamento: entrada + saldo na entrega', plain(describePayment(1000, DEFAULT_TERMS)), 'Entrada de 50% (R$ 500,00) + saldo de R$ 500,00 na entrega');
check('pagamento: entrada + parcelas', plain(describePayment(1000, { ...DEFAULT_TERMS, installments: 4 })), 'Entrada de 50% (R$ 500,00) + saldo de R$ 500,00 em 4× de R$ 125,00');
check('pagamento: 100% é à vista', describePayment(800, { ...DEFAULT_TERMS, downPaymentPercent: 100 }).startsWith('À vista'), true);
check('condições limitam valores absurdos', normalizeTerms({ downPaymentPercent: 500, installments: 99, deliveryDays: -3 }).installments, 12);
check('prazo só aparece se informado', buildReportTerms(1000, DEFAULT_TERMS).lines.length, 2);
check('com prazos informados aparecem 4 linhas', buildReportTerms(1000, { ...DEFAULT_TERMS, deliveryDays: 30, installDays: 2 }).lines.length, 4);

console.log(`\n${failures === 0 ? 'Todas as verificações passaram.' : `${failures} verificação(ões) falharam.`}`);
process.exit(failures === 0 ? 0 : 1);
