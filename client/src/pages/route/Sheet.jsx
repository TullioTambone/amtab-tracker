import { useRef } from 'react';

const SNAPS = ['peek', 'half', 'full'];
const heightOf = (snap, parentH) => (snap === 'peek' ? 132 : snap === 'half' ? Math.round(parentH * 0.48) : parentH - 84);

/**
 * Pannello in basso sopra la mappa: si trascina dalla maniglia (o si tocca) tra tre altezze,
 * così la mappa resta visibile mentre si scelgono le soluzioni.
 */
export default function Sheet({ snap, onSnap, header, children }) {
  const ref = useRef(null);
  const drag = useRef(null);

  const onDown = (e) => {
    if (window.matchMedia('(min-width: 900px)').matches) return; // pannello laterale: niente trascinamento
    const el = ref.current;
    drag.current = { y: e.clientY, h: el.offsetHeight, moved: false, parentH: el.parentElement.offsetHeight };
    e.currentTarget.setPointerCapture(e.pointerId);
    el.style.transition = 'none';
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (Math.abs(dy) > 4) d.moved = true;
    ref.current.style.height = `${Math.max(90, Math.min(d.parentH - 84, d.h + dy))}px`;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    const el = ref.current;
    const cur = el.getBoundingClientRect().height;
    el.style.transition = '';
    el.style.height = '';
    if (!d) return;
    if (!d.moved) {
      onSnap(snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'half');
      return;
    }
    let best = snap;
    let bestD = Infinity;
    for (const s of SNAPS) {
      const dist = Math.abs(heightOf(s, d.parentH) - cur);
      if (dist < bestD) { bestD = dist; best = s; }
    }
    onSnap(best);
  };

  return (
    <section ref={ref} className={`rp-sheet ${snap}`} aria-label="Soluzioni">
      <div
        className="rp-sheet-grip"
        role="button"
        tabIndex={0}
        aria-label={snap === 'full' ? 'Riduci il pannello' : 'Espandi il pannello'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSnap(snap === 'full' ? 'half' : 'full'); }}
      >
        <span className="rp-sheet-handle" />
        {header}
      </div>
      <div className="rp-sheet-body">{children}</div>
    </section>
  );
}
