const XLSX = require('xlsx');

const headers = [
  "S.No", "Month", "Year", "Pay Date", "Emp Code", "Employee Name", "Department",
  "Total Days", "Present Days", "LOP Days",
  "Basic Salary", "HRA", "Dearness Allowance", "Conveyance Allowance",
  "Medical Allowance", "Special Allowance", "Performance Allowance",
  "Arrears", "Bonus", "GROSS SALARY",
  "PF", "Prof Tax", "TDS", "ESI", "Health Insurance",
  "LOP Amount", "Loan EMI", "TOTAL DEDUCTIONS",
  "NET PAY", "Bank Name", "Account Number", "IFSC Code"
];

function buildRow(month, year, payDate) {
  return [
    1, month, year, payDate, "EMP-2024-001", "Siva Kumar Chundru", "Engineering",
    26, 25, 1,
    30000.0, 12000.0, 5000.0, 1600.0, 1250.0, 3500.0, 0.0,
    0.0, 0.0, 53350.0,
    3600.0, 200.0, 2500.0, 0.0, 0.0,
    1154.0, 0.0, 7454.0,
    45896.0, "HDFC Bank", "12345678901234", "HDFC0001234"
  ];
}

function buildWorkbook(month, year, payDate, filename) {
  const aoa = [
    ["Payroll Statement - OFPS"],
    ["Company Monthly Payroll"],
    ["Sections"],
    ["Headers"],
    headers,
    buildRow(month, year, payDate),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Payroll Statement");
  XLSX.writeFile(wb, filename);
  console.log("wrote", filename);
}

buildWorkbook("August", 2026, "31-08-2026", process.argv[2] + "/live-cycle-test.xlsx");
buildWorkbook("May", 2025, "31-05-2025", process.argv[2] + "/historical-test.xlsx");
