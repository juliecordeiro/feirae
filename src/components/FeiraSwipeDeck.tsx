"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bookmark, Heart, X, RotateCcw, ArrowRight } from "lucide-react";
import type { Feira } from "@/lib/types";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/cn";
import { StatusBadge } from "./StatusBadge";

type Dir = "left" | "right";
const THRESHOLD = 90;
const EXIT_MS = 360;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Deck de cartões no estilo "swipe":
 *  arrastar → (direita) salva · ← (esquerda) descarta · toque duplo curte.
 *  Os botões abaixo fazem as mesmas ações (desktop / acessibilidade). */
export function FeiraSwipeDeck({ feiras }: { feiras: Feira[] }) {
  const { toggleSalvo, isSalvo } = useApp();

  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<Dir | null>(null);
  const [curtidas, setCurtidas] = useState<Set<string>>(new Set());
  const [burst, setBurst] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const dragging = useRef(false);
  const startX = useRef(0);
  const dxRef = useRef(0);
  const moved = useRef(false);
  const lastTap = useRef(0);

  const restante = feiras.slice(index);
  const atual = restante[0];
  const proxima = restante[1];

  const notify = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 1400);
  };

  const sair = (dir: Dir) => {
    if (!atual || leaving) return;
    setLeaving(dir);
    if (dir === "right") {
      if (!isSalvo(atual.id)) toggleSalvo(atual.id);
      notify("Salva nos seus favoritos");
    } else {
      notify("Descartada");
    }
    window.setTimeout(() => {
      setIndex((i) => i + 1);
      setLeaving(null);
      setDrag(0);
      dxRef.current = 0;
    }, EXIT_MS);
  };

  const curtir = () => {
    if (!atual) return;
    setCurtidas((s) => new Set(s).add(atual.id));
    setBurst(true);
    window.setTimeout(() => setBurst(false), 650);
    notify("Curtida ❤");
  };

  const rever = () => {
    setIndex(0);
    setDrag(0);
    dxRef.current = 0;
  };

  // ---- gestos (pointer: funciona com mouse e toque) ----
  const onDown = (e: React.PointerEvent) => {
    if (leaving) return;
    dragging.current = true;
    moved.current = false;
    startX.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - startX.current;
    if (Math.abs(dx) > 6) moved.current = true;
    dxRef.current = dx;
    setDrag(dx);
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    const dx = dxRef.current;

    if (!moved.current) {
      // toque simples → detecta toque duplo (curtir)
      const now = Date.now();
      if (now - lastTap.current < 300) {
        curtir();
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
      setDrag(0);
      dxRef.current = 0;
      return;
    }
    if (dx > THRESHOLD) sair("right");
    else if (dx < -THRESHOLD) sair("left");
    else {
      setDrag(0);
      dxRef.current = 0;
    }
  };

  const topStyle: React.CSSProperties = leaving
    ? {
        transform:
          leaving === "right"
            ? "translateX(640px) translateY(-52px) rotate(18deg) scale(1.03)"
            : "translateX(-640px) translateY(52px) rotate(-18deg) scale(0.9)",
        opacity: 0,
        transition: `transform ${EXIT_MS}ms cubic-bezier(.22,.61,.36,1), opacity ${EXIT_MS}ms ease`,
      }
    : {
        transform: `translateX(${drag}px) rotate(${drag / 18}deg)`,
        transition: dragging.current ? "none" : "transform .25s ease",
      };

  const salvarOp = leaving === "right" ? 1 : clamp01(drag / THRESHOLD);
  const descartarOp = leaving === "left" ? 1 : clamp01(-drag / THRESHOLD);

  return (
    <div className="select-none">
      <div className="relative mx-auto h-[420px] w-full max-w-xl lg:h-[440px]">
        {!atual ? (
          <div className="absolute inset-0 grid place-items-center rounded-card border border-dashed border-line bg-surface/60 text-center">
            <div className="space-y-3 px-6">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand">
                <Heart size={30} />
              </div>
              <h3 className="text-lg font-bold text-ink">
                Você viu todas por enquanto
              </h3>
              <p className="text-sm text-muted">
                {curtidas.size > 0
                  ? `${curtidas.size} curtida(s) nesta rodada.`
                  : "Volte mais tarde para novas feiras."}
              </p>
              <button
                type="button"
                onClick={rever}
                className="mx-auto flex items-center gap-2 rounded-pill bg-brand px-5 py-2.5 text-sm font-semibold text-white"
              >
                <RotateCcw size={16} /> Rever feiras
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* cartão de trás (profundidade) */}
            {proxima && (
              <div
                key={`back-${proxima.id}`}
                className="absolute inset-0 scale-[0.94] overflow-hidden rounded-card shadow-card"
                style={{ transform: "translateY(14px) scale(0.94)" }}
                aria-hidden="true"
              >
                <div
                  className="absolute inset-0 bg-brand-tint bg-cover bg-center"
                  style={{ backgroundImage: `url(${proxima.foto})` }}
                />
                <div className="absolute inset-0 bg-black/20" />
              </div>
            )}

            {/* cartão do topo (arrastável) */}
            <div
              key={`top-${atual.id}`}
              className="absolute inset-0 cursor-grab touch-pan-y overflow-hidden rounded-card shadow-card active:cursor-grabbing"
              style={topStyle}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <div
                className="absolute inset-0 bg-brand-tint bg-cover bg-center"
                style={{ backgroundImage: `url(${atual.foto})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />

              {/* flash + selo de confirmação ao sair (salvar/descartar) */}
              {leaving && (
                <>
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0",
                      leaving === "right" ? "bg-brand/40" : "bg-accent/40",
                    )}
                  />
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span
                      className={cn(
                        "grid h-24 w-24 animate-pop place-items-center rounded-full text-white shadow-card",
                        leaving === "right" ? "bg-brand" : "bg-accent",
                      )}
                    >
                      {leaving === "right" ? (
                        <Bookmark size={44} className="fill-white" />
                      ) : (
                        <X size={50} strokeWidth={2.6} />
                      )}
                    </span>
                  </div>
                </>
              )}

              {/* selos de ação ao arrastar */}
              <span
                className="pointer-events-none absolute left-4 top-4 -rotate-12 rounded-xl border-4 border-brand px-3 py-1 text-xl font-extrabold uppercase tracking-wide text-brand"
                style={{ opacity: salvarOp }}
              >
                Salvar
              </span>
              <span
                className="pointer-events-none absolute right-4 top-4 rotate-12 rounded-xl border-4 border-accent px-3 py-1 text-xl font-extrabold uppercase tracking-wide text-accent"
                style={{ opacity: descartarOp }}
              >
                Descartar
              </span>

              <div className="absolute left-3 top-3" style={{ opacity: 1 - Math.max(salvarOp, descartarOp) }}>
                <StatusBadge status={atual.status} withLogo />
              </div>
              {curtidas.has(atual.id) && (
                <div className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-accent text-white shadow-card">
                  <Heart size={18} className="fill-white" />
                </div>
              )}

              {/* coração do toque duplo */}
              {burst && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <Heart
                    size={120}
                    className="animate-pop fill-white text-white drop-shadow-lg"
                  />
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {atual.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-pill bg-accent px-2 py-0.5 text-[11px] font-semibold"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <h3 className="text-2xl font-bold leading-tight">{atual.nome}</h3>
                <p className="text-sm text-white/85">
                  {atual.bairro} · {atual.statusLabel} ·{" "}
                  {atual.distanciaKm.toFixed(1)} km
                </p>
                <Link
                  href={`/feira/${atual.id}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="mt-3 inline-flex items-center gap-1 rounded-pill bg-white/95 px-4 py-2 text-sm font-semibold text-brand-dark"
                >
                  Ver feira <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </>
        )}
      </div>

      {/* botões de ação (equivalem ao swipe) */}
      {atual && (
        <div className="mt-4 flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => sair("left")}
            aria-label="Descartar"
            className="grid h-14 w-14 place-items-center rounded-full border border-line bg-surface text-accent shadow-card transition-transform active:scale-90"
          >
            <X size={26} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            onClick={curtir}
            aria-label="Curtir"
            className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-orange shadow-card transition-transform active:scale-90"
          >
            <Heart
              size={22}
              className={cn(atual && curtidas.has(atual.id) && "fill-orange")}
            />
          </button>
          <button
            type="button"
            onClick={() => sair("right")}
            aria-label="Salvar"
            className="grid h-14 w-14 place-items-center rounded-full bg-brand text-white shadow-card transition-transform active:scale-90"
          >
            <Bookmark size={24} />
          </button>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 mx-auto flex max-w-md justify-center px-5 lg:bottom-8">
          <div className="animate-fade-up rounded-pill bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-card">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
