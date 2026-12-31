import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import common from '../styles/Home.module.css';
import styles from './KeyboardShortcuts.module.css';

const shared = [
  ['Quick actions', 'Ctrl K'],
  ['Open a JSON file', 'Ctrl O'],
  ['Fit diagram', '0'],
  ['Zoom in or out', 'Ctrl + / −'],
  ['Undo', 'Ctrl Z'],
  ['Redo', 'Ctrl Shift Z'],
  ['Clear selection or exit', 'Esc'],
  ['Keyboard shortcuts', '?']
];
const topology = [
  ['Search resources', '/'],
  ['Open first match', 'Enter'],
  ['Filters and saved views', 'Ctrl Shift F'],
  ['Pan the focused minimap', 'Arrows']
];
const planner = [
  ['Find a service in the plan', 'Ctrl F'],
  ['Select tool', 'V'],
  ['Connect tool', 'C'],
  ['Add to selection', 'Shift Click'],
  ['Draw a selection box', 'Shift Drag'],
  ['Select all services', 'Ctrl A'],
  ['Copy services', 'Ctrl C'],
  ['Paste into any plan', 'Ctrl V'],
  ['Duplicate selection', 'Ctrl D'],
  ['Move by one pixel', 'Arrows'],
  ['Move by 20 pixels', 'Shift Arrows'],
  ['Remove selection', 'Delete']
];

function Shortcuts({ title, icon, rows }) {
  return <section>
    <h3><Icon name={icon} size={17}/>{title}</h3>
    <dl>
      {rows.map(([description, keys]) => <div key={description}>
        <dt>{description}</dt>
        <dd>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dd>
      </div>)}
    </dl>
  </section>;
}

export default function KeyboardShortcuts({ onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="keyboard-title"
    onCancel={onClose} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div>
      <header>
        <h2 id="keyboard-title">Keyboard shortcuts</h2>
        <button type="button" aria-label="Close shortcuts" className={common.closeButton} onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <div className={styles.columns}>
        <div>
          <Shortcuts title="Workspace" icon="command" rows={shared}/>
          <Shortcuts title="Topology" icon="network" rows={topology}/>
        </div>
        <Shortcuts title="Planner" icon="grid" rows={planner}/>
      </div>
      <footer>On Mac, use ⌘ in place of Ctrl. Editing a text field keeps its usual shortcuts.</footer>
    </div>
  </dialog>;
}
