const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) {
            results = results.concat(walk(file));
        } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
            results.push(file);
        }
    });
    return results;
}

const files = walk('src');
for (const file of files) {
    let content = fs.readFileSync(file, 'utf8');
    if (content.includes('alert(')) {
        // We will do a generic replacement
        // if text contains fail, error, missing, mismatch -> toast.error
        // else -> toast.success or toast
        
        // This regex finds simple calls like alert('text') or alert(`text`) or alert(var)
        const newContent = content.replace(/alert\((.*)\)/g, (match, p1) => {
            const lowerP1 = p1.toLowerCase();
            if (lowerP1.includes('fail') || lowerP1.includes('error') || lowerP1.includes('miss') || lowerP1.includes('not match') || lowerP1.includes('not found') || lowerP1.includes('cannot')) {
                return `toast.error(${p1})`;
            } else if (lowerP1.includes('success') || lowerP1.includes('sent')) {
                return `toast.success(${p1})`;
            } else {
                return `toast(${p1})`; // Default to general toast
            }
        });
        
        if (newContent !== content) {
            // insert import { toast } from 'react-hot-toast';
            if (!newContent.includes("from 'react-hot-toast'") && !newContent.includes('from "react-hot-toast"')) {
                const importLine = "import { toast } from 'react-hot-toast';\n";
                // find first generic import
                let replaced = false;
                // Add right after first line
                content = newContent.replace(/^(.*)$/m, `$1\n${importLine}`);
            } else {
                content = newContent;
            }
            fs.writeFileSync(file, content, 'utf8');
            console.log(`Updated ${file}`);
        }
    }
}
