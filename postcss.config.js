import { fileURLToPath } from 'node:url';

// O Tailwind v4 procura as classes usadas a partir da pasta em que o processo
// foi iniciado. `base` fixa a pasta do projeto, para o CSS sair completo mesmo
// quando o servidor é disparado de outro diretório (ferramentas de preview).
const base = fileURLToPath(new URL('.', import.meta.url));

export default {
  plugins: {
    '@tailwindcss/postcss': { base },
    autoprefixer: {},
  },
};
