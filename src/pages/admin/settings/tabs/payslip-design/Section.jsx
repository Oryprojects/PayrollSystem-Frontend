import { ChevronDown } from 'lucide-react';
import tabStyles from '../PayslipDesignTab.module.css';

/** Numbered accordion section for the designer's edit form. */
const Section = ({ icon: Icon, step, title, desc, children, open, onToggle }) => (
  <div className={`${tabStyles.section} ${open ? tabStyles.sectionOpen : ''}`}>
    <button type="button" className={tabStyles.sectionHead} onClick={onToggle}>
      <span className={tabStyles.sectionStep}>{step}</span>
      <div className={tabStyles.sectionIconWrap}><Icon size={15} /></div>
      <div className={tabStyles.sectionMeta}>
        <span className={tabStyles.sectionTitle}>{title}</span>
        <span className={tabStyles.sectionDesc}>{desc}</span>
      </div>
      <ChevronDown
        size={15}
        className={`${tabStyles.sectionChevron} ${open ? tabStyles.chevronOpen : ''}`}
      />
    </button>
    {open && <div className={tabStyles.sectionBody}>{children}</div>}
  </div>
);

export default Section;
