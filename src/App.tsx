/**
 * Rotas da aplicação.
 *
 *   /          editor, atrás do login
 *   /entrar    tela de login (redireciona para o editor quando já há sessão)
 *   /p/:token  apresentação do cliente — pública, sem login e sem WebGL
 *
 * A página do cliente fica fora do `AuthGate` de propósito: ele recebe um link
 * por WhatsApp e precisa abrir direto, sem criar conta.
 */
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGate } from './components/AuthGate';
import { FurnitureBuilder } from './components/FurnitureBuilder';

const Apresentacao = lazy(() => import('./pages/Apresentacao'));
const Portfolio = lazy(() => import('./pages/Portfolio'));

// Bancada de teste visual do 3D: só existe em desenvolvimento.
const Harness = import.meta.env.DEV ? lazy(() => import('./dev/Harness')) : null;

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <AuthGate>
              <FurnitureBuilder />
            </AuthGate>
          }
        />
        <Route
          path="/entrar"
          element={
            <AuthGate>
              <Navigate to="/" replace />
            </AuthGate>
          }
        />
        <Route
          path="/p/:token"
          element={
            <Suspense
              fallback={
                <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">
                  Abrindo apresentação…
                </div>
              }
            >
              <Apresentacao />
            </Suspense>
          }
        />
        <Route
          path="/portfolio/:slug"
          element={
            <Suspense fallback={null}>
              <Portfolio />
            </Suspense>
          }
        />
        {Harness ? (
          <Route
            path="/__harness"
            element={
              <Suspense fallback={null}>
                <Harness />
              </Suspense>
            }
          />
        ) : null}
        {import.meta.env.DEV ? <Route path="/__builder" element={<FurnitureBuilder />} /> : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
