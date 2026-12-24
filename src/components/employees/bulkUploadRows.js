// The server's way of reading a heading: hints in brackets, '*' and punctuation dropped, small letters.
const headingKey = (v) => String(v ?? '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();

/** Rows the server will read: below the heading row (or from row 6 in a sheet without one), skipping the example row. */
export const countEmployeeRows = (rows) => {
    let headerRow = -1;
    for (let r = 0; r < Math.min(9, rows.length) && headerRow < 0; r++) {
        if ((rows[r] || []).some((c) => headingKey(c) === 'employee id')) headerRow = r;
    }
    const heads = headerRow >= 0 ? rows[headerRow].map(headingKey) : [];
    const idCol = headerRow >= 0 ? heads.indexOf('employee id') : 0;
    const nameCol = headerRow >= 0 ? heads.findIndex((h) => h === 'full name' || h === 'name' || h === 'employee name') : 1;
    let count = 0;
    for (let i = headerRow >= 0 ? headerRow + 1 : 5; i < rows.length; i++) {
        const row = rows[i] || [];
        const id = String(row[idCol] ?? '').trim();
        const name = nameCol >= 0 ? String(row[nameCol] ?? '').trim() : '';
        if (/^EMP001$/i.test(id) && /venkata/i.test(name)) continue;   // the template's example row
        if (id !== '' || name !== '') count++;
    }
    return count;
};
