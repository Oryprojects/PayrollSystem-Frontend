// Converts a non-negative integer to Indian numbering words
export const numberToWords = (number) => {
    const num = Math.round(Math.abs(parseFloat(number) || 0));
    if (num === 0) return 'Zero Rupees Only';

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    function twoDigits(n) {
        if (n < 20) return ones[n];
        return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
    }

    function threeDigits(n) {
        if (n === 0) return '';
        if (n < 100) return twoDigits(n);
        return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + twoDigits(n % 100) : '');
    }

    // Indian system: ones, thousands, lakhs, crores
    const crores    = Math.floor(num / 10000000);
    const lakhs     = Math.floor((num % 10000000) / 100000);
    const thousands = Math.floor((num % 100000) / 1000);
    const remainder = num % 1000;

    let words = '';
    if (crores > 0)    words += threeDigits(crores)    + ' Crore ';
    if (lakhs > 0)     words += threeDigits(lakhs)     + ' Lakh ';
    if (thousands > 0) words += threeDigits(thousands) + ' Thousand ';
    if (remainder > 0) words += threeDigits(remainder);

    return words.trim() + ' Rupees Only';
};
