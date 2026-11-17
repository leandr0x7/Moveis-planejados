import { Composition, staticFile } from 'remotion';
import { FPS, INTRO, OUTRO, Tutorial, duracaoCena } from './Tutorial';
import type { Dados } from './Tutorial';

export function Root() {
  return (
    <Composition
      id="Tutorial"
      component={Tutorial}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={300}
      defaultProps={{ area: 'montar', dados: null as Dados | null }}
      calculateMetadata={async ({ props }) => {
        const dados: Dados = await fetch(staticFile(`${props.area}/cenas.json`)).then((r) => r.json());
        const total = INTRO + OUTRO + dados.cenas.reduce((soma, cena) => soma + duracaoCena(cena), 0);
        return { durationInFrames: total, props: { ...props, dados } };
      }}
    />
  );
}
