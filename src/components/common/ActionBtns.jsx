import React from 'react';

const s = {
  saveBtn: {
    display:'inline-flex', alignItems:'center', gap:6,
    padding:'10px 22px', background:'#1C3A6E', color:'#fff',
    border:'none', borderRadius:8, cursor:'pointer', fontWeight:700,
    fontSize:'0.88rem', transition:'background 0.2s',
  },
  cancelBtn: {
    display:'inline-flex', alignItems:'center', gap:6,
    padding:'10px 18px', background:'#f8fafc', color:'#64748b',
    border:'1px solid #e2e8f0', borderRadius:8, cursor:'pointer',
    fontWeight:600, fontSize:'0.88rem', transition:'0.2s',
  }
};

export function SaveBtn({ onClick, saving, label = "Save Changes", icon = "save" }) {
  return (
    <button onClick={onClick} disabled={saving} style={{...s.saveBtn, opacity:saving?0.7:1}}>
      <span className="material-icons" style={{fontSize:16}}>{saving?'hourglass_empty':icon}</span>
      {saving?'Saving…':label}
    </button>
  );
}

export function ActionBtns({ isEditing, onEdit, onCancel, onSave, saving, editLabel = "Edit", saveLabel = "Save Changes" }) {
  if (!isEditing) {
    return (
      <button onClick={onEdit} style={{...s.cancelBtn, color:'#1E3A5F', borderColor:'#1E3A5F', fontWeight:700}}>
        <span className="material-icons" style={{fontSize:16}}>edit</span>
        {editLabel}
      </button>
    );
  }
  return (
    <div style={{display:'flex',gap:10}}>
      <button onClick={onSave} disabled={saving} style={{...s.saveBtn, opacity:saving?0.7:1}}>
        <span className="material-icons" style={{fontSize:16}}>{saving?'hourglass_empty':'save'}</span>
        {saving?'Saving…':saveLabel}
      </button>
      <button onClick={onCancel} disabled={saving} style={s.cancelBtn}>
        <span className="material-icons" style={{fontSize:16}}>close</span>
        Cancel
      </button>
    </div>
  );
}

// Just raw buttons for standalone usage
export function StandardSaveBtn({ onClick, disabled, label, icon="save", type="button" }) {
    return (
        <button type={type} onClick={onClick} disabled={disabled} style={{...s.saveBtn, opacity:disabled?0.7:1}}>
            {icon && <span className="material-icons" style={{fontSize:16}}>{icon}</span>}
            {label}
        </button>
    );
}

export function StandardCancelBtn({ onClick, disabled, label="Cancel" }) {
    return (
        <button onClick={onClick} disabled={disabled} style={s.cancelBtn}>
             <span className="material-icons" style={{fontSize:16}}>close</span>
            {label}
        </button>
    );
}
