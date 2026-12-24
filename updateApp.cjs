const fs = require('fs');

let app = fs.readFileSync('src/App.jsx', 'utf8');

app = app.replace("import React from 'react';", "import React from 'react';\nimport { Toaster } from 'react-hot-toast';\nimport PageTransition from './components/common/PageTransition';");

app = app.replace(
  '<NotificationProvider>',
  `<NotificationProvider>
          <Toaster 
            position="top-right"
            toastOptions={{
              duration: 3000,
              success: { style: { background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0' } },
              error: { style: { background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca' } },
              style: { background: '#fff7ed', color: '#9a3412', border: '1px solid #fed7aa' }
            }}
          />`
);

const tags = ['Auth', 'Dashboard', 'AdminProfile', 'UserDashboard', 'UserPayslips', 'UserAttendance', 'UserLoans', 'UserProfile', 'UserSettings', 'UserHelp', 'Employees', 'DraftBox', 'PayRunDetails', 'Payroll', 'EmployeeProfile', 'Approvals', 'Loans', 'Reports', 'Settings', 'Taxes', 'PayslipGenerator', 'BulkPayslipPreview', 'HRDashboard', 'HRProfile', 'HRAttendance', 'ManagerDashboard', 'Team', 'ManagerAttendance', 'ManagerProfile', 'ManagerSettings', 'EmployeeDetail', 'EmployeeWhitelist', 'Placeholder'];

tags.forEach(tag => {
  const regex1 = new RegExp(`<${tag} \\/>`, 'g');
  app = app.replace(regex1, `<PageTransition><${tag} /></PageTransition>`);
  
  const regex2 = new RegExp(`<${tag} ([^>]+)\\/>`, 'g');
  app = app.replace(regex2, `<PageTransition><${tag} $1/></PageTransition>`);
});

fs.writeFileSync('src/App.jsx', app, 'utf8');
console.log('App.jsx updated perfectly!');
