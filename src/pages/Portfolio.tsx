/**
 * Portfólio público do marceneiro: `/portfolio/:slug`.
 * Mostra só imagens e nomes dos trabalhos que ele escolheu publicar — nada de
 * preço nem de dados de cliente — e o contato para pedir orçamento.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SLUG_PATTERN, fetchPortfolio } from '../lib/profileStore';
import type { PortfolioData } from '../lib/profileStore';

export function Portfolio() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<PortfolioData | null | 'carregando'>('carregando');

  useEffect(() => {
    let cancelled = false;
    if (!slug || !SLUG_PATTERN.test(slug)) {
      setData(null);
      return;
    }
    fetchPortfolio(slug)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (data === 'carregando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">
        Abrindo portfólio…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-center">
        <p className="text-base font-semibold text-slate-700">Portfólio não encontrado.</p>
      </div>
    );
  }

  const phone = data.business.phone.replace(/\D/g, '');

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 px-6 py-8 text-white">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-2xl font-bold">{data.business.name || 'Portfólio'}</h1>
          {data.business.city ? <p className="mt-1 text-sm text-slate-300">{data.business.city}</p> : null}
          {phone ? (
            <a
              href={`https://wa.me/55${phone}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
            >
              Pedir orçamento no WhatsApp
            </a>
          ) : null}
        </div>
      </header>

      <main className="mx-auto mt-8 max-w-5xl px-6">
        {data.items.length === 0 ? (
          <p className="text-center text-sm text-slate-500">Ainda não há trabalhos publicados.</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((item, index) => (
              <li key={`${item.title}-${index}`} className="overflow-hidden rounded-xl bg-white shadow-sm">
                {item.image ? (
                  <img src={item.image} alt={item.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                ) : null}
                <div className="p-4">
                  <p className="font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.furniture}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

export default Portfolio;
