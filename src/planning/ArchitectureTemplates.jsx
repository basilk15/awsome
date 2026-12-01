import { useId, useLayoutEffect, useRef, useState } from 'react';
import styles from '../../styles/Home.module.css';
import { PLANNING_TEMPLATES } from './templates.mjs';

export default function ArchitectureTemplates({ onCreate, onClose, renderServiceIcon }) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  const dismiss = (created) => {
    dialogRef.current.close();
    onClose(created);
  };

  return <dialog ref={dialogRef} className={`${styles.importDialog} ${styles.templateDialog}`}
    aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={(event) => { event.preventDefault(); dismiss(false); }}>
    <h2 id={titleId}>Architecture templates</h2>
    <p id={descriptionId}>Choose a starting point to create a separate architecture in your local library.</p>
    <div className={styles.templateChoices}>
      {PLANNING_TEMPLATES.map((template) => <button key={template.id} type="button" className={styles.templateChoice}
        onClick={() => {
          const issue = onCreate(template);
          if (issue) setError(issue);
          else dismiss(true);
        }}>
        <strong>{template.name}</strong>
        <span className={styles.templateIcons} aria-hidden="true">
          {template.services.map(([id, serviceKey]) => <span key={id}>{renderServiceIcon(serviceKey)}</span>)}
        </span>
        <span>{template.description}</span>
      </button>)}
    </div>
    {error ? <p className={styles.templateError} role="alert">{error}</p> : null}
    <div className={styles.dialogActions}>
      <button className={styles.secondaryBtn} type="button" onClick={() => dismiss(false)}>Cancel</button>
    </div>
  </dialog>;
}
