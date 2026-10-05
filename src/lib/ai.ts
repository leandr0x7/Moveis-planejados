/**
 * IA da proposta: o texto de apresentação que abre o orçamento.
 *
 * A chamada à IA NÃO sai do navegador: a chave da API não pode morar no
 * frontend. Ela passa pela Edge Function `gerar-proposta` do Supabase (ver
 * `supabase/functions/gerar-proposta`), que só aceita usuário logado.
 *
 * Se a função não estiver publicada, ou falhar, o sistema devolve um texto de
 * modelo — o botão nunca deixa o marceneiro sem resposta. O retorno diz de
 * onde veio o texto, para a tela não vender modelo como se fosse IA.
 */
import { isSupabaseConfigured, supabase } from './supabaseClient';

export interface ProposalTextParams {
  projectName: string;
  clientName: string | null;
  furnitureTypeName: string;
  moduleLabel: string;
  /** Ex.: "2 portas · 3 prateleiras · 1 fundo". */
  composition: string;
  materialName: string;
  businessName: string | null;
  /** Nomes dos ambientes mostrados ao cliente (sala, cozinha…). */
  sceneTitles: string[];
}

export interface ProposalTextResult {
  text: string;
  source: 'ia' | 'modelo';
}

const MAX_FIELD_LENGTH = 200;

function clip(value: string): string {
  return value.trim().slice(0, MAX_FIELD_LENGTH);
}

/** Texto de reserva: sempre disponível e sem inventar nada além dos dados. */
export function buildFallbackProposalText(params: ProposalTextParams): string {
  const greeting = params.clientName ? `Olá, ${clip(params.clientName)}!` : 'Olá!';
  const composition = params.composition
    ? ` Ele é composto por ${params.composition.replace(/ · /g, ', ')}.`
    : '';
  const scenes =
    params.sceneTitles.length > 0
      ? ` Nas imagens a seguir você vê como ele fica no seu ambiente.`
      : '';
  const signature = params.businessName ? `\n\n${clip(params.businessName)}` : '';

  return (
    `${greeting} Preparamos com cuidado o projeto do seu ${params.furnitureTypeName.toLowerCase()}, ` +
    `sob medida (${params.moduleLabel}), em ${params.materialName}.${composition}${scenes} ` +
    `Cada peça é cortada e montada especialmente para o seu espaço, e qualquer ajuste é só falar.` +
    signature
  );
}

export async function generateProposalText(
  params: ProposalTextParams,
): Promise<ProposalTextResult> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('gerar-proposta', {
        body: {
          projectName: clip(params.projectName),
          clientName: params.clientName ? clip(params.clientName) : null,
          furnitureTypeName: clip(params.furnitureTypeName),
          moduleLabel: clip(params.moduleLabel),
          composition: clip(params.composition),
          materialName: clip(params.materialName),
          businessName: params.businessName ? clip(params.businessName) : null,
          sceneTitles: params.sceneTitles.slice(0, 8).map(clip),
        },
      });
      const text = (data as { text?: unknown } | null)?.text;
      if (!error && typeof text === 'string' && text.trim() !== '') {
        return { text: text.trim(), source: 'ia' };
      }
    } catch {
      // Cai no modelo abaixo.
    }
  }
  return { text: buildFallbackProposalText(params), source: 'modelo' };
}
