export const CURRENT_PAY_RUN = {
  month: 'May 2024',
  status: 'In Progress',
  employees: 1308,
  netPay: 7573313.00,
  tax: 1138000.00,
  grossPay: 8711313.00,
};

export const DEDUCTION_SUMMARY = {
  professionalTax: 200.00,
  pfEmployee: 1800.00,
  esiEmployee: 135.00,
  totalDeductions: 2135.00,
};

export const EMPLOYEE_SUMMARY = {
  activeEmployees: 1308,
  inactive: 42,
  newHires: 8,
  exits: 3,
};

export const ACTION_ITEMS = [
  { id: 1, label: 'Approve Payroll', icon: 'check_circle' },
  { id: 2, label: 'Record Payments', icon: 'attach_money' },
  { id: 3, label: 'Send Payslips', icon: 'receipt' },
];

export const TODO_TASKS = [
  { id: 1, label: 'HR Reimbursement Claim(s)', status: 'Pending Approval', overdue: true },
  { id: 2, label: 'QA Proof of Investment(s)', status: 'Pending Approval', overdue: false },
  { id: 3, label: 'Submit Tax Forms', status: 'Overdue', overdue: true }, // Logic inferred
];

export const COST_DATA = [
  { month: 'Jan', cost: 125000 },
  { month: 'Feb', cost: 135000 },
  { month: 'Mar', cost: 130000 },
  { month: 'Apr', cost: 150000 },
  { month: 'May', cost: 158000 },
];

export const EMPLOYEES = [
  { id: 'EMP001', name: 'Arjun Mehta', role: 'Software Engineer', dept: 'Engineering', joinDate: '2023-01-15', status: 'Active', salary: 1200000 },
  { id: 'EMP002', name: 'Priya Sharma', role: 'HR Manager', dept: 'Human Resources', joinDate: '2022-11-01', status: 'Active', salary: 1500000 },
  { id: 'EMP003', name: 'Rohan Gupta', role: 'Product Designer', dept: 'Design', joinDate: '2023-03-10', status: 'Inactive', salary: 1100000 },
  { id: 'EMP004', name: 'Sneha Patel', role: 'QA Engineer', dept: 'Engineering', joinDate: '2023-02-20', status: 'Active', salary: 900000 },
  { id: 'EMP005', name: 'Vikram Singh', role: 'DevOps Engineer', dept: 'Engineering', joinDate: '2021-06-15', status: 'Active', salary: 1800000 },
  { id: 'EMP006', name: 'Anjali Nair', role: 'Content Strategist', dept: 'Marketing', joinDate: '2023-04-01', status: 'Active', salary: 950000 },
  { id: 'EMP007', name: 'Karthik Reddy', role: 'Frontend Developer', dept: 'Engineering', joinDate: '2022-08-10', status: 'Active', salary: 1300000 },
  { id: 'EMP008', name: 'Mira Kapoor', role: 'Finance Analyst', dept: 'Finance', joinDate: '2021-12-05', status: 'Inactive', salary: 1400000 },
  { id: 'EMP009', name: 'Rahul Verma', role: 'Marketing Manager', dept: 'Marketing', joinDate: '2020-05-20', status: 'Active', salary: 2000000 },
  { id: 'EMP010', name: 'Deepa Iyer', role: 'Recruiter', dept: 'Human Resources', joinDate: '2023-01-05', status: 'Active', salary: 800000 },
  { id: 'EMP011', name: 'Sanjay Kumar', role: 'Backend Developer', dept: 'Engineering', joinDate: '2022-03-15', status: 'Active', salary: 1600000 },
  { id: 'EMP012', name: 'Neha Chowdary', role: 'UX Researcher', dept: 'Design', joinDate: '2023-05-12', status: 'Active', salary: 1150000 },
  { id: 'EMP013', name: 'Amit Joshi', role: 'Sales Executive', dept: 'Sales', joinDate: '2023-02-01', status: 'Active', salary: 700000 },
  { id: 'EMP014', name: 'Kavita Rao', role: 'Sales Manager', dept: 'Sales', joinDate: '2021-09-10', status: 'Active', salary: 1800000 },
  { id: 'EMP015', name: 'Rajesh Krishnan', role: 'System Admin', dept: 'IT', joinDate: '2020-11-20', status: 'Active', salary: 1000000 },
];



export const ATTENDANCE_RECORDS = [
  { id: 1, name: 'Sarah Johnson', avatar: 'SJ', color: 'blue', present: 22, absent: 2, late: 1, halfDay: 0, percentage: '91.7%' },
  { id: 2, name: 'Michael Chen', avatar: 'MC', color: 'purple', present: 23, absent: 1, late: 0, halfDay: 1, percentage: '94.0%' },
  { id: 3, name: 'Emily Rodriguez', avatar: 'ER', color: 'indigo', present: 24, absent: 0, late: 2, halfDay: 0, percentage: '100.0%' },
  { id: 4, name: 'David Kim', avatar: 'DK', color: 'orange', present: 21, absent: 3, late: 1, halfDay: 1, percentage: '86.0%' },
];

export const APPROVAL_REQUESTS = [
  { id: 1, type: 'Payroll', title: 'May 2024 Pay Run', requester: 'Sanjay Kumar (Payroll Officer)', date: '2024-06-01', status: 'Pending', severity: 'High' },
  { id: 3, type: 'Expense', title: 'Travel Reimbursement - Sales Team', requester: 'Kavita Rao', date: '2024-05-28', status: 'Pending', severity: 'Low' },
];

export const USER_STATS = {
  currentSalary: { gross: 12000, net: 10200, basic: 7200, hra: 2400, allowances: 2400 },

  hoursWorked: "45.58 hrs",
  ytdEarnings: 10200
};

export const USER_SALARY_TREND = [
  { month: 'Aug', gross: 12000, net: 10000 },
  { month: 'Sep', gross: 12200, net: 10150 },
  { month: 'Oct', gross: 12200, net: 10200 },
  { month: 'Nov', gross: 12800, net: 10600 },
  { month: 'Dec', gross: 13400, net: 11000 },
  { month: 'Jan', gross: 12000, net: 10200 }
];
