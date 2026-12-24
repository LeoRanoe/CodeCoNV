export const registerPageWidth = 842 - 2 * 28;
/** Only a word too long for any column is cut, such as a file name. */
export const longestWord = 26;

/**
 * Widths for the PDF of a register. A number or word is never split over two lines or printed over the next
 * column, so each column is at least as wide as its longest word; with too many columns the letters get smaller.
 */
export function registerColumns(headers, rows) {
  const cells = [headers, ...rows].map((row) => headers.map((_, index) => String(row[index] ?? "")));
  const widest = (index) => Math.max(...cells.flatMap((row) => row[index].split(/\s+/).map((word) => word.length)));
  const least = headers.map((_, index) => Math.min(longestWord, widest(index)) * 5 + 8);
  const needed = least.reduce((sum, width) => sum + width, 0);
  const scale = Math.min(1, registerPageWidth / needed);
  // What is left of the page goes to the columns with the most text.
  const amount = headers.map((_, index) => Math.sqrt(cells.reduce((sum, row) => sum + row[index].length, 0)));
  const spare = Math.max(0, registerPageWidth - needed) / amount.reduce((sum, value) => sum + value, 0);
  return { fontSize: 8 * scale, widths: least.map((width, index) => width * scale + amount[index] * spare) };
}
