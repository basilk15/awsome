import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Popover from './Popover.jsx';
import styles from './CanvasTools.module.css';

export function LayoutMenu({ onArrange, onReset, onRestore, canUndo, canRedo, labels, onToggleLabels, above, className }) {
  return <Popover label="Arrange layout" className={className} align="right" above={above}
    trigger={<><Icon name="layout"/><span>Layout</span><Icon name="chevronDown" size={14}/></>}>
    {close => <>
      <strong>Arrange all {onReset ? 'resources' : 'services'}</strong>
      {[
        ['vertical', 'Top to bottom', 'layout'],
        ['horizontal', 'Left to right', 'arrowRight'],
        ['grid', 'Compact grid', 'grid'],
        ...(onReset ? [['reset', 'Original layout', 'refresh']] : [])
      ].map(([key, label, icon]) => <button key={key} type="button" onClick={() => {
        close();
        if (key === 'reset') onReset();
        else onArrange(key);
      }}><Icon name={icon}/>{label}</button>)}
      {onRestore && <><hr/>
        <button type="button" disabled={!canUndo} title="Undo layout change (Ctrl+Z)" onClick={() => { close(); onRestore(false); }}>
          <Icon name="undo"/>Undo layout change
        </button>
        <button type="button" disabled={!canRedo} title="Redo layout change (Ctrl+Shift+Z)" onClick={() => { close(); onRestore(true); }}>
          <Icon name="redo"/>Redo layout change
        </button>
      </>}
      {onToggleLabels && <><hr/>
        <button type="button" aria-pressed={labels} onClick={onToggleLabels}>
          <Icon name={labels ? 'check' : 'link'}/>Connection labels
        </button>
      </>}
    </>}
  </Popover>;
}

function Minimap({ cy, services, graph }) {
  const canvas = useRef(null);
  const transform = useRef(null);
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface.getContext('2d');
    let frame;
    let dirty = true;
    // Only redraw the resource layer after a layout or filter change. Panning
    // large scans updates just the viewport rectangle.
    const base = document.createElement('canvas');
    base.width = surface.width;
    base.height = surface.height;
    const layer = base.getContext('2d');
    function draw() {
      frame = null;
      if (cy.destroyed()) return;
      if (dirty) {
        const nodes = cy.nodes(':visible');
        const { x1, y1, w, h } = nodes.boundingBox({ includeLabels: false, includeOverlays: false });
        const scale = Math.min((base.width - 24) / Math.max(1, w), (base.height - 24) / Math.max(1, h));
        const left = (base.width - w * scale) / 2 - x1 * scale;
        const top = (base.height - h * scale) / 2 - y1 * scale;
        transform.current = { left, top, scale };
        layer.clearRect(0, 0, base.width, base.height);
        nodes.forEach(node => {
          const { x, y } = node.position();
          layer.fillStyle = services[node.data('type')]?.fallbackColor || '#8b94b3';
          layer.beginPath();
          layer.roundRect(left + (x - 112) * scale, top + (y - 38) * scale, Math.max(2, 224 * scale), Math.max(2, 76 * scale), 4);
          layer.fill();
        });
        dirty = false;
      }
      ctx.clearRect(0, 0, surface.width, surface.height);
      ctx.drawImage(base, 0, 0);
      const { left, top, scale } = transform.current;
      const view = cy.extent();
      ctx.beginPath();
      ctx.rect(left + view.x1 * scale, top + view.y1 * scale, view.w * scale, view.h * scale);
      ctx.strokeStyle = getComputedStyle(surface).getPropertyValue('--accent');
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#716aff20';
      ctx.fill();
    }
    function schedule(event) {
      if (event.type === 'position') dirty = true;
      frame ??= requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    cy.on('viewport position resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      cy.off('viewport position resize', schedule);
    };
  }, [cy, services, graph]);

  function navigate(event) {
    if (!transform.current || cy.destroyed()) return;
    const { left, top, scale } = transform.current;
    const bounds = canvas.current.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) * canvas.current.width / bounds.width - left) / scale;
    const y = ((event.clientY - bounds.top) * canvas.current.height / bounds.height - top) / scale;
    cy.stop().pan({ x: cy.width() / 2 - x * cy.zoom(), y: cy.height() / 2 - y * cy.zoom() });
  }

  return <canvas ref={canvas} className={styles.map} width="360" height="224" tabIndex={0}
    aria-label="Topology map. Drag or use arrow keys to pan." onPointerDown={event => {
      event.currentTarget.setPointerCapture(event.pointerId);
      navigate(event);
    }} onPointerMove={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) navigate(event);
    }} onKeyDown={event => {
      const direction = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
      if (!direction) return;
      event.preventDefault();
      cy.stop().panBy({ x: direction[0] * cy.width() / 4, y: direction[1] * cy.height() / 4 });
    }}/>;
}

export default function CanvasTools({ cy, graph, services, expanded, toggleExpanded, ...layout }) {
  const [map, setMap] = useState(false);
  return <div className={styles.tools}>
    {map && cy && <Minimap cy={cy} graph={graph} services={services}/>}
    <LayoutMenu {...layout} above className={styles.button}/>
    <button type="button" onClick={() => setMap(!map)} className={styles.button} aria-pressed={map}
      aria-label="Toggle minimap" title="Toggle minimap"><Icon name="map" size={17}/></button>
    <button type="button" onClick={toggleExpanded} className={styles.button} aria-pressed={expanded}
      aria-label={expanded ? 'Exit expanded view' : 'Expand canvas'} title={expanded ? 'Exit expanded view (Esc)' : 'Expand canvas'}>
      <Icon name={expanded ? 'close' : 'expand'} size={17}/>
    </button>
  </div>;
}
