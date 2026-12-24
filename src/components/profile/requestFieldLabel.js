// A profile-change request stores the name of the field it changes ("phone", "bankAccountNumber"). The list on My Profile
// used to print that name as it is stored. These are the labels the profile screens themselves use.
const LABELS = {
  name: 'Name',
  firstName: 'First name',
  lastName: 'Last name',
  gender: 'Gender',
  dateOfBirth: 'Date of birth',
  phone: 'Phone',
  maritalStatus: 'Marital status',
  bloodGroup: 'Blood group',
  address: 'Address',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact phone',
  relationship: 'Relationship',
  bankName: 'Bank name',
  bankAccountNumber: 'Bank account number',
  ifscCode: 'IFSC code',
  panNumber: 'PAN',
  aadhaarNumber: 'Aadhaar number',
  uanNumber: 'UAN',
  pfNumber: 'PF number',
};

/** "bankAccountNumber" -> "Bank account number". A field with no label of its own is spelled out from its name. */
export function requestFieldLabel(fieldName) {
  if (!fieldName) return 'Field';
  if (LABELS[fieldName]) return LABELS[fieldName];
  const words = String(fieldName).replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
