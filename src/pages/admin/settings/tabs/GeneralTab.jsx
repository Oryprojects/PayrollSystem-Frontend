import { Building2, MapPin, Phone, Globe, FileText } from 'lucide-react';
import styles from '../../Settings.module.css';
import { fieldError } from '../validators';

const F = ({ label, hint, error, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>
      {children}
      {error && (
        <small style={{ display: 'block', marginTop: 4, color: '#E5484D', fontWeight: 600 }}>
          {error}
        </small>
      )}
    </div>
  </div>
);

const Card = ({ icon: Icon, title, desc, children }) => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.cardIcon}><Icon size={18} /></div>
      <div>
        <p className={styles.cardTitle}>{title}</p>
        <p className={styles.cardDesc}>{desc}</p>
      </div>
    </div>
    <div className={styles.cardBody}>{children}</div>
  </div>
);

export default function GeneralTab({ settings: s, onChange, readOnly }) {
  const set = (field) => (e) => onChange('general', field, e.target.value);

  return (
    <>
      <Card icon={Building2} title="Company Identity" desc="Displayed on payslips and official documents">
        <F label="Company Name" hint="Appears on payslip header" error={fieldError('companyName', s.companyName)}>
          <input className={styles.input} value={s.companyName || ''} onChange={set('companyName')} disabled={readOnly} placeholder="OryFolks Pvt. Ltd." />
        </F>
        <F label="Legal Name" hint="As registered with MCA">
          <input className={styles.input} value={s.legalName || ''} onChange={set('legalName')} disabled={readOnly} placeholder="OryFolks Technologies Pvt. Ltd." />
        </F>
        <F label="Industry">
          <select className={styles.select} value={s.industry || ''} onChange={set('industry')} disabled={readOnly}>
            <option value="">Select Industry</option>
            <option>IT Services and consulting firm</option>
            <option>Software Product</option>
            <option>BPO / KPO</option>
            <option>Manufacturing</option>
            <option>Healthcare</option>
            <option>Education</option>
            <option>Retail</option>
            <option>Finance &amp; Banking</option>
            <option>Other</option>
          </select>
        </F>
        <F label="Financial Year" hint="Indian standard">
          <input className={styles.input} value="April – March (Indian Standard)" disabled />
        </F>
      </Card>

      <Card icon={FileText} title="Tax &amp; Compliance IDs" desc="Printed on payslips and IT filings">
        <F label="PAN Number" error={fieldError('panNumber', s.panNumber)}>
          <input className={styles.input} value={s.panNumber || ''} onChange={set('panNumber')} disabled={readOnly} placeholder="AACCO1234P" maxLength={10} />
        </F>
        <F label="TAN Number" hint="For TDS deductions" error={fieldError('tanNumber', s.tanNumber)}>
          <input className={styles.input} value={s.tanNumber || ''} onChange={set('tanNumber')} disabled={readOnly} placeholder="HYDO81234E" maxLength={10} />
        </F>
        <F label="GSTIN" hint="Optional" error={fieldError('gstin', s.gstin)}>
          <input className={styles.input} value={s.gstin || ''} onChange={set('gstin')} disabled={readOnly} placeholder="22AAAAA0000A1Z5" maxLength={15} />
        </F>
        <F label="CIN" hint="Company Identification Number" error={fieldError('cin', s.cin)}>
          <input className={styles.input} value={s.cin || ''} onChange={set('cin')} disabled={readOnly} placeholder="L17100MH2011PLC222820" maxLength={21} />
        </F>
      </Card>

      <Card icon={MapPin} title="Registered Address" desc="Used on payslip letterhead">
        <F label="Address Line 1">
          <input className={styles.input} value={s.address || ''} onChange={set('address')} disabled={readOnly} placeholder="D.No 25/11/123, Savithri Nagar 3rd Street" />
        </F>
        <F label="Address Line 2">
          <input className={styles.input} value={s.addressLine2 || ''} onChange={set('addressLine2')} disabled={readOnly} placeholder="Vedayapalem" />
        </F>
        <F label="City">
          <input className={styles.input} value={s.city || ''} onChange={set('city')} disabled={readOnly} placeholder="Nellore" />
        </F>
        <F label="State">
          <select className={styles.select} value={s.stateName || 'Andhra Pradesh'} onChange={set('stateName')} disabled={readOnly}>
            {['Andhra Pradesh','Telangana','Tamil Nadu','Karnataka','Maharashtra','Gujarat','Rajasthan','Uttar Pradesh','West Bengal','Delhi'].map(st => (
              <option key={st}>{st}</option>
            ))}
          </select>
        </F>
        <F label="Pincode" error={fieldError('pincode', s.pincode)}>
          <input className={styles.input} value={s.pincode || ''} onChange={set('pincode')} disabled={readOnly} placeholder="524004" maxLength={6} />
        </F>
        <F label="Country">
          <input className={styles.input} value={s.country || 'India'} onChange={set('country')} disabled={readOnly} />
        </F>
      </Card>

      <Card icon={Phone} title="Contact Information" desc="Appears on emails and payslip footer">
        <F label="Email" hint="Official company address" error={fieldError('email', s.email)}>
          <input className={styles.input} type="email" value={s.email || ''} onChange={set('email')} disabled={readOnly} placeholder="info@oryfolks.com" />
        </F>
        <F label="Phone">
          <input className={styles.input} value={s.phone || ''} onChange={set('phone')} disabled={readOnly} placeholder="+91 0861-4500024" />
        </F>
        <F label="Website">
          <div className={styles.inputIconWrap}>
            <span className={styles.inputIcon}><Globe size={14} /></span>
            <input className={styles.input} value={s.website || ''} onChange={set('website')} disabled={readOnly} placeholder="https://www.oryfolks.com" />
          </div>
        </F>
      </Card>
    </>
  );
}
