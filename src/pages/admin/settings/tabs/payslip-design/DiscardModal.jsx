import tabStyles from '../PayslipDesignTab.module.css';

/** Confirmation dialog shown when leaving the designer with unsaved edits. */
const DiscardModal = ({ onKeep, onDiscard }) => (
  <div className={tabStyles.discardOverlay}>
    <div className={tabStyles.discardBox}>
      <h3>Discard changes?</h3>
      <p>All unsaved edits will be lost and the form will revert to the last saved state.</p>
      <div className={tabStyles.discardActions}>
        <button className={tabStyles.keepBtn} onClick={onKeep}>Keep Editing</button>
        <button className={tabStyles.discardConfirmBtn} onClick={onDiscard}>Discard Changes</button>
      </div>
    </div>
  </div>
);

export default DiscardModal;
