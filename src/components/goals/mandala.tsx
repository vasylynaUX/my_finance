"use client";

import { useState } from "react";
import { useGoals } from "@/components/goals/provider";
import { Ui } from "@/components/ui/icons";
import { AREA_COLORS, AREA_HINTS, areaProgress, CENTER, mandalaGrid } from "@/lib/goals";

const AREAS = [0, 1, 2, 3, 5, 6, 7, 8];
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, #17181B)`;

/** Мандала (метод Харади): головна ціль у центрі, 8 напрямів навколо, по 8 кроків у кожному. */
export function Mandala({ year }: { year: number }) {
  const g = useGoals();
  const grid = mandalaGrid(g.mandala, year);
  const [focus, setFocus] = useState(CENTER);
  const main = grid[CENTER][CENTER].text;
  const areaName = (b: number) => grid[CENTER][b].text;

  function cellStyle(b: number, c: Grid[number][number]): React.CSSProperties {
    if (c.kind === "main") return { background: "var(--acc)", color: "#fff", fontWeight: 700 };
    const col = AREA_COLORS[b === CENTER ? c.cell : b];
    if (c.kind === "area") return { background: tint(col, c.text ? 34 : 14), fontWeight: 700 };
    if (c.done) return { background: tint(AREA_COLORS[b], 18), color: "#C9CBD1" };
    return {};
  }

  return (
    <div className="mandala-wrap">
      <div>
        <div className="mandala" aria-label="Мандала цілей">
          {grid.map((block, b) => (
            <button key={b} type="button" className="m-block" aria-pressed={focus === b}
              aria-label={b === CENTER ? `Головна ціль: ${main || "ще не вписано"}` : `Напрям ${areaName(b) || AREAS.indexOf(b) + 1}: відкрити`}
              onClick={() => setFocus(b)}>
              {block.map((c) => (
                <span key={c.cell} className={`m-cell ${c.kind}${c.done ? " done" : ""}`} style={cellStyle(b, c)}>
                  {c.done ? "✓ " : ""}{c.text}
                </span>
              ))}
            </button>
          ))}
        </div>
        <p className="lb" style={{ marginTop: 12 }}>Натисни на блок, щоб заповнити його. Назви напрямів у центрах блоків підставляються самі.</p>
      </div>
      <div className="mandala-side">
        <Focus year={year} block={focus} grid={grid} onOpen={setFocus} />
        <div className="card pad">
          <h3>Прогрес напрямів</h3>
          <ul className="area-list">
            {AREAS.map((b) => {
              const p = areaProgress(g.mandala, year, b);
              return (
                <li key={b}>
                  <button type="button" onClick={() => setFocus(b)} aria-label={`Відкрити напрям ${areaName(b) || AREAS.indexOf(b) + 1}`}>
                    <span className="nm">{areaName(b) || <span className="lb">Напрям {AREAS.indexOf(b) + 1}</span>}</span>
                    <span className="track thin"><span style={{ width: `${p.filled ? (p.done / 8) * 100 : 0}%`, background: AREA_COLORS[b] }} /></span>
                    <span className="lb num">{p.done}/8</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

type Grid = ReturnType<typeof mandalaGrid>;

function Focus({ year, block, grid, onOpen }: { year: number; block: number; grid: Grid; onOpen: (b: number) => void }) {
  const g = useGoals();
  const center = block === CENTER;
  const name = center ? grid[CENTER][CENTER].text || "Головна ціль" : grid[CENTER][block].text || `Напрям ${AREAS.indexOf(block) + 1}`;
  const color = center ? "var(--acc)" : AREA_COLORS[block];
  const p = areaProgress(g.mandala, year, block);
  const save = (b: number, cell: number, text: string, done: boolean) => g.setCell({ year, block: b, cell, text, done }).catch(() => {});

  return (
    <div className="card pad">
      <div className="row">
        <span className="dot" style={{ background: color, width: 12, height: 12 }} />
        <h2 style={{ fontSize: 20 }}>{name}</h2>
        <span className="spacer" />
        {!center ? <span className="lb">{p.done} з 8 кроків</span> : null}
      </div>
      {!center ? <div className="track thin"><div style={{ width: `${(p.done / 8) * 100}%`, background: color }} /></div> : null}
      <div className="m-focus">
        {grid[block].map((c) => {
          // Центр зовнішнього блоку — це назва напряму з центрального блоку.
          const src = c.mirror ? { b: CENTER, cell: block } : { b: block, cell: c.cell };
          const kind = c.kind;
          const label = kind === "main" ? "Головна ціль року" : kind === "area" ? `Напрям ${center ? AREAS.indexOf(c.cell) + 1 : AREAS.indexOf(block) + 1}` : `Крок ${c.cell < CENTER ? c.cell + 1 : c.cell}`;
          const col = kind === "area" ? AREA_COLORS[center ? c.cell : block] : color;
          return (
            <div key={`${block}-${c.cell}`} className={`mf-cell ${kind}${c.done ? " done" : ""}`}
              style={kind === "main" ? { background: "var(--acc-bg)", borderColor: "#4B3F8A" } : kind === "area" ? { background: tint(col, 26), borderColor: tint(col, 50) } : c.done ? { background: tint(color, 16) } : undefined}>
              <CellText key={`${year}-${src.b}-${src.cell}-${c.text}`} value={c.text} label={label}
                placeholder={kind === "main" ? "Головна ціль" : kind === "area" ? `Напр. ${AREA_HINTS[AREAS.indexOf(center ? c.cell : block)]}` : "Крок"}
                onSave={(t) => save(src.b, src.cell, t, c.done)} />
              {kind === "step" && c.text ? (
                <button type="button" className={`mf-done${c.done ? " on" : ""}`} aria-pressed={c.done} aria-label={`Виконано: ${c.text}`}
                  onClick={() => save(block, c.cell, c.text, !c.done)}><Ui k="check" size={14} />{c.done ? "виконано" : "відмітити"}</button>
              ) : null}
              {center && kind === "area" ? (
                <button type="button" className="mf-open" aria-label={`Відкрити напрям ${c.text || AREAS.indexOf(c.cell) + 1}`} onClick={() => onOpen(c.cell)}><Ui k="arrow" size={14} /></button>
              ) : null}
              {!center && c.mirror ? (
                <button type="button" className="mf-open" aria-label="Повернутися до головної цілі" onClick={() => onOpen(CENTER)}><Ui k="left" size={14} /></button>
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="lb" style={{ margin: 0 }}>{center ? "У центрі — головна ціль, навколо — 8 напрямів, які до неї ведуть." : "Навколо напряму — 8 конкретних кроків. Виконаний крок відміть кнопкою під ним."}</p>
    </div>
  );
}

/** Текст клітинки: редагується на місці, зберігається при виході з поля. */
function CellText({ value, label, placeholder, onSave }: { value: string; label: string; placeholder: string; onSave: (t: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <textarea className="mf-text" aria-label={label} placeholder={placeholder} value={text} maxLength={80} rows={3}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { const t = text.trim(); if (t !== value) onSave(t); }}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } if (e.key === "Escape") { setText(value); } }} />
  );
}
