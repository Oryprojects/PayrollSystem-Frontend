// BuG-004: the department names under the Attendance by Dept bars. Every department is forced onto the axis (interval 0),
// so a long name ("Human Resources and Administration") ran into its neighbour and neither could be read. The name is
// wrapped onto as many lines as the bar's slot allows instead, and only cut (with an ellipsis) past maxLines.
export function wrapDeptName(name, maxChars, maxLines = 3) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Other'];

  const lines = [];
  let current = '';
  const flush = () => { if (current) { lines.push(current); current = ''; } };

  for (const word of words) {
    if (word.length > maxChars) {            // one long word: break it rather than let it run into the next label
      flush();
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
    } else if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      flush();
      current = word;
    }
  }
  flush();

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = `${last.length >= maxChars ? last.slice(0, maxChars - 1) : last}…`;
  return kept;
}
