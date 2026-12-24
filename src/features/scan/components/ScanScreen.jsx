import styles from './ScanScreen.module.css'

export default function ScanScreen({ email, sourcesChecked = [] }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.sweepLine} />
      <div className={styles.header}>
        <div className={styles.label}>Checking available breach sources</div>
        <div className={styles.target}>{email}</div>
      </div>
      <div className={styles.terminal} aria-live="polite">
        {!sourcesChecked.length && <div className={styles.lineVisible}>Waiting for lookup results…</div>}
        {sourcesChecked.map(source => (
          <div key={source.name} className={styles.lineVisible}>
            <span className={styles.prompt}>{'>'}</span>
            <span className={styles.lineText}>{source.name}</span>
            <span className={source.ok ? styles.ok : styles.failed}>{source.ok ? '✓ Available' : '× Unavailable'}</span>
          </div>
        ))}
      </div>
      <div className={styles.progressWrap}><div className={styles.progressBar} style={{ width: sourcesChecked.length ? '100%' : '35%' }} /></div>
    </div>
  )
}
