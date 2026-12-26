// The author's name on the sheet music is in Dynalight, a cursive font (Mike's pick; free for any use, SIL Open Font
// License), which Google Fonts sends along with the page (index.html and groove_display.js link it, with Montserrat).

export const AUTHOR_FONT = 'Dynalight';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Dynalight&display=swap';

let carried = null; // the font as CSS that needs nothing from the network, once it has been fetched

function asDataAddress(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchFont() {
  const get = async (address) => {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error('font: ' + answer.status);
    return answer;
  };
  const css = await (await get(FONT_CSS)).text();
  const files = Array.from(css.matchAll(/url\((https:[^)]+)\)/g), (found) => found[1]);
  const inside = await Promise.all(
    files.map(async (file) => asDataAddress(await (await get(file)).blob()))
  );
  return files.reduce((text, file, i) => text.replace(file, () => inside[i]), css);
}

/**
 * The font as CSS with its files inside, for a picture to carry: a downloaded SVG, or the one a PNG is made from, can't
 * reach the page's fonts. '' without a network (the name is then in the device's own font).
 * @returns {Promise<string>}
 */
export async function authorFontCSS() {
  try {
    carried = carried || (await fetchFont());
    return carried;
  } catch {
    return '';
  }
}
