/** "1 day(s)" becomes "1 day" and "34 dag(en)" becomes "34 dagen"; the last figure before the word decides. */
export function settlePlurals(value) {
  let figure;
  return value.replace(/\d+|(?<=\w)\(('s|s|en|n|e)\)/g, (match, ending) => {
    if (!ending) { figure = Number(match); return match; }
    if (figure === undefined) return match;
    return figure === 1 ? "" : ending;
  });
}
