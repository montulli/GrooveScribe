import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import { grooveUrl } from './corpus.js';
import {
  loadGroove,
  getSvg,
  openMenu,
  openGroup,
  chooseFromGroup,
  openGrooveSetup,
  pressPlay,
} from './helpers.js';

// The redesigned UX: hamburger menu with cascading groups, the Groove Setup dialog, the
// metronome Options menu and its dialog, the top bar, the phone behaviour and the info pages.

const GROOVE =
  '?TimeSig=4/4&Div=16&Tempo=80&Measures=1' +
  '&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o---------o-----|';

// the modern look (theme.css palette: --brand-blue, --ink-05, --brand-green)
const ACCENT_BLUE = 'rgb(30, 144, 255)';
const ACCENT_BLUE_LIGHT = 'rgb(61, 155, 255)'; // --brand-blue-light: bottom-row text while on
const PAGE_INK = 'rgb(12, 14, 17)';
const GO_GREEN = 'rgb(31, 166, 122)';

// labels of the top-level menu items that are currently visible
function visibleMenuLabels(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('#hamburgerMenu > .menuItem')]
      .filter((el) => el.offsetHeight > 0)
      .map((el) => el.querySelector('.menuLabel').textContent.trim())
  );
}

// the visible entries of one popup menu
function visibleEntries(page, menuId) {
  return page.evaluate(
    (id) =>
      [...document.querySelectorAll(`#${id} li`)]
        .filter((el) => el.offsetHeight > 0)
        .map((el) => el.innerText.replace(/\s+/g, ' ').trim()),
    menuId
  );
}

// View mode / Edit mode is the first item of the hamburger menu (choosing it closes the menu)
async function toggleViewMode(page) {
  await openMenu(page);
  await page.click('#viewEditButton');
}

test.beforeEach(async ({ page }) => {
  await loadGroove(page, grooveUrl(GROOVE));
});

test.describe('hamburger menu', () => {
  test('lists the top-level items, and drops Templates and Edit in View mode', async ({ page }) => {
    await openMenu(page);
    expect(await visibleMenuLabels(page)).toEqual([
      'View mode',
      'Groove info',
      'Templates',
      'Edit',
      'Display',
      'Drum kit',
      'Permutations',
      'Grooves',
      'Share & Export',
      'Help',
    ]);

    await page.click('#viewEditButton'); // -> View mode (closes the menu)
    await openMenu(page);
    expect(await visibleMenuLabels(page)).toEqual([
      'Edit mode',
      'Groove info',
      'Display',
      'Drum kit',
      'Permutations',
      'Grooves',
      'Share & Export',
      'Help',
    ]);
  });

  test('its right edge lines up with the hamburger icon, and it opens just under the top bar', async ({
    page,
  }) => {
    await openMenu(page);
    const box = await page.evaluate(() => {
      const panel = document.getElementById('hamburgerMenu').getBoundingClientRect();
      const icon = document.querySelector('#hamburgerButton i').getBoundingClientRect();
      const bar = document.getElementById('TopNav').getBoundingClientRect();
      return {
        panelRight: panel.right,
        iconRight: icon.right,
        panelTop: panel.top,
        barBottom: bar.bottom,
      };
    });
    expect(Math.abs(box.panelRight - box.iconRight)).toBeLessThanOrEqual(1);
    expect(box.panelTop).toBeGreaterThanOrEqual(box.barBottom);
  });

  test('closes when you tap away from it', async ({ page }) => {
    await openMenu(page);
    await expect(page.locator('#hamburgerMenu')).toBeVisible();
    await page.mouse.click(5, 300);
    await expect(page.locator('#hamburgerMenu')).toBeHidden();
  });

  test('on a computer, resting the pointer on a group opens its submenu', async ({ page }) => {
    const edit = page.locator('#editContextMenu');
    const display = page.locator('#displayContextMenu');
    await openMenu(page);
    await page.hover('#editAnchor');
    await expect(edit).toBeVisible();
    // into the submenu: it stays up
    await page.hover('#undoButton');
    await page.waitForTimeout(300);
    await expect(edit).toBeVisible();
    // onto Display: its submenu replaces Edit's, the panel stays
    await page.hover('#displayAnchor');
    await expect(display).toBeVisible();
    await expect(edit).toBeHidden();
    await expect(page.locator('#hamburgerMenu')).toBeVisible();
    // onto an item without a submenu: the submenu closes
    await page.hover('#grooveSetupItem');
    await expect(display).toBeHidden();
    await expect(page.locator('#hamburgerMenu')).toBeVisible();
    // and a click still opens one
    await page.click('#editAnchor');
    await expect(page.locator('#editContextMenu')).toBeVisible();
  });

  test('a group opens its submenu and keeps the main menu open', async ({ page }) => {
    await openGroup(page, 'editAnchor');
    await expect(page.locator('#editContextMenu')).toBeVisible();
    await expect(page.locator('#hamburgerMenu')).toBeVisible();
    expect(await visibleEntries(page, 'editContextMenu')).toEqual(['Undo Ctrl-Z', 'Redo Ctrl-Y']);
  });

  test('Share & Export lists share, print and the four downloads', async ({ page }) => {
    await openGroup(page, 'shareExportAnchor');
    expect(await visibleEntries(page, 'shareExportContextMenu')).toEqual([
      'Share link',
      'Print',
      'Download SVG',
      'Download PNG (black)',
      'Download PNG (white)',
      'Download MIDI file',
    ]);
  });

  test('Drum kit lists the kits (two pad sides), with a check mark on the one playing', async ({
    page,
  }) => {
    await openGroup(page, 'drumKitAnchor');
    await expect(page.locator('#drumKitContextMenu')).toBeVisible();
    await expect(page.locator('#hamburgerMenu')).toBeVisible();
    expect(await visibleEntries(page, 'drumKitContextMenu')).toEqual([
      'Pop', // the standard kit (id and links still say standard)
      'Jazz',
      'Rock',
      'Pad',
    ]);
    await expect(page.locator('#drumKitMenu_standard')).toHaveClass(/menuChecked/);
  });

  test('Help is one item (no submenu): it opens the help page, which links to About', async ({
    page,
    context,
  }) => {
    await openMenu(page);
    await expect(page.locator('#helpContextMenu')).toHaveCount(0);
    const [popup] = await Promise.all([context.waitForEvent('page'), page.click('#helpAnchor')]);
    await popup.waitForLoadState();
    expect(popup.url()).toContain('gscribe_help.html');
    await expect(popup.locator('a[href="gscribe_about.html"]')).toHaveCount(1);
  });

  test('Display toggles read Show / Hide and flip when used', async ({ page }) => {
    await openGroup(page, 'displayAnchor');
    expect(await visibleEntries(page, 'displayContextMenu')).toEqual([
      'Show legend',
      'Reverse stickings R/L',
    ]);
    await page.click('#legendButton');

    await openGroup(page, 'displayAnchor');
    expect(await visibleEntries(page, 'displayContextMenu')).toEqual([
      'Hide legend',
      'Reverse stickings R/L',
    ]);
    // the legend adds its key to the music
    expect(await getSvg(page)).toContain('Hi-Hat');
  });

  test('Display > Show legend toggles the key on the music and back', async ({ page }) => {
    const plain = await getSvg(page);
    await chooseFromGroup(page, 'displayAnchor', 'legendButton');
    await expect.poll(async () => (await getSvg(page)) !== plain).toBe(true);
    await chooseFromGroup(page, 'displayAnchor', 'legendButton');
    await expect.poll(async () => (await getSvg(page)) === plain).toBe(true);
  });

  test('Permutations says why it is disabled outside 4/4', async ({ page }) => {
    await openGrooveSetup(page);
    await page.selectOption('#timeSigPopupTimeSigTop', '3');
    await page.click('#grooveSetupModalDone');

    await openGroup(page, 'permutationAnchor');
    await expect(page.locator('#permutationDisabledContextMenu')).toBeVisible();
    await expect(page.locator('#permutationDisabledContextMenu')).toContainText(
      'Permutations disabled if not in 4/4 time'
    );
    await expect(page.locator('#permutationContextMenu')).toBeHidden();
  });

  test('Permutations offers None, Kick Drum, Snare Drum and Hi-Hat Foot in 4/4', async ({
    page,
  }) => {
    await openGroup(page, 'permutationAnchor');
    await expect(page.locator('#permutationContextMenu')).toBeVisible();
    await expect(page.locator('#permutationDisabledContextMenu')).toBeHidden();
    await expect(page.locator('#permutationContextMenu li')).toHaveText([
      'None',
      'Kick Drum',
      'Snare Drum',
      'Hi-Hat Foot',
    ]);
  });

  test('Hi-Hat Foot (stepped hats) hides the written hi-hat foot notes in the grid, and keeps them', async ({
    page,
  }) => {
    const K = () => new URL(page.url()).searchParams.get('K');
    const visibleFeet = () =>
      page
        .locator('.kick_splash')
        .evaluateAll(
          (els) =>
            els.filter(
              (e) =>
                getComputedStyle(e).visibility !== 'hidden' &&
                e.style.color.includes('61, 155, 255')
            ).length
        );
    // kick & foot on 1 and 3, and a foot on every other 8th note
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----o-------o---|&K=|X-x-x-x-X-x-x-x-|'
    );
    expect(await visibleFeet()).toBe(8);
    await openGroup(page, 'permutationAnchor');
    await page.click('#permutationContextMenu li:has-text("Hi-Hat Foot")');
    await expect(page.locator('#musicalInput')).toHaveClass(/steppedHatsMode/);
    expect(await visibleFeet()).toBe(0);
    expect(K()).toBe('|X-x-x-x-X-x-x-x-|'); // still written, just hidden

    // a click turns only the kick on or off: the hidden foot stays
    await page.click('#kick_circle2');
    expect(K()).toBe('|X-X-x-x-X-x-x-x-|');
    await page.click('#kick_circle0');
    expect(K()).toBe('|x-X-x-x-X-x-x-x-|');
    await page.click('#kick_circle2');
    await page.click('#kick_circle0');
    expect(K()).toBe('|X-x-x-x-X-x-x-x-|');

    // back to normal editing: the hi-hat foot notes show again
    await openGroup(page, 'permutationAnchor');
    await page.click('#permutationContextMenu li:has-text("None")');
    await expect(page.locator('#musicalInput')).not.toHaveClass(/steppedHatsMode/);
    expect(await visibleFeet()).toBe(8);
  });

  test('a hi-hat foot note keeps its empty kick circle, and its "x" matches the Hi-Hat row\'s', async ({
    page,
  }) => {
    // a foot alone on 1, kick & foot on its "&", a kick alone on 2
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----o-------o---|&K=|x-X-o-----------|'
    );
    const look = (n) =>
      page.evaluate((n) => {
        const circle = getComputedStyle(document.getElementById('kick_circle' + n));
        const foot = document.getElementById('kick_splash' + n).getBoundingClientRect();
        const kick = document.getElementById('kick_circle' + n).getBoundingClientRect();
        return {
          border: circle.borderTopColor,
          fill: circle.backgroundColor,
          footSize: getComputedStyle(document.getElementById('kick_splash' + n)).fontSize,
          offCentre: Math.abs(foot.left + foot.width / 2 - (kick.left + kick.width / 2)),
        };
      }, n);
    const empty = await look(1); // no kick, no foot: an empty circle
    const footOnly = await look(0);
    expect(footOnly.border).toBe(empty.border); // the circle shows, unfilled
    expect(footOnly.fill).toBe(empty.fill);
    expect(footOnly.footSize).toBe(
      await page.evaluate(() => getComputedStyle(document.getElementById('hh_cross0')).fontSize)
    );
    expect(footOnly.offCentre).toBeLessThan(1.5);
    expect((await look(2)).fill).toBe(ACCENT_BLUE_LIGHT); // kick & foot: a filled circle
  });

  test('Hi-Hat Foot (stepped hats) steps the hi-hat foot and keeps your kicks', async ({
    page,
  }) => {
    // kicks on 1 and 3, and a hi-hat foot on the "&" of 1 that the permutation replaces
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----o-------o---|&K=|o-x-----o-------|'
    );
    await openGroup(page, 'permutationAnchor');
    await page.click('#permutationContextMenu li:has-text("Hi-Hat Foot")');
    await expect(page.locator('#PermutationOptions')).toHaveClass(/displayed/);
    expect(new URL(page.url()).searchParams.get('Perm')).toBe('hhfoot');
    await expect(page.locator('#PermuationOptionsSkipSomeFirstNotes + label')).toHaveText(
      'Simplify multiple hi-hats'
    );
    await expect(page.locator('.kick-container').first()).toBeVisible();
    await expect(page.locator('.snare-container').first()).toBeVisible();

    // just Singles on the "1": a hi-hat foot on every beat, kick & foot together on 1 and 3
    await page.goto(page.url().replace(/&PermOpts=[^&]*/, '') + '&PermOpts=S1');
    await page.waitForSelector('#svgTarget svg');
    const abc = await page.inputValue('#ABCsource');
    const bar = abc
      .split('% singles on the "1"')[1]
      .split('\n')
      .find((line) => line.includes('^g')); // the hands-and-feet voice (not the stickings line)
    expect(bar.match(/\^d,/g)).toHaveLength(4); // hi-hat foot: the written one on the "&" is replaced
    expect(bar.match(/F\^d,/g)).toHaveLength(2); // kick & hi-hat foot on 1 and 3

    // every written hi-hat foot is replaced, even in the Ostinato (no permutation notes at all)
    await page.goto(page.url().replace(/&PermOpts=[^&]*/, '') + '&PermOpts=O');
    await page.waitForSelector('#svgTarget svg');
    const ostinato = (await page.inputValue('#ABCsource'))
      .split('%Just the Ositnato')[1]
      .split('\n')
      .find((line) => line.includes('^g'));
    expect(ostinato).not.toContain('^d,');
    expect(ostinato.match(/F/g)).toHaveLength(2); // the kicks stay
  });
});

test.describe('Groove Setup dialog', () => {
  test('stages everything: Cancel discards, Done applies', async ({ page }) => {
    await openGrooveSetup(page);
    await page.fill('#tuneTitle', 'My Groove');
    await page.selectOption('#timeSigPopupTimeSigTop', '3');
    // nothing is applied while the dialog is open
    expect(await getSvg(page)).not.toContain('My Groove');
    await expect(page.locator('#timeSigLabel')).toHaveText('4/4');

    await page.click('#grooveSetupModalCancel');
    await expect(page.locator('#grooveSetupModal')).toBeHidden();
    expect(await page.inputValue('#tuneTitle')).toBe('');
    await expect(page.locator('#timeSigLabel')).toHaveText('4/4');

    await openGrooveSetup(page);
    await page.fill('#tuneTitle', 'My Groove');
    await page.fill('#tuneAuthor', 'Lou');
    await page.selectOption('#timeSigPopupTimeSigTop', '3');
    await page.click('#grooveSetupModalDone');
    await expect(page.locator('#timeSigLabel')).toHaveText('3/4');
    const svg = await getSvg(page);
    expect(svg).toContain('My Groove');
    expect(svg).toContain('Lou');
    const url = await page.evaluate(() => location.search);
    expect(url).toContain('Title=My%20Groove');
    expect(url).toContain('TimeSig=3/4');
  });

  test('tapping outside does not dismiss it', async ({ page }) => {
    await openGrooveSetup(page);
    await page.fill('#tuneTitle', 'kept');
    await page.mouse.click(5, 300); // the backdrop
    await expect(page.locator('#grooveSetupModal')).toBeVisible();
    expect(await page.inputValue('#tuneTitle')).toBe('kept');
  });

  test('each text box has a clear button that appears only when there is text', async ({
    page,
  }) => {
    await openGrooveSetup(page);
    const clear = page.locator('[aria-label="Clear title"]');
    await expect(clear).toBeHidden();
    await page.fill('#tuneTitle', 'something');
    await expect(clear).toBeVisible();
    await clear.click();
    expect(await page.inputValue('#tuneTitle')).toBe('');
    await expect(clear).toBeHidden();
  });

  test('is called Groove Info, and leaves the subdivision to the sidebar where it shows', async ({
    page,
  }) => {
    await expect(page.locator('#grooveSetupItem .menuLabel')).toHaveText('Groove info');
    await openGrooveSetup(page);
    await expect(page.locator('#grooveSetupModalTitle')).toHaveText('Groove Info');
    await expect(page.locator('#divisionSidebar')).toBeVisible();
    await expect(page.locator('#subdivisionSelect')).toBeHidden();
    await expect(page.locator('#timeSigPopupTimeSigTop')).toBeVisible(); // only here: it stays
    // a phone held sideways has no sidebar, so the dialog keeps the subdivisions
    await page.setViewportSize({ width: 852, height: 393 });
    await expect(page.locator('#divisionSidebar')).toBeHidden();
    await expect(page.locator('#subdivisionSelect')).toBeVisible();
  });

  test('a time signature that rules a subdivision out disables it', async ({ page }) => {
    await openGrooveSetup(page);
    await page.selectOption('#timeSigPopupTimeSigBottom', '8');
    await page.click('#grooveSetupModalDone');
    await openGrooveSetup(page);
    await expect(page.locator('#subdivisionSelect option[value="12"]')).toBeDisabled();
    await expect(page.locator('#subdivisionSelect option[value="16"]')).toBeEnabled();
  });

  test('the legend is no longer in the dialog (it moved to Display)', async ({ page }) => {
    await openGrooveSetup(page);
    await expect(page.locator('#grooveSetupModal #showLegend')).toHaveCount(0);
  });
});

test.describe('Groove Info text boxes', () => {
  test("Groove Info's comment box grows to show the whole comment, which stays one line", async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    await page.click('#sideTimeSig');
    const box = page.locator('#tuneComments');
    const height = () => box.evaluate((el) => el.offsetHeight);
    const allShown = () => box.evaluate((el) => el.scrollHeight <= el.clientHeight);
    const empty = await height();
    const long =
      'Start at 60 BPM and only speed up once it feels easy. Count out loud the whole time, and listen for the kick.';
    await box.pressSequentially(long);
    expect(await height()).toBeGreaterThan(empty);
    expect(await allShown()).toBe(true);
    await box.press('Enter'); // nothing, as in the other boxes
    await expect(box).toHaveValue(long);
    await box.fill('Slowly\nat first'); // (as pasted)
    await expect(box).toHaveValue('Slowly at first');
    expect(await height()).toBe(empty);
    await page.click('#grooveSetupModalDone');
    expect(await page.evaluate(() => new URLSearchParams(location.search).get('Comments'))).toBe(
      'Slowly at first'
    );
    // its X clears it
    await page.click('#sideTimeSig');
    await page.click('[aria-label="Clear comment"]');
    await expect(box).toHaveValue('');
  });

  test("the browser checks the spelling of the title and comment, but not of the author's name", async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    for (const id of ['tuneTitle', 'tuneComments'])
      await expect(page.locator('#' + id)).toHaveAttribute('spellcheck', 'true');
    expect(await page.locator('#tuneAuthor').getAttribute('spellcheck')).toBeNull();
  });
});

test.describe('the staffs on screen and on paper', () => {
  const bars = (n, row) => '|' + (row + '|').repeat(n);
  const FOUR_BARS =
    `?TimeSig=4/4&Div=16&Title=Groove&Author=Mike&Tempo=80&Measures=4&H=${bars(4, 'x-x-x-x-x-x-x-x-')}` +
    `&S=${bars(4, '----O-------O---')}&K=${bars(4, 'o-------o-------')}`;
  // for each line: the room before its first note and after its last, and how wide and tall its staff is, in pixels
  const lines = (page, target) =>
    page.evaluate((selector) => {
      return [...document.querySelectorAll(selector + ' svg')].map((svg) => {
        const box = svg.getBoundingClientRect();
        const heads = [...svg.querySelectorAll('g use')].filter((use) =>
          /^#([hH]d|\w+head|r\d+)$/.test(use.getAttribute('xlink:href'))
        );
        const at = heads.map((use) => {
          const m = use.parentNode.getScreenCTM();
          return m.a * Number(use.getAttribute('x')) + m.e;
        });
        return {
          before: Math.min(...at) - box.left,
          after: box.right - Math.max(...at),
          wide: box.width,
          tall: 24 * heads[0].parentNode.getScreenCTM().a,
        };
      });
    }, target);

  test('a quarter note after 1/32 notes has room before the bar line, on screen and on paper (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=32&Tempo=80&Kit=rock&Measures=1&H=|--------------------------------|' +
        '&S=|Oooooo--O--------ooooo--O-------|&K=|------oo----o--o------oo--------|&T1=|---------o----------------------|' +
        '&T4=|----------oo-oo-o---------------|&Stickings=|RLRLRLKKRLRLKRLKRLRLRLKKR-------|'
    );
    await page.waitForSelector('#svgTarget svg');
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    for (const target of ['#svgTarget', '#printTarget']) {
      const [after, step] = await page.evaluate((selector) => {
        const svg = document.querySelector(selector + ' svg');
        const heads = [...svg.querySelectorAll('g use')]
          .filter((use) => /^#[hH]d$/.test(use.getAttribute('xlink:href')))
          .map((use) => Number(use.getAttribute('x')))
          .sort((a, b) => a - b);
        const moved = /<g transform="translate\(([-\d.]+),0\)">/.exec(svg.outerHTML);
        const staff = /h([\d.]+)m-/.exec(svg.outerHTML);
        return [staff[1] - heads[24] - moved[1], heads[1] - heads[0]];
      }, target);
      expect(after / step, target).toBeGreaterThan(2.4);
      expect(after / step, target).toBeLessThan(4);
    }
  });

  test('stickings leave the notes where they are without them (Mike)', async ({ page }) => {
    const EIGHT = '-'.repeat(8);
    const groove =
      '/index.html?TimeSig=4/4&Div=32&Tempo=80&Measures=1&H=|' +
      EIGHT.repeat(4) +
      '|&S=|oooooooo' +
      'o-------' +
      'oooooooooooooooo|';
    // how many steps of a 1/32 note the quarter note in the middle takes (it was eight with stickings, three without)
    const quarterIn = async (url) => {
      await page.goto(url);
      await page.waitForSelector('#svgTarget svg');
      return page.evaluate(() => {
        const at = [...document.querySelectorAll('#svgTarget svg g use')]
          .filter((use) => /^#[hH]d$/.test(use.getAttribute('xlink:href')))
          .map((use) => Number(use.getAttribute('x')))
          .sort((a, b) => a - b);
        const places = at.filter((x, i) => !i || x - at[i - 1] > 5);
        return (places[9] - places[8]) / (places[1] - places[0]);
      });
    };
    const without = await quarterIn(groove);
    const withThem = await quarterIn(groove + '&Stickings=|RLRLRLRLR-------RLRLRLRLRLRLRLRL|');
    expect(without).toBeGreaterThan(2.5);
    expect(withThem).toBeGreaterThan(2.5);
    expect(withThem).toBeLessThan(3.7);
  });

  test('in the editor the notes sit midway between the time signature and the end of the staff, evenly spaced (Mike)', async ({
    page,
  }) => {
    await page.goto('/index.html' + FOUR_BARS);
    await page.waitForSelector('#svgTarget svg');
    const drawn = await lines(page, '#svgTarget');
    expect(drawn).toHaveLength(2);
    for (const line of drawn) expect(line.after).toBeLessThan(line.wide * 0.06);
    // the same room after the 4/4 as before the closing bar line
    const room = await page.evaluate(() => {
      const svg = document.querySelector('#svgTarget svg');
      const box = (el) => el.getBoundingClientRect();
      const heads = [...svg.querySelectorAll('g use[*|href="#Xhead"]')].map(box);
      const bar = [...svg.querySelectorAll('path.stroke')]
        .filter((path) => /v-24\.00$/.test(path.getAttribute('d')))
        .map((path) => box(path).left);
      const time = [...svg.querySelectorAll('g[transform*="scale(1.2,1)"] text')].map(box);
      return [
        Math.min(...heads.map((head) => head.left)) - Math.max(...time.map((digit) => digit.right)),
        Math.max(...bar) - Math.max(...heads.map((head) => head.right)),
      ];
    });
    expect(Math.abs(room[0] - room[1])).toBeLessThan(5); // (the double bar line is 3 wide)
    // each note's highlight box is around its note
    const off = await page.evaluate(() => {
      const middle = (el) => {
        const box = el.getBoundingClientRect();
        return box.left + box.width / 2;
      };
      return [...document.querySelectorAll('#svgTarget svg')].flatMap((svg) => {
        const heads = [...svg.querySelectorAll('g use[*|href="#Xhead"]')].map(middle);
        return [...svg.querySelectorAll('rect.abcr')].map((rect) =>
          Math.min(...heads.map((x) => Math.abs(x - middle(rect))))
        );
      });
    });
    expect(off).toHaveLength(32);
    expect(Math.max(...off)).toBeLessThan(6);
    // the hi-hats of a bar are the same distance apart, in both of a line's bars
    const steps = await page.evaluate(() => {
      const hats = document
        .querySelector('#svgTarget svg')
        .querySelectorAll('g use[*|href="#Xhead"]');
      const x = [...hats].map((hat) => Number(hat.getAttribute('x'))).sort((a, b) => a - b);
      return x.slice(1).map((at, i) => at - x[i]);
    });
    expect(steps).toHaveLength(15);
    const inBars = steps.filter((_, i) => i !== 7); // (the bar line is between two of them)
    expect(Math.max(...inBars) - Math.min(...inBars)).toBeLessThan(Math.min(...inBars) * 0.15);
  });

  test("print has Mike's staff size, 6.5in wide and 0.305in tall, whatever the screen's", async ({
    page,
  }) => {
    for (const width of [1600, 852]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/index.html' + FOUR_BARS);
      await page.waitForSelector('#svgTarget svg');
      await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
      await page.setViewportSize({ width: 624, height: 960 }); // a letter page inside its 1in margins
      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('#svgTarget')).toBeHidden();
      for (const line of await lines(page, '#printTarget')) {
        expect(line.wide / 96).toBeCloseTo(6.5, 1);
        expect(line.tall / 96).toBeCloseTo(0.305, 2);
        expect(line.after).toBeLessThan(line.wide * 0.06);
      }
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await expect(page.locator('#svgTarget')).toBeVisible();
      expect(await page.locator('#printTarget').innerHTML()).toBe('');
      await page.emulateMedia({ media: 'screen' });
    }
  });
});

test.describe('printing', () => {
  test('the page prints from the top of the paper, without the room the top bars take on screen', async ({
    page,
  }) => {
    await page.emulateMedia({ media: 'print' });
    const top = await page.evaluate(
      () => document.getElementById('svgTarget').getBoundingClientRect().top + window.scrollY
    );
    expect(top).toBeLessThan(20);
    // the screen keeps it under the top bar and the player
    await page.emulateMedia({ media: 'screen' });
    const screenTop = await page.evaluate(
      () => document.getElementById('RightHandContent').getBoundingClientRect().top
    );
    expect(screenTop).toBeGreaterThan(80);
  });
});

test.describe('phones held sideways: the add-measure button', () => {
  test('shows whole, with one measure or several, from the iPhone SE up', async ({ page }) => {
    const row = '|x-x-x-x-x-x-x-x-|';
    for (const measures of [1, 4]) {
      await loadGroove(
        page,
        grooveUrl(
          `?TimeSig=4/4&Div=16&Measures=${measures}&H=${row.repeat(measures).replace(/\|\|/g, '|')}`
        )
      );
      for (const width of [568, 600, 667, 700, 734, 780, 814, 852]) {
        await page.setViewportSize({ width, height: 375 });
        const fit = await page.evaluate(() => ({
          plus: document.getElementById('addMeasureButton').getBoundingClientRect().right,
          card: document.getElementById('musicalInput').getBoundingClientRect().right,
          sideways: document.documentElement.scrollWidth > window.innerWidth,
        }));
        expect(fit.plus, `${measures} measure(s) at ${width}px`).toBeLessThanOrEqual(fit.card);
        expect(fit.sideways, `${measures} measure(s) at ${width}px`).toBe(false);
      }
    }
  });
});

test.describe('top bar', () => {
  test('the View / Edit menu item names the mode it switches to', async ({ page }) => {
    await expect(page.locator('#view-edit-switch')).toHaveText('View mode');
    await toggleViewMode(page);
    await expect(page.locator('#view-edit-switch')).toHaveText('Edit mode');
    await expect(page.locator('#hamburgerMenu')).toBeHidden();
  });

  test('the top bar and the player bar touch, with the music right below', async ({ page }) => {
    const edges = await page.evaluate(() => {
      const bottom = (id) => document.getElementById(id).getBoundingClientRect().bottom;
      const top = (id) => document.getElementById(id).getBoundingClientRect().top;
      return {
        navBottom: bottom('TopNav'),
        playerTop: top('midiPlayer'),
        playerBottom: bottom('midiPlayer'),
        contentTop: top('RightHandContent'),
      };
    });
    expect(edges.playerTop).toBe(edges.navBottom);
    expect(edges.contentTop).toBe(edges.playerBottom);
  });

  test('the click options button is a round gear that lights blue while an option is on', async ({
    page,
  }) => {
    const look = () =>
      page.evaluate(() => {
        const gear = document.getElementById('metronomeOptionsAnchor');
        const box = gear.getBoundingClientRect();
        const full = document.getElementById('countScreenButton').getBoundingClientRect();
        return {
          round: Math.round(box.width) === Math.round(box.height),
          sameAsFullScreen:
            Math.round(box.width) === Math.round(full.width) &&
            Math.round(box.height) === Math.round(full.height),
          gear: gear.querySelector('svg.gearIcon') !== null && gear.textContent.trim() === '',
          color: getComputedStyle(gear).color,
          accent: getComputedStyle(document.documentElement).getPropertyValue('--ml-accent').trim(),
        };
      });
    const off = await look();
    expect(off).toMatchObject({ round: true, sameAsFullScreen: true, gear: true });
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuCountIn');
    const on = await look();
    expect(on.color).not.toBe(off.color);
    const probe = await page.evaluate((accent) => {
      const el = document.createElement('span');
      el.style.color = accent;
      document.body.appendChild(el);
      const c = getComputedStyle(el).color;
      el.remove();
      return c;
    }, on.accent);
    expect(on.color).toBe(probe);
  });

  test('the metronome row never runs into the hamburger button, at any width', async ({ page }) => {
    for (const width of [1280, 800, 700, 661, 660, 600, 521, 480, 390, 360]) {
      await page.setViewportSize({ width, height: 600 });
      const gap = await page.evaluate(() => {
        const options = document.getElementById('metronomeOptionsAnchor').getBoundingClientRect();
        const button = document.getElementById('hamburgerButton').getBoundingClientRect();
        return button.left - options.right;
      });
      expect(gap, `at ${width}px wide`).toBeGreaterThan(0);
    }
  });

  test('the BPM and Swing sliders are the same height and fill their rows', async ({ page }) => {
    const sliders = await page.evaluate(() =>
      ['tempoInput', 'swingInput'].map((cls) => {
        const slider = document.querySelector(`#midiPlayer .${cls}`);
        return {
          height: slider.getBoundingClientRect().height,
          row: slider.parentElement.getBoundingClientRect().height,
        };
      })
    );
    expect(sliders[0].height).toBeGreaterThan(0);
    expect(sliders[0].height).toBe(sliders[1].height);
    expect(sliders[0].height).toBe(sliders[0].row);
  });

  test('the Auto Speed Up sliders are the same height', async ({ page }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuSpeedUp');
    const heights = await page.evaluate(() =>
      ['metronomeAutoSpeedupTempoIncreaseAmount', 'metronomeAutoSpeedupTempoIncreaseInterval'].map(
        (id) => document.getElementById(id).getBoundingClientRect().height
      )
    );
    expect(heights[0]).toBeGreaterThan(0);
    expect(heights[0]).toBe(heights[1]);
  });

  test('the metronome icon turns on the 1/4 click, and any click off', async ({ page }) => {
    const click = () => page.evaluate(() => window.myGrooveWriter.getMetronomeFrequency());
    await page.click('#metronomeLabel');
    expect(await click()).toBe(4);
    await expect(page.locator('#metronome4ths')).toHaveClass(/buttonSelected/);
    await expect(page.locator('#metronomeLabel')).toHaveClass(/clickOn/);
    await page.click('#metronomeLabel');
    expect(await click()).toBe(0);
    await page.click('#metronome16ths');
    await page.click('#metronomeLabel');
    expect(await click()).toBe(0);
    await expect(page.locator('#metronomeLabel')).not.toHaveClass(/clickOn/);
  });

  test('the selected metronome interval is the blue pill', async ({ page }) => {
    // modern.css: the selected interval is a solid accent-blue pill (--brand-blue in theme.css)
    const background = (id) =>
      page.evaluate((i) => getComputedStyle(document.getElementById(i)).backgroundColor, id);
    // poll: the pills fade between colours (a short CSS transition)
    // no click to start: none is lit (there is no OFF button)
    await expect(page.locator('#metronomeContainer .metronomeButton.buttonSelected')).toHaveCount(
      0
    );
    await page.click('#metronome8ths');
    await page.mouse.move(5, 400);
    await expect.poll(() => background('metronome8ths')).toBe(ACCENT_BLUE);
    // a tap on the one that is on turns the click off
    await page.click('#metronome8ths');
    await page.mouse.move(5, 400);
    await expect.poll(() => background('metronome8ths')).not.toBe(ACCENT_BLUE);
    expect(await page.evaluate(() => window.myGrooveWriter.getMetronomeFrequency())).toBe(0);
  });
});

test.describe('the click on triplets (Trip)', () => {
  const TRIPLETS =
    '/index.html?TimeSig=4/4&Div=12&Tempo=90&Measures=1&H=|x-xx-xx-xx-x|&S=|---O-----O--|&K=|o-----o-----|';
  const click = (page) =>
    page.evaluate(() => ({
      choices: [...document.querySelectorAll('#clickPill .metronomeButton')]
        .filter((e) => e.offsetWidth)
        .map((e) => e.textContent),
      lit: document.querySelector('#clickPill .buttonSelected')?.textContent,
      link: (location.search.match(/MetronomeFreq=(\d+)/) || [])[1],
    }));

  test('is there in a triplet subdivision only, and gives way to 1/8 in another', async ({
    page,
  }) => {
    await loadGroove(page, TRIPLETS);
    const four = ['1/4', '1/8', 'Trip', '1/16'];
    const three = ['1/4', '1/8', '1/16'];
    expect(await click(page)).toEqual({ choices: four, lit: undefined, link: undefined });
    await page.click('#metronomeTriplets');
    expect(await click(page)).toEqual({ choices: four, lit: 'Trip', link: '12' });

    await page.click('#sideDivision16');
    expect(await click(page)).toEqual({ choices: three, lit: '1/8', link: '8' });
    // one step back is the triplets with their click
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    expect(await click(page)).toEqual({ choices: four, lit: 'Trip', link: '12' });

    await page.click('#metronomeTriplets'); // the lit one again: no click
    expect((await click(page)).lit).toBeUndefined();
  });

  test('is in the full-screen count too, in a triplet groove', async ({ page }) => {
    await loadGroove(page, TRIPLETS);
    await page.click('#countScreenButton');
    await page.click('#countScreenRate button[data-rate="12"]');
    await expect(page.locator('#countScreenRate button.selected')).toHaveText('Trip');
    await page.click('#countScreenClose');
    await page.click('#sideDivision16');
    await page.click('#countScreenButton');
    await expect(page.locator('#countScreenRate button[data-rate="12"]')).toBeHidden();
    await expect(page.locator('#countScreenRate button:visible')).toHaveCount(3);
  });

  for (const [name, width, height, touch] of [
    ['a laptop', 1366, 768, false],
    ['an iPad held upright', 820, 1180, true],
    ['an iPad mini held upright', 744, 1133, true],
    ['an iPhone held sideways', 667, 375, true],
    ['an iPhone held upright', 393, 852, true],
    ['the smallest phones', 320, 568, true],
  ]) {
    test(`four choices fit on ${name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      await loadGroove(page, TRIPLETS);
      // nothing in the row touches its neighbours or passes the screen's edge, and no word passes its button's
      const problems = (row, button) =>
        page.evaluate(
          ([row, button]) => {
            const wordWidth = (e) => {
              const range = document.createRange();
              range.selectNodeContents(e);
              return range.getBoundingClientRect().width;
            };
            const parts = [...document.querySelectorAll(row)].filter((e) => e.offsetWidth);
            const found = [...document.querySelectorAll(button)]
              .filter((e) => e.offsetWidth && wordWidth(e) > e.clientWidth)
              .map((e) => 'too narrow: ' + e.textContent);
            for (const a of parts) {
              const x = a.getBoundingClientRect();
              if (x.left < 0 || x.right > innerWidth + 0.5) found.push('off screen: ' + a.id);
              for (const b of parts) {
                const y = b.getBoundingClientRect();
                const sameRow = x.top < y.bottom && y.top < x.bottom;
                if (a !== b && sameRow && x.left < y.left && x.right > y.left + 0.5)
                  found.push(`${a.id || a.className} over ${b.id || b.className}`);
              }
            }
            return found;
          },
          [row, button]
        );
      expect(
        await problems(
          '#metronomeLabel, #clickPill, #metronomeOptionsAnchor, #countScreenButton, #kitPill, #hamburgerButton',
          '#clickPill .metronomeButton'
        )
      ).toEqual([]);
      await page.evaluate(() => window.myGrooveWriter.openCountScreen());
      expect(
        await problems(
          '#countScreenRate, #countScreenTap, #countScreenPlay, .countVolume input, #countScreenClose',
          '#countScreenRate button'
        )
      ).toEqual([]);
      await context.close();
    });
  }
});

test.describe('metronome options', () => {
  const entries = (page) => visibleEntries(page, 'metronomeOptionsContextMenu');

  test('the menu uses the new wording', async ({ page }) => {
    await page.click('#metronomeOptionsAnchor');
    expect(await entries(page)).toEqual([
      'Metronome only',
      'Auto speed up',
      'Count in',
      "Mike's count",
      'Gap click',
      'Offset click',
      'Volume 100%',
      'Click 100%',
    ]);
  });

  test("Mike's count: his voice on the beats, ticked in the gear menu and kept on this device", async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsContextMenuMikesCount');
    await expect(page.locator('#metronomeOptionsContextMenuMikesCount')).toHaveClass(/menuChecked/);
    // his numbers load and join the kit playing; the music then says them on the beats
    await expect
      .poll(() => page.evaluate(() => Boolean(window.MIDI.Soundfont.gunshot.Gb5)))
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => window.myGrooveWriter.myGrooveUtils.useMikesCount()))
      .toBe(true);
    // kept after a reload
    await page.reload();
    await expect(page.locator('#metronomeOptionsContextMenuMikesCount')).toHaveClass(/menuChecked/);
    // and off again
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsContextMenuMikesCount');
    await expect(page.locator('#metronomeOptionsContextMenuMikesCount')).not.toHaveClass(
      /menuChecked/
    );
    expect(await page.evaluate(() => window.localStorage.getItem('gsClickSound'))).toBe('click');
  });

  test("Count in is always in Mike's voice: turning it on loads his numbers", async ({ page }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsContextMenuCountIn');
    await expect(page.locator('#metronomeOptionsContextMenuCountIn')).toHaveClass(/menuChecked/);
    await expect
      .poll(() => page.evaluate(() => window.myGrooveWriter.myGrooveUtils.mikesCountLoaded()))
      .toBe(true);
    // the click on the beats stays the click (Mike's count is not ticked)
    expect(await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.useMikesCount())).toBe(
      false
    );
    await expect(page.locator('#metronomeOptionsContextMenuMikesCount')).not.toHaveClass(
      /menuChecked/
    );
  });

  test('Volume sets the whole player, drums and click, and is kept on this device (Mike)', async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      window.__volumes = [];
      const set = window.MIDI.setVolume;
      window.MIDI.setVolume = (channel, v) => {
        window.__volumes.push(v);
        return set(channel, v);
      };
    });
    await page.locator('#playerVolumeSlider').fill('40');
    await expect(page.locator('#playerVolumeOutput')).toHaveText('40%');
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
    expect(await page.evaluate(() => window.__volumes.at(-1))).toBe(51); // 40% of MIDI.js's 127
    // the click's own volume is untouched
    expect(
      await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.getMetronomeVolume())
    ).toBe(100);
    // kept after a reload
    await page.reload();
    await expect(page.locator('#playerVolumeSlider')).toHaveValue('40');
    await expect(page.locator('#playerVolumeOutput')).toHaveText('40%');
  });

  test('Click volume changes only the click, at once, and keeps the menu open', async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150); // popups only start closing on a click 100ms after they open
    await page.locator('#metronomeVolumeSlider').fill('60');
    await page.click('#metronomeOptionsContextMenuVolume label'); // a click there leaves the menu up
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
    const slider = await page.inputValue('#metronomeVolumeSlider');
    await expect(page.locator('#metronomeVolumeOutput')).toHaveText(slider + '%');
    await expect(page.locator('#metronomeOptionsAnchor')).toHaveClass(/selected/);
    const scales = await page.evaluate(() => ({
      volume: window.myGrooveWriter.myGrooveUtils.getMetronomeVolume(),
      clicks: [window.MIDI.noteVolume[76], window.MIDI.noteVolume[77]],
      drums: [38, 35, 42].map((n) => window.MIDI.noteVolume[n]), // snare, kick, hi-hat: untouched
    }));
    expect(scales).toEqual({
      volume: Number(slider),
      clicks: [Number(slider) / 100, Number(slider) / 100],
      drums: [undefined, undefined, undefined],
    });
  });

  test("the arrows point the way the submenus open: the gear menu's right, the main menu's left (Mike)", async ({
    page,
  }) => {
    const arrow = (selector) =>
      page.locator(selector).evaluate((e) => getComputedStyle(e, '::after').content);
    expect(await arrow('#editAnchor')).toBe('"\uf0d9"'); // the main menu's submenus open to its left
    await page.click('#metronomeOptionsAnchor');
    for (const item of [
      '#metronomeOptionsContextMenuGapClick',
      '#metronomeOptionsContextMenuOffTheOne',
    ])
      expect(await arrow(item)).toBe('"\uf0da"');
    await page.click('#metronomeOptionsContextMenuGapClick');
    const menu = await page.locator('#metronomeOptionsContextMenu').boundingBox();
    const submenu = await page.locator('#metronomeOptionsGapClickContextMenu').boundingBox();
    expect(submenu.x).toBeGreaterThanOrEqual(menu.x + menu.width - 1); // it did open on the right
  });

  test('Gap click: its submenu offers Off, 1+1, 3+1, 2+2, and 1+1 silences every other bar', async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuGapClick');
    expect(await visibleEntries(page, 'metronomeOptionsGapClickContextMenu')).toEqual([
      'Off',
      '1 + 1 1 bar on, 1 off',
      '3 + 1 3 bars on, 1 off',
      '2 + 2 2 bars on, 2 off',
    ]);
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible(); // stays up beside it
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsGapClickContextMenu1plus1');
    await page.waitForTimeout(200); // both stay up a moment, with the check mark, then close
    await expect(page.locator('#metronomeOptionsGapClickContextMenu1plus1')).toHaveClass(
      /menuChecked/
    );
    await expect(page.locator('#metronomeOptionsGapClickContextMenu')).toBeVisible();
    await expect(page.locator('#metronomeOptionsContextMenuGapClick')).toHaveClass(/menuChecked/);
    await expect(page.locator('#metronome4ths')).toHaveClass(/buttonSelected/);
    await expect(page.locator('#metronomeOptionsAnchor')).toHaveClass(/selected/);
    const gap = await page.evaluate(() => {
      const gu = window.myGrooveWriter.myGrooveUtils;
      return {
        on: gu.getMetronomeGapClick(),
        bars: [0, 1, 2, 3].map((b) => gu.isMetronomeGapBar(b)),
      };
    });
    expect(gap).toEqual({ on: true, bars: [false, true, false, true] });

    // 3+1: three bars of click, one silent
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden();
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuGapClick');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsGapClickContextMenu3plus1');
    expect(
      await page.evaluate(() =>
        [0, 1, 2, 3, 4].map((b) => window.myGrooveWriter.myGrooveUtils.isMetronomeGapBar(b))
      )
    ).toEqual([false, false, false, true, false]);

    // and off again
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden();
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuGapClick');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsGapClickContextMenuOff');
    await expect(page.locator('#metronomeOptionsContextMenuGapClick')).not.toHaveClass(
      /menuChecked/
    );
    await expect(page.locator('#metronomeOptionsAnchor')).not.toHaveClass(/selected/);
  });

  test('Offset click cascades: the parent stays up, and on a computer a second click leaves it up', async ({
    page,
  }) => {
    const shown = (id) => page.locator('#' + id).isVisible();
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuOffTheOne');
    expect(await shown('metronomeOptionsContextMenu')).toBe(true);
    expect(await shown('metronomeOptionsOffsetClickContextMenu')).toBe(true);

    await page.click('#metronomeOptionsContextMenuOffTheOne');
    expect(await shown('metronomeOptionsContextMenu')).toBe(true);
    expect(await shown('metronomeOptionsOffsetClickContextMenu')).toBe(true);
  });

  test('on a computer, resting the pointer on Gap click or Offset click opens its submenu', async ({
    page,
  }) => {
    const gap = page.locator('#metronomeOptionsGapClickContextMenu');
    const offset = page.locator('#metronomeOptionsOffsetClickContextMenu');
    await page.click('#metronomeOptionsAnchor');
    await page.hover('#metronomeOptionsContextMenuGapClick');
    await expect(gap).toBeVisible();
    // into the submenu: it stays up
    await page.hover('#metronomeOptionsGapClickContextMenu3plus1');
    await page.waitForTimeout(300);
    await expect(gap).toBeVisible();
    // onto Offset click: its submenu replaces Gap click's, the options menu stays
    await page.hover('#metronomeOptionsContextMenuOffTheOne');
    await expect(offset).toBeVisible();
    await expect(gap).toBeHidden();
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
    // onto another item: the submenu closes
    await page.hover('#metronomeOptionsContextMenuCountIn');
    await expect(offset).toBeHidden();
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
  });

  test('choosing an offset applies it and closes both menus', async ({ page }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuOffTheOne');
    // popups only start closing on an outside tap 100ms after they open (so the opening tap does
    // not close them); a person is never that quick, so wait it out
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsOffsetClickContextMenuOnTheE');
    // both stay up a moment, to show the check mark, then close
    await page.waitForTimeout(200);
    await expect(page.locator('#metronomeOptionsOffsetClickContextMenu')).toBeVisible();
    await expect(page.locator('#metronomeOptionsOffsetClickContextMenuOnTheE')).toHaveClass(
      /menuChecked/
    );
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden();
    await expect(page.locator('#metronomeOptionsOffsetClickContextMenu')).toBeHidden();
    await expect(page.locator('#metronomeOptionsAnchor')).toHaveClass(/selected/);
  });

  test('Metronome only checks itself and starts the metronome', async ({ page }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuSolo');
    await expect(page.locator('#metronomeOptionsContextMenuSolo')).toHaveClass(/menuChecked/);
    await expect(page.locator('#metronome4ths')).toHaveClass(/buttonSelected/);
  });

  test('choosing Count in leaves the menu up a moment, to show its check mark, then closes it', async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    await page.waitForTimeout(150);
    await page.click('#metronomeOptionsContextMenuCountIn');
    await page.waitForTimeout(200);
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
    await expect(page.locator('#metronomeOptionsContextMenuCountIn')).toHaveClass(/menuChecked/);
    // (half a second; longer on a busy computer, with Mike's count loading)
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden({ timeout: 5000 });
  });

  test('Count in toggles without errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuCountIn');
    await expect(page.locator('#metronomeOptionsContextMenuCountIn')).toHaveClass(/menuChecked/);
    await expect(page.locator('#metronomeOptionsAnchor')).toHaveClass(/selected/);

    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden();
    await page.click('#metronomeOptionsAnchor');
    await page.click('#metronomeOptionsContextMenuCountIn');
    await expect(page.locator('#metronomeOptionsContextMenuCountIn')).not.toHaveClass(
      /menuChecked/
    );
    expect(errors).toEqual([]);
  });

  test.describe('Auto speed up dialog', () => {
    const open = async (page) => {
      await page.click('#metronomeOptionsAnchor');
      await page.click('#metronomeOptionsContextMenuSpeedUp');
      await expect(page.locator('#metronomeAutoSpeedupConfiguration')).toBeVisible();
    };
    const setAmount = async (page, value) => {
      await page.locator('#metronomeAutoSpeedupTempoIncreaseAmount').fill(String(value));
      await page.dispatchEvent('#metronomeAutoSpeedupTempoIncreaseAmount', 'input');
    };

    test('opens as a dialog that tapping outside does not dismiss', async ({ page }) => {
      await open(page);
      await page.mouse.click(5, 300);
      await expect(page.locator('#metronomeAutoSpeedupConfiguration')).toBeVisible();
    });

    test('the summary follows the sliders', async ({ page }) => {
      await open(page);
      await setAmount(page, 30);
      await expect(page.locator('#metronomeAutoSpeedupTempoIncreaseAmountOutput')).toHaveText('30');
    });

    test('Cancel restores the settings and turns Auto speed up back off', async ({ page }) => {
      await open(page);
      await setAmount(page, 30);
      await page.check('#metronomeAutoSpeedUpKeepGoingForever');
      await page.click('#metronomeAutoSpeedupConfiguration .navModalCancel');

      await expect(page.locator('#metronomeAutoSpeedupConfiguration')).toBeHidden();
      expect(await page.inputValue('#metronomeAutoSpeedupTempoIncreaseAmount')).toBe('5');
      // stopping at the goal is the default (Mike), and Cancel puts it back
      await expect(page.locator('#metronomeAutoSpeedUpKeepGoingForever')).not.toBeChecked();
      await expect(page.locator('#metronomeOptionsContextMenuSpeedUp')).not.toHaveClass(
        /menuChecked/
      );
    });

    test('Done keeps the settings and leaves it on', async ({ page }) => {
      await open(page);
      await setAmount(page, 30);
      await page.click('#metronomeAutoSpeedupConfiguration .navModalDone');

      await expect(page.locator('#metronomeAutoSpeedupConfiguration')).toBeHidden();
      expect(await page.inputValue('#metronomeAutoSpeedupTempoIncreaseAmount')).toBe('30');
      await expect(page.locator('#metronomeOptionsContextMenuSpeedUp')).toHaveClass(/menuChecked/);
    });
  });
});

test.describe('phones', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });

  test("the gear menu's arrows point down: on an upright phone its submenus open below it", async ({
    page,
  }) => {
    await page.click('#metronomeOptionsAnchor');
    const arrow = (selector) =>
      page.locator(selector).evaluate((e) => getComputedStyle(e, '::after').content);
    expect(await arrow('#metronomeOptionsContextMenuGapClick')).toBe('"\uf0d7"');
    expect(await arrow('#metronomeOptionsContextMenuOffTheOne')).toBe('"\uf0d7"');
    await page.click('#metronomeOptionsContextMenuGapClick');
    const menu = await page.locator('#metronomeOptionsContextMenu').boundingBox();
    const submenu = await page.locator('#metronomeOptionsGapClickContextMenu').boundingBox();
    expect(submenu.y).toBeGreaterThanOrEqual(menu.y + menu.height - 1);
  });

  test("the Edit menu has Undo and Redo only (no Advanced Edit: a double tap opens a note's menu)", async ({
    page,
  }) => {
    await page.reload();
    await page.waitForSelector('#svgTarget svg');
    await openGroup(page, 'editAnchor');
    await expect(page.locator('#editContextMenu li')).toHaveCount(2);
    await expect(page.locator('#advancedEditAnchor')).toHaveCount(0);
  });

  test("a tap's sound comes a moment later; a double tap makes no sound", async ({ page }) => {
    await loadGroove(page, GROOVE);
    await page.evaluate(() => {
      window.__sounds = [];
      window.MIDI.WebAudio = window.MIDI.WebAudio || {};
      window.MIDI.WebAudio.noteOn = (channel, note) => window.__sounds.push(note);
    });
    const sounds = () => page.evaluate(() => window.__sounds.slice());

    await page.tap('#snare1'); // a single tap: a normal snare stroke, after the double-tap wait
    expect(await sounds()).toEqual([]);
    await expect.poll(sounds, { timeout: 2000 }).toEqual([38]); // constant_OUR_MIDI_SNARE_NORMAL

    await page.waitForTimeout(500);
    await page.evaluate(() => (window.__sounds.length = 0));
    await page.tap('#snare2');
    await page.tap('#snare2'); // a double tap: the menu opens, and nothing sounds
    await expect(page.locator('#snareContextMenu')).toBeVisible();
    await page.waitForTimeout(600);
    expect(await sounds()).toEqual([]);
  });

  test('a tap adds a note at once; a double tap opens its menu instead', async ({ page }) => {
    await loadGroove(page, GROOVE); // snare on 2 and 4 only
    const snare = () => new URL(page.url()).searchParams.get('S');
    const before = snare();

    await page.tap('#snare1');
    expect(snare()).not.toBe(before); // added straight away
    await expect(page.locator('#snareContextMenu')).toBeHidden();

    await page.waitForTimeout(600); // a second tap later on: a plain tap, takes it off again
    await page.tap('#snare1');
    expect(snare()).toBe(before);
    await expect(page.locator('#snareContextMenu')).toBeHidden();

    await page.waitForTimeout(600);
    await page.tap('#snare1');
    await page.tap('#snare1'); // double tap: the note is as it was, and its menu is open
    expect(snare()).toBe(before);
    await expect(page.locator('#snareContextMenu')).toBeVisible();
    // choosing a sound from it sets the note
    await page.locator('#snareContextMenu li', { hasText: 'Ghost' }).first().click();
    expect(snare()?.charAt(2)).toBe('g');
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await page.reload();
    await page.waitForSelector('#svgTarget svg');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });

  test('the Groove Setup dialog fits on the screen', async ({ page }) => {
    await page.reload();
    await page.waitForSelector('#svgTarget svg');
    await openGrooveSetup(page);
    const card = await page.evaluate(() => {
      const r = document.getElementById('grooveSetupModalCard').getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    });
    expect(card.top).toBeGreaterThanOrEqual(0);
    expect(card.bottom).toBeLessThanOrEqual(844);
    expect(card.left).toBeGreaterThanOrEqual(0);
    expect(card.right).toBeLessThanOrEqual(390);
  });

  test('held sideways, the sheet music, the Hi-Hat / Snare / Kick rows and the add button all fit on screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 852, height: 393 }); // iPhone 16, landscape
    await loadGroove(page, grooveUrl(GROOVE));
    const layout = () =>
      page.evaluate(() => {
        const box = (sel) => document.querySelector(sel).getBoundingClientRect();
        const rows = ['.hi-hat-container', '.snare-container', '.kick-container'].map(box);
        const grid = document.getElementById('musicalInput');
        return {
          sheetBottom: box('#RightHandContent > .Printable').bottom,
          gridBottom: box('#musicalInput').bottom,
          // hidden toms take no room: the rows follow one another directly
          rowsTouch: rows[0].bottom === rows[1].top && rows[1].bottom === rows[2].top,
          highlightReachesKick: Math.abs(box('#bg-highlight0').bottom - rows[2].bottom) <= 2,
          // the measure and its round add-measure button fit across: no sideways scrolling
          scrollsSideways: grid.scrollWidth > grid.clientWidth,
          addButtonInside: box('#addMeasureButton').right <= box('#musicalInput').right,
        };
      });
    const shown = await layout();
    expect(shown.gridBottom).toBeLessThanOrEqual(393);
    expect(shown.sheetBottom).toBeLessThan(shown.gridBottom);
    expect(shown.rowsTouch).toBe(true);
    expect(shown.highlightReachesKick).toBe(true);
    expect(shown.scrollsSideways).toBe(false);
    expect(shown.addButtonInside).toBe(true);
    await expect(page.locator('#totalPlayTime')).toHaveCount(0); // no practice counter (removed before release)
    // with the toms shown, their rows come back between them
    await page.click('#bottomToms');
    expect((await layout()).rowsTouch).toBe(false);
  });
});

test.describe('phones held sideways', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('the drum kit pill is back on the top line, right after the gear, at every sideways phone size', async ({
    page,
  }) => {
    for (const [width, height] of [
      [932, 430],
      [852, 393],
      [812, 375],
      [667, 375],
    ]) {
      await page.setViewportSize({ width, height });
      const m = await page.evaluate(() => {
        const r = (id) => document.getElementById(id).getBoundingClientRect();
        const kit = r('kitPill');
        return {
          shown: kit.width > 0,
          sameHeight: Math.round(kit.height) === Math.round(r('clickPill').height),
          sameLine: Math.abs(kit.top - r('clickPill').top) < 1,
          afterGear: Math.round(kit.left - r('countScreenButton').right), // after the last round button
          roomBeforeMenu: r('hamburgerButton').left - kit.right,
        };
      });
      expect(m, `at ${width}x${height}`).toMatchObject({
        shown: true,
        sameHeight: true,
        sameLine: true,
        afterGear: 20,
      });
      expect(m.roomBeforeMenu, `at ${width}x${height}`).toBeGreaterThan(40);
    }
    // held upright there is no room: the kit is chosen in the menu
    await page.setViewportSize({ width: 393, height: 852 });
    await expect(page.locator('#kitPill')).toBeHidden();
  });

  // the space between the grey card's edge and its content: the row bars (drawn by each row's ::before)
  // on three sides and the add-measure button on the right
  const margins = (page) =>
    page.evaluate(() => {
      const card = document.getElementById('musicalInput');
      const c = card.getBoundingClientRect();
      const zoom =
        parseFloat(getComputedStyle(document.getElementById('measureContainer')).zoom) || 1;
      const bar = (sel) => {
        const e = document.querySelector(sel);
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e, '::before');
        const top = r.top + zoom * parseFloat(cs.top);
        return {
          left: r.left + zoom * parseFloat(cs.left),
          top,
          bottom: top + zoom * parseFloat(cs.height),
        };
      };
      const add = document.getElementById('addMeasureButton').getBoundingClientRect();
      return {
        left: bar('.hi-hat-container').left - c.left,
        right: c.right - add.right,
        top: bar('.hi-hat-container').top - c.top,
        bottom: c.bottom - bar('.kick-container').bottom,
        scrollsSideways: card.scrollWidth > card.clientWidth,
      };
    });

  test('slimmer bars: a 48px top bar and a 44px player bar with BPM and Swing on one row', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 852, height: 393 });
    await loadGroove(page, grooveUrl(GROOVE));
    const bars = await page.evaluate(() => {
      const box = (sel) => document.querySelector(sel).getBoundingClientRect();
      return {
        top: box('#TopNav').height,
        player: box('#midiPlayer').height,
        playerTop: box('#midiPlayer').top,
        contentTop: Math.round(box('#RightHandContent').top),
        oneRow: box('#midiPlayer .tempoRow').top === box('#midiPlayer .swingRow').top,
      };
    });
    const { contentTop, ...barSizes } = bars;
    expect(barSizes).toEqual({ top: 48, player: 44, playerTop: 48, oneRow: true });
    expect(Math.abs(contentTop - 92)).toBeLessThanOrEqual(1); // the content starts under both bars
    await page.click('#hamburgerButton');
    const menu = await page.evaluate(() =>
      document.getElementById('hamburgerMenu').getBoundingClientRect().toJSON()
    );
    expect(menu.top).toBeGreaterThanOrEqual(48);
    expect(menu.bottom).toBeLessThanOrEqual(393);
  });

  // Chrome on Android flashed a see-through blue box over the whole page on every tap (a tester's
  // video of a Galaxy S24+); the editor turns the tap highlight off. Headless Chromium draws no tap
  // highlight, so check that everything tappable (notes, stickings, row labels, menu items, buttons)
  // has a transparent one.
  test('tapping shows no tap highlight', async ({ page }) => {
    await page.setViewportSize({ width: 750, height: 354 }); // a Galaxy S24+ held sideways
    await loadGroove(page, grooveUrl(GROOVE));
    const highlighted = await page.evaluate(() => {
      const tappable = document.querySelectorAll('[onclick], button, a, li, .note_part, input');
      const out = [];
      for (const e of tappable) {
        const c = getComputedStyle(e).webkitTapHighlightColor;
        if (c !== 'rgba(0, 0, 0, 0)') out.push(`${e.tagName.toLowerCase()}#${e.id} ${c}`);
      }
      return { count: tappable.length, highlighted: out.slice(0, 5) };
    });
    expect(highlighted.count).toBeGreaterThan(100);
    expect(highlighted.highlighted).toEqual([]);
  });

  for (const [width, height] of [
    [852, 393], // iPhone 16
    [740, 360], // the measure scaled to 90%
    [667, 375], // iPhone SE: scaled to 80%
  ]) {
    test(`at ${width} x ${height} the rows and the add button sit in the middle of the grey card, toms or not`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await loadGroove(page, grooveUrl(GROOVE));
      for (const toms of [false, true]) {
        if (toms) await page.click('#bottomToms');
        const m = await margins(page);
        expect(m.scrollsSideways, `toms ${toms}`).toBe(false);
        expect(Math.abs(m.left - m.right), `left ${m.left} / right ${m.right}`).toBeLessThanOrEqual(
          2
        );
        expect(Math.abs(m.top - m.bottom), `top ${m.top} / bottom ${m.bottom}`).toBeLessThanOrEqual(
          2
        );
        expect(m.left).toBeGreaterThanOrEqual(0);
      }
    });
  }
});

test.describe('desktop', () => {
  test('there is no Advanced Edit item without touch', async ({ page }) => {
    await expect(page.locator('#advancedEditAnchor')).toHaveCount(0);
  });
});

test.describe('the playing note highlight', () => {
  test('a flam lights up as one box, grace note and note together, with no gap (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=24&Tempo=50&Measures=1&H=|------------------------|&S=|OoOooofOoOooOooooofOoOoo|&K=|------------------------|'
    );
    await page.waitForSelector('#svgTarget rect.abcr');
    const boxes = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('#svgTarget rect.abcr')].map((r) => r.id);
      return { count: ids.length, unique: new Set(ids).size };
    });
    expect(boxes).toEqual({ count: 24, unique: 24 }); // one box a note, the flams' included
  });
});

test.describe('pre-release fixes', () => {
  test('a link opened in view mode shows no Toms or Clear (they are for editing)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?Mode=view&TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#svgTarget svg');
    await expect(page.locator('#bottomToms')).toBeHidden();
    await expect(page.locator('#bottomClear')).toBeHidden();
    await expect(page.locator('#bottomShare')).toBeVisible();
    // and edit mode shows them again
    await page.evaluate(() => window.myGrooveWriter.swapViewEditMode());
    await expect(page.locator('#bottomToms')).toBeVisible();
    await expect(page.locator('#bottomClear')).toBeVisible();
  });

  test('a kick or snare permutation hides its row with any number of bars', async ({ page }) => {
    const two = (row) => '|' + row + '|' + row + '|';
    for (const [mode, hidden] of [
      ['kick_16ths', 'kickRowHidden'],
      ['snare_16ths', 'snareRowHidden'],
    ]) {
      await page.goto(
        `/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=2&H=${two('x-x-x-x-x-x-x-x-')}&S=${two('----O-------O---')}&K=${two('o-------o-------')}`
      );
      await page.waitForSelector('#hi-hat0');
      await page.evaluate((mode) => window.myGrooveWriter.permutationPopupClick(mode), mode);
      await expect
        .poll(() =>
          page.evaluate(
            (cls) => document.querySelector('.notes-row-container').classList.contains(cls),
            hidden
          )
        )
        .toBe(true);
    }
  });

  test('the Share box has no short link, and unticking Embed code puts the plain link back', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    await page.click('#bottomShare');
    await expect(page.locator('#fullURLPopup')).toBeVisible();
    await expect(page.locator('#shortenerCheckbox')).toHaveCount(0);
    await page.check('#embedCodeCheckbox');
    await expect(page.locator('#fullURLPopupTextField')).toHaveValue(/<iframe/);
    await page.uncheck('#embedCodeCheckbox');
    await expect(page.locator('#fullURLPopupTextField')).toHaveValue(/TimeSig=4\/4/);
    await expect(page.locator('#fullURLPopupTextField')).not.toHaveValue(/<iframe/);
  });
});

test.describe('pre-release fixes (code review)', () => {
  const groove = (q) => '/index.html?' + q;

  test('a link cannot add lines of its own to the sheet music (no code runs from a title)', async ({
    page,
  }) => {
    const payload =
      'Title=x%0A%25%25beginjs%0Awindow.gsHacked%3D1%0A%25%25endjs&Author=a%0A%25%25beginjs%0Awindow.gsHacked%3D2%0A%25%25endjs';
    for (const address of [
      '/GrooveEmbed.html?TimeSig=4/4&Div=16&H=|x-x-x-x-x-x-x-x-|&' + payload,
      groove('TimeSig=4/4&Div=16&H=|x-x-x-x-x-x-x-x-|&' + payload),
    ]) {
      await page.goto(address);
      await page.waitForSelector('svg');
      expect(await page.evaluate(() => window.gsHacked)).toBeUndefined();
    }
    // the editor shows the title as one line
    await expect(page.locator('#tuneTitle')).toHaveValue('x %%beginjs window.gsHacked=1 %%endjs');
  });

  test('a 16-bar groove keeps all 16 bars through Undo and a reload, and stops adding there', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.evaluate(() => window.myGrooveWriter.startBlankGroove(16));
    await expect(page.locator('.staff-container')).toHaveCount(16);
    await expect(page.locator('#addMeasureButton')).toHaveCount(0); // no more than 16
    await page.click('#kick240'); // the first note of bar 16
    await page.click('#kick0');
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    await expect(page.locator('.staff-container')).toHaveCount(16);
    expect(new URL(page.url()).searchParams.get('Measures')).toBe('16');
    await page.reload();
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('.staff-container')).toHaveCount(16);
    expect(
      await page.evaluate(() => window.myGrooveWriter.grooveDataFromClickableUI().kick_array[240])
    ).toBeTruthy();
  });

  test('Undo across a time signature change brings the old one back everywhere', async ({
    page,
  }) => {
    // 3/4 and 6/8 have as many 1/16 notes a measure
    await page.goto(groove('TimeSig=3/4&Div=16&Measures=1&H=|x-x-x-x-x-x-|&K=|o-----o-----|'));
    await page.waitForSelector('#hi-hat0');
    await openGrooveSetup(page);
    await page.selectOption('#timeSigPopupTimeSigTop', '6');
    await page.selectOption('#timeSigPopupTimeSigBottom', '8');
    await page.click('#grooveSetupModalDone');
    await expect(page.locator('#timeSigLabel')).toHaveText('6/8');
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    await expect(page.locator('#timeSigLabel')).toHaveText('3/4');
    // and a time signature with a subdivision of the same size: the link says the right subdivision
    await page.goto(groove('TimeSig=2/4&Div=16&Measures=1&H=|xxxxxxxx|'));
    await page.waitForSelector('#hi-hat0');
    await openGrooveSetup(page);
    await page.selectOption('#timeSigPopupTimeSigTop', '4');
    // (the dialog's subdivision list hides while the sidebar shows; Done reads it all the same)
    await page.evaluate(() => {
      document.getElementById('subdivisionSelect').value = '8';
    });
    await page.click('#grooveSetupModalDone');
    await expect(page.locator('#timeSigLabel')).toHaveText('4/4');
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    await expect(page.locator('#timeSigLabel')).toHaveText('2/4');
    const link = new URL(page.url()).searchParams;
    expect([link.get('TimeSig'), link.get('Div')]).toEqual(['2/4', '16']);
    // a link in cut time opens showing it
    await page.goto(groove('TimeSig=2/2&Div=16&Measures=1'));
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#timeSigLabel')).toHaveText('2/2');
  });

  test("Groove Info's Done keeps a time signature its lists don't have", async ({ page }) => {
    for (const timeSig of ['16/4', '4/2']) {
      await page.goto(groove(`TimeSig=${timeSig}&Div=8&Measures=1&K=|o---------------|`));
      await page.waitForSelector('#hi-hat0');
      await openGrooveSetup(page);
      await page.fill('#tuneTitle', 'Long bar');
      await page.click('#grooveSetupModalDone');
      expect(new URL(page.url()).searchParams.get('TimeSig')).toBe(timeSig);
      await expect(page.locator('#timeSigLabel')).toHaveText(timeSig);
      await page.click('#kick1');
      expect(
        await page.evaluate(
          () => window.myGrooveWriter.grooveDataFromClickableUI().kick_array.filter(Boolean).length
        )
      ).toBe(2);
    }
  });

  test('a link that is cut short or makes no sense still opens a working editor', async ({
    page,
  }) => {
    await page.goto(groove('TimeSig=4/4&Div=16&Title=Groove%2&H=|x-x-x-x-x-x-x-x-|'));
    await page.waitForSelector('#svgTarget svg');
    await expect(page.locator('#tuneTitle')).toHaveValue('Groove%2');
    await page.goto(groove('TimeSig=abc/4&Div=512&Measures=10'));
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#timeSigLabel')).toHaveText('4/4');
    expect(
      await page.evaluate(() => window.myGrooveWriter.grooveDataFromClickableUI().timeDivision)
    ).toBe(16);
    // an old book link (the Book page has moved out of GrooveScribe) opens the plain editor
    await page.goto('/index.html?BookAll=not-a-book');
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#gridHelpButton')).toHaveCount(1);
  });

  test('going back to the kit playing while another downloads keeps the kit playing', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.route('**/soundfont/kits/jazz-*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000)); // a slow connection
      await route.continue();
    });
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await pressPlay(page);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(window.MIDI && window.MIDI.Soundfont && window.MIDI.Soundfont.gunshot)
        )
      )
      .toBe(true);
    await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.stopMIDI_playback());
    const snare = () =>
      page.evaluate(() => window.MIDI.Soundfont.gunshot.D2.split(',')[1].slice(0, 40));
    const popSnare = await snare();
    await page.click('#drumKit_jazz');
    await page.click('#drumKit_standard'); // changed their mind before Jazz arrived
    await page.waitForTimeout(3000);
    await expect(page.locator('#drumKit_standard')).toHaveClass(/buttonSelected/);
    expect(await snare()).toBe(popSnare);
  });

  test('the beat chooser closes when Undo changes the groove under it', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(groove('TimeSig=4/4&Div=Custom&SubDiv=4444&Measures=1'));
    await page.waitForSelector('#hi-hat0');
    await openGrooveSetup(page);
    await page.selectOption('#timeSigPopupTimeSigTop', '5');
    await page.click('#grooveSetupModalDone');
    await expect(page.locator('.beatLabel')).toHaveCount(5);
    await page.locator('.beatLabel').nth(4).click();
    await expect(page.locator('#beatChooser')).toBeVisible();
    await page.keyboard.press('Control+z'); // back to 4/4
    await expect(page.locator('#beatChooser')).toBeHidden();
    await expect(page.locator('.beatLabel')).toHaveCount(4);
    expect(new URL(page.url()).searchParams.get('SubDiv')).toBe('4444');
  });

  test('row menus count from the start of each measure (7/8 in 1/8 notes)', async ({ page }) => {
    await page.goto(groove('TimeSig=7/8&Div=8&Measures=2'));
    await page.waitForSelector('#hi-hat0');
    await page.click(`[onclick*="noteLabelClick(event, 'hh', 2)"]`);
    await page.evaluate(() => window.myGrooveWriter.noteLabelPopupClick('hh', 'downbeats'));
    const hh = await page.evaluate(() =>
      window.myGrooveWriter
        .grooveDataFromClickableUI()
        .hh_array.map((n) => (n ? 'x' : '-'))
        .join('')
    );
    expect(hh.slice(7)).toBe('x-x-x-x'); // measure 2 starts on its own downbeat
  });

  test('the full-screen count asks to keep the screen on again after the phone hid the page', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.gsWakeLocks = [];
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request() {
            const lock = new EventTarget();
            lock.release = () => Promise.resolve();
            window.gsWakeLocks.push(lock);
            return Promise.resolve(lock);
          },
        },
      });
    });
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.click('#countScreenButton');
    await expect.poll(() => page.evaluate(() => window.gsWakeLocks.length)).toBe(1);
    // the browser lets go of the lock while the page is hidden, then the page shows again
    await page.evaluate(() => {
      window.gsWakeLocks[0].dispatchEvent(new Event('release'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => page.evaluate(() => window.gsWakeLocks.length)).toBe(2);
  });

  test('a pasted beat of count stickings shows its own counts', async ({ page }) => {
    await page.goto(
      groove('TimeSig=4/4&Div=16&Measures=1&Stickings=|cccc------------|&H=|x---------------|')
    );
    await page.waitForSelector('#hi-hat0');
    await page.click('#kick0'); // a note in beat 1, so Ctrl+C copies beat 1
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    const counts = await page.evaluate(() =>
      [4, 5, 6, 7].map((i) => document.getElementById('sticking_count' + i).textContent)
    );
    expect(counts).toEqual(['2', 'e', '&', 'a']);
  });
});

test.describe('pre-release fixes (undo and links)', () => {
  const BLANK =
    '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|';
  const kicks = (page) =>
    page.evaluate(
      () => window.myGrooveWriter.grooveDataFromClickableUI().kick_array.filter(Boolean).length
    );
  const undo = (page) => page.evaluate(() => window.myGrooveWriter.undoCommand());

  test('Undo goes back through a drum kit change, Toms and View mode to the notes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(BLANK);
    await page.waitForSelector('#hi-hat0');
    await page.click('#kick0');
    await page.click('#kick8');
    await page.click('#drumKit_jazz');
    await page.click('#bottomToms');
    await expect(page.locator('.toms-container').first()).toBeVisible();
    await page.evaluate(() => {
      window.myGrooveWriter.swapViewEditMode();
      window.myGrooveWriter.swapViewEditMode();
    });
    await undo(page); // Toms off again
    await expect(page.locator('.toms-container').first()).toBeHidden();
    await undo(page); // back to Pop
    await expect(page.locator('#drumKit_standard')).toHaveClass(/buttonSelected/);
    expect(await kicks(page)).toBe(2);
    await undo(page);
    expect(await kicks(page)).toBe(1);
    await undo(page);
    expect(await kicks(page)).toBe(0);
    // and Redo goes forward again
    await page.evaluate(() => window.myGrooveWriter.redoCommand());
    expect(await kicks(page)).toBe(1);
  });

  test('swing is saved in the link, and typed swing goes in 5s like the slider', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=8&Tempo=90&Measures=1&H=|xxxxxxxx|&S=|--O---O-|&K=|o---o---|'
    );
    await page.waitForSelector('#hi-hat0');
    await page.evaluate(() => {
      const slider = document.querySelector('[id^="swingInput"]');
      slider.value = '30';
      slider.dispatchEvent(new Event('input'));
    });
    await expect.poll(() => new URL(page.url()).searchParams.get('Swing')).toBe('30');
    await page.reload();
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('30%');
    await page.click('[id^="swingOutput"]');
    await page.keyboard.type('7');
    await page.keyboard.press('Enter');
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('5%');
  });

  test('the tempo box keeps to 10-300 and ignores a box left empty', async ({ page }) => {
    await page.goto(BLANK);
    await page.waitForSelector('#hi-hat0');
    const box = page.locator('[id^="tempoTextField"]');
    await box.fill('');
    await box.press('Enter');
    await page.click('#svgTarget');
    await expect(box).toHaveValue('80');
    await box.fill('500');
    await box.press('Enter');
    await page.click('#svgTarget');
    await expect(box).toHaveValue('300');
    await expect.poll(() => new URL(page.url()).searchParams.get('Tempo')).toBe('300');
    // the slowest, one note at a time: kept in the link, and back after a reload
    await box.fill('4');
    await box.press('Enter');
    await page.click('#svgTarget');
    await expect(box).toHaveValue('10');
    await expect.poll(() => new URL(page.url()).searchParams.get('Tempo')).toBe('10');
    await page.reload();
    await page.waitForSelector('#hi-hat0');
    await expect(box).toHaveValue('10');
    await expect(page.locator('input[id^="tempoInput"]')).toHaveValue('10');
    await page.click('#countScreenButton');
    await expect(page.locator('#countScreenBpm')).toHaveText('10');
    await page.click('#countScreenSlower');
    await expect(page.locator('#countScreenBpm')).toHaveText('10');
    await page.click('#countScreenFaster');
    await expect(page.locator('#countScreenBpm')).toHaveText('11');
  });

  test('swing follows the subdivision, in any time signature', async ({ page }) => {
    await page.goto('/index.html?TimeSig=3/4&Div=16&Tempo=80&Measures=1&Swing=30&H=|x-x-x-x-x-x-|');
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('30%');
    await page.goto('/index.html?TimeSig=3/4&Div=12&Tempo=80&Measures=1&H=|xxxxxxxxx|');
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('N/A');
    await page.goto(
      '/GrooveEmbed.html?TimeSig=3/4&Div=16&Tempo=80&Measures=1&Swing=30&H=|x-x-x-x-x-x-|'
    );
    await page.waitForSelector('svg');
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('30%');
  });

  test('a permutation keeps to one bar: no add button, and a two-bar groove picked keeps its first', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#hi-hat0');
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await expect(page.locator('#addMeasureButton')).toBeHidden();
    // a groove from the library (two bars) while the permutation is on
    await page.evaluate(() =>
      window.myGrooveWriter.loadNewGroove(
        '?TimeSig=4/4&Div=8&Tempo=80&Measures=2&H=|x-x-x-x-|xxxxxxxx|&S=|--O---O-|-O-O-O-O|&K=|o---o---|o-o-o-o-|'
      )
    );
    await expect(page.locator('.staff-container')).toHaveCount(1);
    const hh = () =>
      page.evaluate(() =>
        window.myGrooveWriter
          .grooveDataFromClickableUI()
          .hh_array.map((n) => (n ? 'x' : '-'))
          .join('')
      );
    const before = await hh();
    expect(before).toBe('x-x-x-x-');
    await page.reload();
    await page.waitForSelector('#hi-hat0');
    expect(await hh()).toBe(before); // not the two bars squeezed into one
  });
});

test.describe('pre-release fixes (custom measure labels)', () => {
  // how far each beat label's middle is from the middle of its beat's notes
  const labelOffsets = (page) =>
    page.evaluate(() => {
      const per = 8; // places a beat on the custom grid (1/32)
      const result = [];
      document.querySelectorAll('.beatLabel').forEach((label) => {
        const [, measure, beat] = /^beatLabel(\d+)_(\d+)$/.exec(label.id).map(Number);
        const cells = [];
        for (let k = 0; k < per; k++) {
          const cell = document.getElementById('hi-hat' + (measure * 4 * per + beat * per + k));
          if (cell && !cell.classList.contains('customUnused'))
            cells.push(cell.getBoundingClientRect());
        }
        const left = Math.min(...cells.map((c) => c.left));
        const right = Math.max(...cells.map((c) => c.right));
        const l = label.getBoundingClientRect();
        result.push(Math.round(Math.abs(l.left + l.width / 2 - (left + right) / 2)));
      });
      return result;
    });

  for (const [beats, width, height] of [
    ['|4536|8812|', 1440, 900],
    ['|3831|', 852, 393],
    ['|8888|', 852, 393], // zoomed to fit
    ['|4536|', 667, 375],
  ]) {
    test(`each beat label sits over its own notes (${beats} at ${width} x ${height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(
        `/index.html?TimeSig=4/4&Div=Custom&SubDiv=${beats}&Tempo=80&Measures=${beats.split('|').length - 2}`
      );
      await page.waitForSelector('#hi-hat0');
      for (const off of await labelOffsets(page)) expect(off).toBeLessThanOrEqual(1);
    });
  }

  test('an iPad held sideways fits a custom measure with a 1/32 beat, add-measure button included', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/index.html?TimeSig=4/4&Div=Custom&SubDiv=4448&Tempo=80&Measures=1');
    await page.waitForSelector('#hi-hat0');
    const fit = await page.evaluate(() => {
      const card = document.getElementById('musicalInput');
      return {
        scrolls: card.scrollWidth > card.clientWidth,
        addInside:
          document.getElementById('addMeasureButton').getBoundingClientRect().right <=
          card.getBoundingClientRect().right,
      };
    });
    expect(fit).toEqual({ scrolls: false, addInside: true });
  });
});

test.describe('pre-release fixes (keyboard)', () => {
  const G =
    '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----O-------O---|&K=|o-------o-------|';
  const rides = (page) =>
    page.evaluate(
      () => window.myGrooveWriter.grooveDataFromClickableUI().hh_array.filter(Boolean).length
    );
  const tempo = (page) => page.evaluate(() => window.myGrooveWriter.myGrooveUtils.getTempo());

  test('Space plays even after the metronome icon was clicked', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(G);
    await page.waitForSelector('[id^="midiPlayImage"]:is(.Stopped, .Paused, .Playing)', {
      timeout: 15000,
    });
    await page.click('#metronomeLabel'); // the click on (the icon keeps the focus)
    await expect(page.locator('#metronomeLabel')).toHaveClass(/clickOn/);
    await page.keyboard.press('Space');
    await expect
      .poll(() => page.evaluate(() => window.myGrooveWriter.myGrooveUtils.isPlaying()))
      .toBe(true);
    await expect(page.locator('#metronomeLabel')).toHaveClass(/clickOn/); // and the click is still on
    await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.stopMIDI_playback());
  });

  test('the arrow keys on a slider move that slider only', async ({ page }) => {
    await page.goto(G);
    await page.waitForSelector('#hi-hat0');
    await page.focus('[id^="swingInput"]');
    await page.keyboard.press('ArrowRight');
    expect(await tempo(page)).toBe(80);
    await page.focus('[id^="tempoInput"]');
    await page.keyboard.press('ArrowRight');
    expect(await tempo(page)).toBe(81); // one step, not two
  });

  test('shortcuts leave a groove alone while it is covered or in view mode', async ({ page }) => {
    await page.goto(G);
    await page.waitForSelector('#hi-hat0');
    // Groove Info open, its time signature list in focus
    await openGrooveSetup(page);
    await page.focus('#timeSigPopupTimeSigTop');
    await page.keyboard.press('r');
    expect(await rides(page)).toBe(0);
    await page.keyboard.press('Escape'); // closes it, as Cancel does
    await expect(page.locator('#grooveSetupModal')).toBeHidden();
    // view mode
    await page.evaluate(() => window.myGrooveWriter.swapViewEditMode());
    await page.keyboard.press('r');
    await page.keyboard.press('Control+z');
    expect(await rides(page)).toBe(0);
    expect(
      await page.evaluate(
        () => window.myGrooveWriter.grooveDataFromClickableUI().kick_array.filter(Boolean).length
      )
    ).toBe(2);
    await page.evaluate(() => window.myGrooveWriter.swapViewEditMode());
    // behind the full-screen count
    await page.click('#countScreenButton');
    await page.keyboard.press('r');
    await page.keyboard.press('Control+Alt+KeyB');
    expect(await rides(page)).toBe(0);
    await page.keyboard.press('Escape');
    // and in edit mode, with nothing over it, R works
    await page.keyboard.press('r');
    expect(await rides(page)).toBe(1);
  });

  test('Esc closes the menu and the note menus', async ({ page }) => {
    await page.goto(G);
    await page.waitForSelector('#hi-hat0');
    await page.click('#hamburgerButton');
    await expect(page.locator('#hamburgerMenu')).toHaveClass(/open/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#hamburgerMenu')).not.toHaveClass(/open/);
    await page.click('#snare4', { button: 'right' });
    const menu = page.locator('#snareContextMenu');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });
});

test.describe('pre-release fixes (phones and tablets)', () => {
  test('a tablet held upright fits a 1/16 measure and its add-measure button, with no "?" over the notes', async ({
    page,
  }) => {
    for (const [width, height] of [
      [744, 1133],
      [600, 960],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html');
      await page.waitForSelector('#hi-hat0');
      const fit = await page.evaluate(() => {
        const card = document.getElementById('musicalInput');
        return {
          scrolls: card.scrollWidth > card.clientWidth + 1,
          addInside:
            document.getElementById('addMeasureButton').getBoundingClientRect().right <=
            card.getBoundingClientRect().right + 0.5,
        };
      });
      expect(fit).toEqual({ scrolls: false, addInside: true });
      await expect(page.locator('#gridHelpButton')).toBeHidden();
    }
  });

  test('the full-screen count keeps every control on an upright phone', async ({ page }) => {
    // as on an iPhone, which has no full screen for a page: the browser window stays as it is (Chromium may refuse
    // to resize one in full screen)
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = undefined;
    });
    for (const [width, height] of [
      [393, 852],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto('/index.html?TimeSig=4/4&Div=16&Tempo=120&Measures=1');
      await page.waitForSelector('#hi-hat0');
      await page.evaluate(() => document.getElementById('countScreenButton').click());
      await expect(page.locator('#countScreen')).toHaveClass(/open/);
      const inside = await page.evaluate(() =>
        [...document.querySelectorAll('.countControls > :not(.tempoPad), .countClose')].every(
          (el) => {
            const box = el.getBoundingClientRect();
            return box.left >= 0 && box.right <= window.innerWidth && box.width >= 40;
          }
        )
      );
      expect(inside).toBe(true);
    }
  });

  test('the gear menu stays on a short screen, and menus close when the phone turns', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 734, height: 343 }); // an iPhone in Safari, held sideways
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.click('#metronomeOptionsAnchor');
    const menu = page.locator('#metronomeOptionsContextMenu');
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(343);
    await page.setViewportSize({ width: 343, height: 734 }); // turned upright
    await expect(menu).toBeHidden();
  });
});

test.describe('pre-release fixes (touch screens)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 852, height: 393 } });

  test('the BPM and Swing boxes are 16px, so an iPhone does not zoom into them', async ({
    page,
  }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    const sizes = await page.evaluate(() =>
      ['[id^="tempoTextField"]', '[id^="swingOutput"]'].map(
        (selector) => getComputedStyle(document.querySelector(selector)).fontSize
      )
    );
    expect(sizes).toEqual(['16px', '16px']);
  });
});

test.describe('pre-release fixes (smaller ones)', () => {
  const link = (page, key) => new URL(page.url()).searchParams.get(key);

  test('"Hi-Hat foot on the &s" puts the foot on each & in 1/8 triplets', async ({ page }) => {
    await page.goto('/index.html?TimeSig=4/4&Div=12&Tempo=80&Measures=1&K=|o--o--o--o--|');
    await page.waitForSelector('#hi-hat0');
    await page.click(`[onclick*="noteLabelClick(event, 'kick', 1)"]`);
    await page.evaluate(() => window.myGrooveWriter.noteLabelPopupClick('kick', 'hh_foot_ands_on'));
    expect(link(page, 'K')).toBe('|ox-ox-ox-ox-|'); // the kicks kept (o), the foot (x) on "1 & a"'s &
  });

  test('a muted row stays muted through a new measure and a new subdivision', async ({ page }) => {
    await page.goto('/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&S=|----O-------O---|');
    await page.waitForSelector('#hi-hat0');
    await page.evaluate(() => window.myGrooveWriter.muteInstrument('snare', 1, true));
    const muted = () =>
      page.evaluate(
        () => getComputedStyle(document.getElementById('unmutesnareButton1')).display !== 'none'
      );
    expect(await muted()).toBe(true);
    await page.click('#addMeasureButton');
    expect(await muted()).toBe(true);
    await page.evaluate(() => window.myGrooveWriter.changeDivision(8));
    expect(await muted()).toBe(true);
    // a different groove starts with nothing muted
    await page.evaluate(() =>
      window.myGrooveWriter.loadNewGroove(
        '?TimeSig=4/4&Div=16&Tempo=90&Measures=1&S=|----O-------O---|'
      )
    );
    expect(await muted()).toBe(false);
  });

  test('tempo changes in a row are one undo step, and the full-screen count adds none', async ({
    page,
  }) => {
    await page.goto('/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&K=|o---------------|');
    await page.waitForSelector('#hi-hat0');
    await page.click('#kick8'); // a real edit
    for (const tempo of [90, 100, 110]) {
      await page.evaluate((t) => window.myGrooveWriter.myGrooveUtils.setTempo(t), tempo);
      await expect.poll(() => link(page, 'Tempo')).toBe(String(tempo));
    }
    await page.evaluate(() => document.getElementById('countScreenButton').click());
    await page.keyboard.press('Escape');
    await expect(page.locator('#countScreen')).not.toHaveClass(/open/);
    const undo = () => page.evaluate(() => window.myGrooveWriter.undoCommand());
    await undo(); // the three tempo changes
    await expect.poll(() => link(page, 'Tempo')).toBe('80');
    expect(link(page, 'K')).toBe('|o-------o-------|');
    await undo(); // the kick
    expect(link(page, 'K')).toBe('|o---------------|');
  });

  test('Show legend is kept on this device', async ({ page }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.evaluate(() => window.myGrooveWriter.toggleLegend());
    await page.reload();
    await page.waitForSelector('#hi-hat0');
    expect(await page.evaluate(() => document.getElementById('showLegend').checked)).toBe(true);
  });
});

test.describe('pre-release fixes on a touch phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 852, height: 393 } });

  test('the Edit menu shows no keyboard shortcuts on a touch screen', async ({ page }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.tap('#hamburgerButton');
    await page.tap('#editAnchor');
    await expect(page.locator('#undoButton')).toBeVisible();
    await expect(page.locator('#undoButton .menuKeyHint')).toBeHidden();
  });
});

test.describe('custom measure (each beat its own subdivision)', () => {
  const q = (page) =>
    page.evaluate(() => {
      const u = new URLSearchParams(location.search);
      return {
        Div: u.get('Div'),
        SubDiv: u.get('SubDiv'),
        H: u.get('H'),
        S: u.get('S'),
      };
    });
  const shownSnares = (page) =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('#staff-container1 .snare')].filter(
          (e) => e.offsetParent !== null
        ).length
    );
  const choose = async (page, measure, beat, notesPerBeat) => {
    await page.click(`#beatLabel${measure}_${beat}`);
    await expect(page.locator('#beatChooser')).toBeVisible();
    await page.click(`#beatChooser .beatChoice[data-notes="${notesPerBeat}"]`);
  };

  test('Custom keeps the groove, puts a label over each beat, and a beat changes from its label (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#hi-hat0');
    await page.click('#sideMore');
    await page.click('#sideDivisionCustom');
    await expect(page.locator('#sideDivisionCustom')).toHaveClass(/selected/);
    await expect
      .poll(() => q(page))
      .toMatchObject({
        Div: 'Custom',
        SubDiv: '|4444|', // each measure its own pattern (Same in every measure off)
        H: '|x-x-----x-x-----x-x-----x-x-----|',
        S: '|--------O---------------O-------|',
      });
    await expect(page.locator('.beatLabel')).toHaveText(['1/16', '1/16', '1/16', '1/16']);
    expect(await shownSnares(page)).toBe(16);

    // beat 2 to quintuplets: five places, the snare on its 1 kept, the sheet music a 5
    await choose(page, 0, 1, 5);
    await expect(page.locator('#beatChooser')).toBeHidden();
    await expect
      .poll(() => q(page))
      .toMatchObject({ SubDiv: '|4544|', S: '|--------O---------------O-------|' });
    expect(await shownSnares(page)).toBe(17);
    await expect(page.locator('#beatLabel0_1')).toHaveText('Quints');
    expect(await page.inputValue('#ABCsource')).toContain('V:Hands');
    // the 8th-note hi-hat on beat 2's & has no quintuplet place: set aside, and back with 1/16 notes
    await choose(page, 0, 1, 4);
    await expect
      .poll(() => q(page))
      .toMatchObject({ SubDiv: '|4444|', H: '|x-x-----x-x-----x-x-----x-x-----|' });
    // undo goes back a beat change at a time
    await page.keyboard.press('Control+z');
    await expect.poll(() => q(page)).toMatchObject({ SubDiv: '|4544|' });
    // a regular subdivision again
    await page.click('#sideDivision16');
    await expect.poll(() => q(page)).toMatchObject({ Div: '16', SubDiv: null });
    await expect(page.locator('.beatLabel')).toHaveCount(0);
  });

  test('a second measure starts as the first, and can have other subdivisions (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#hi-hat0');
    await page.click('#sideMore');
    await page.click('#sideDivisionCustom');
    await page.click('#addMeasureButton');
    await expect.poll(async () => (await q(page)).SubDiv).toBe('|4444|4444|');
    await choose(page, 1, 1, 5); // measure 2, beat 2: quintuplets, in measure 2 only
    await expect.poll(async () => (await q(page)).SubDiv).toBe('|4444|4544|');
    await expect(page.locator('#beatLabel0_1')).toHaveText('1/16');
    await expect(page.locator('#beatLabel1_1')).toHaveText('Quints');
    // ticking Same in every measure: every measure takes the pattern of the one it is ticked in
    await page.click('#beatLabel0_0');
    await expect(page.locator('#beatChooserTitle')).toHaveText('Measure 1 · Beat 1');
    await page.click('#beatChooserSame');
    await expect.poll(async () => (await q(page)).SubDiv).toBe('4444');
  });

  test('Same in every measure: on, a beat changes in every measure; off, in its own (Mike)', async ({
    page,
  }) => {
    const empty = '|' + '-'.repeat(32) + '|' + '-'.repeat(32) + '|';
    await page.goto(
      `/index.html?TimeSig=4/4&Div=Custom&SubDiv=4536&Tempo=80&Measures=2&H=${empty}&S=${empty}&K=${empty}`
    );
    await page.waitForSelector('#beatLabel1_0');
    await choose(page, 1, 0, 8);
    await expect.poll(async () => (await q(page)).SubDiv).toBe('8536');
    await page.click('#beatLabel1_0');
    await page.click('#beatChooserSame'); // stays open
    await expect(page.locator('#beatChooser')).toBeVisible();
    await expect(page.locator('#beatChooserTitle')).toHaveText('Measure 2 · Beat 1');
    await expect.poll(async () => (await q(page)).SubDiv).toBe('|8536|8536|');
    await page.click('#beatChooser .beatChoice[data-notes="2"]');
    await expect.poll(async () => (await q(page)).SubDiv).toBe('|8536|2536|');
    // on again: every measure takes this one's pattern
    await page.click('#beatLabel1_0');
    await page.click('#beatChooserSame');
    await expect.poll(async () => (await q(page)).SubDiv).toBe('2536');
  });

  test('an old Mixed Division link still opens as one, its tile showing only then', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=48&Tempo=80&Measures=1&H=|x--x--x--x--x--x--x--x--x--x--x--x--x--x--x--x--|&S=|------------O-----------------------O-----------|&K=|o-----------------------o-----------------------|'
    );
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#sideDivision48')).toBeVisible();
    await expect(page.locator('#sideDivision48')).toHaveClass(/selected/);
    expect((await q(page)).Div).toBe('48');
    await page.click('#sideDivision16');
    await expect(page.locator('#sideDivision48')).toBeHidden();
  });
});

test.describe('custom measure on a phone held sideways', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 852, height: 393 } });

  test('Groove info offers Custom measure (not Mixed division), and its labels work by touch', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#hi-hat0');
    await openGrooveSetup(page);
    const options = await page.locator('#subdivisionSelect option').allTextContents();
    expect(options).toContain('Custom measure');
    expect(options).not.toContain('Mixed division');
    await page.selectOption('#subdivisionSelect', 'custom');
    await page.click('#grooveSetupModalDone');
    await page.tap('#beatLabel0_2');
    await page.tap('#beatChooser .beatChoice[data-notes="3"]');
    await expect
      .poll(() => page.evaluate(() => new URLSearchParams(location.search).get('SubDiv')))
      .toBe('|4434|');
  });
});

test.describe('copy and paste a beat (Ctrl+C / Ctrl+V)', () => {
  test('copies the beat of the note last clicked and pastes it on the next beats, one at a time (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
    );
    await page.waitForSelector('#hi-hat0');
    // write beat 2 (1/16 notes 4 to 7): hi-hats on 2 and &, a snare on the e, a kick on 2
    for (const id of ['#hi-hat4', '#hi-hat6', '#snare5', '#kick4']) await page.click(id);
    const q = () =>
      page.evaluate(() => {
        const u = new URLSearchParams(location.search);
        return [u.get('H'), u.get('S'), u.get('K')];
      });
    await page.keyboard.press('Control+c'); // the last note clicked was on beat 2
    await page.keyboard.press('Control+v'); // beat 3
    await page.keyboard.press('Control+v'); // beat 4
    await expect
      .poll(q)
      .toEqual(['|----x-x-x-x-x-x-|', '|-----o---o---o--|', '|----o---o---o---|']);
    await page.keyboard.press('Control+v'); // past the last beat: beat 1
    await expect
      .poll(q)
      .toEqual(['|x-x-x-x-x-x-x-x-|', '|-o---o---o---o--|', '|o---o---o---o---|']);
    await page.keyboard.press('Control+z'); // one paste, one undo
    await expect
      .poll(q)
      .toEqual(['|----x-x-x-x-x-x-|', '|-----o---o---o--|', '|----o---o---o---|']);
  });
});

// Mike: a note key writes the next note after what has been written so far, whichever way that was written
test.describe('the note keys', () => {
  const EMPTY = '|----------------|';
  const open = async (page, query) => {
    await page.goto('/index.html?TimeSig=4/4&Tempo=80&' + query);
    await page.waitForSelector('#hi-hat0');
  };
  const openEmpty = (page) => open(page, `Div=16&Measures=1&H=${EMPTY}&S=${EMPTY}&K=${EMPTY}`);
  const row = (page, key) => page.evaluate((k) => new URLSearchParams(location.search).get(k), key);
  const press = async (page, keys) => {
    for (const key of keys) await page.keyboard.press(key);
  };

  test('start on 1 and go on after the last note, whichever row it is on (Mike)', async ({
    page,
  }) => {
    await openEmpty(page);
    await press(page, ['o', 's', 'k', 'f', 'h', 'a', 'g', 'r', 'b', 'c']);
    await expect.poll(() => row(page, 'H')).toBe('|o---x--rbc------|');
    expect(await row(page, 'S')).toBe('|-o---Og---------|');
    expect(await row(page, 'K')).toBe('|--ox------------|');
  });

  test('go on after a note that was clicked, and on the spot of one taken off', async ({
    page,
  }) => {
    await openEmpty(page);
    await page.dblclick('#snare5'); // Mike's example: a snare accent on the e of 2, then O
    await press(page, ['o']);
    await expect.poll(() => row(page, 'H')).toBe('|------o---------|');
    expect(await row(page, 'S')).toBe('|-----O----------|');
    await page.click('#kick9');
    await press(page, ['h']);
    await expect.poll(() => row(page, 'H')).toBe('|------o---x-----|');
    await page.waitForTimeout(400);
    await page.click('#kick9'); // off again: the next note goes there
    await press(page, ['s']);
    await expect.poll(() => row(page, 'S')).toBe('|-----O---o------|');
    // a sticking isn't a note: writing goes on where it was
    await page.click('#bottomActionRow >> text=Stickings');
    await page.click('#sticking1');
    await press(page, ['k']);
    await expect.poll(() => row(page, 'K')).toBe('|----------o-----|');
  });

  test('go on after a note picked from its menu', async ({ page }) => {
    await openEmpty(page);
    await page.click('#snare3', { button: 'right' });
    await page.click('#snareContextMenu >> text=Ghost');
    await press(page, ['h']);
    await expect.poll(() => row(page, 'H')).toBe('|----x-----------|');
    expect(await row(page, 'S')).toBe('|---g------------|');
  });

  test('Shift skips a spot; after the last one, 1 again', async ({ page }) => {
    await openEmpty(page);
    await press(page, ['r', 'r', 'Shift+R', 'r']);
    await expect.poll(() => row(page, 'H')).toBe('|rr-r------------|');
    await press(page, Array(12).fill('Shift+S'));
    await press(page, ['h']);
    await expect.poll(() => row(page, 'H')).toBe('|xr-r------------|');
  });

  test('Undo takes the note and the place back; Redo brings both back', async ({ page }) => {
    await openEmpty(page);
    await press(page, ['h', 'Shift+H', 's', 'Control+z']);
    await expect.poll(() => row(page, 'S')).toBe(EMPTY);
    await press(page, ['k']); // where the snare was
    await expect.poll(() => row(page, 'K')).toBe('|--o-------------|');
    await press(page, ['Control+z', 'Control+y', 'a']);
    await expect.poll(() => row(page, 'S')).toBe('|---O------------|');
    expect(await row(page, 'K')).toBe('|--o-------------|');
  });

  test('a kick and a hi-hat foot keep each other on a spot', async ({ page }) => {
    await open(page, `Div=16&Measures=1&H=${EMPTY}&S=${EMPTY}&K=|xo--------------|`);
    await press(page, ['k', 'f']);
    await expect.poll(() => row(page, 'K')).toBe('|XX--------------|');
  });

  test('Ctrl with a letter writes nothing', async ({ page }) => {
    await openEmpty(page);
    await press(page, ['Control+a', 'Control+Alt+b', 'Control+k', 'Control+h', 'Escape']);
    await press(page, ['h']);
    await expect.poll(() => row(page, 'H')).toBe('|x---------------|');
    expect(await row(page, 'S')).toBe(EMPTY);
    expect(await row(page, 'K')).toBe(EMPTY);
  });

  test('hold their place in time through a new subdivision, and go on into an added measure', async ({
    page,
  }) => {
    await openEmpty(page);
    await press(page, ['h', 'h', 'h', 'h', 'h']); // to the 1/16 after beat 2
    await page.evaluate(() => window.myGrooveWriter.changeDivision(12));
    await press(page, ['s']); // the triplet after beat 2
    await expect.poll(() => row(page, 'S')).toBe('|----o-------|');
    await press(page, Array(7).fill('Shift+S')); // past the last spot
    await page.click('#addMeasureButton');
    await expect(page.locator('.staff-container')).toHaveCount(2);
    await press(page, ['a']);
    await expect.poll(() => row(page, 'S')).toBe('|----o-------|O---o-------|');
  });

  test("a custom measure: from one beat's notes to the next beat's", async ({ page }) => {
    const none = '-'.repeat(32);
    await open(page, `Div=Custom&SubDiv=3426&Measures=1&H=|${none}|&S=|${none}|&K=|${none}|`);
    await press(page, ['h', 'h', 'h', 's', 's', 's', 's', 'k', 'k', 'o', 'o']);
    await expect.poll(() => row(page, 'H')).toBe('|xxx---------------------oo------|');
    expect(await row(page, 'S')).toBe('|--------oooo--------------------|');
    expect(await row(page, 'K')).toBe('|----------------oo--------------|');
  });

  test('on a Mac, Cmd+Z undoes and Cmd+Shift+Z redoes, as Ctrl+Z and Ctrl+Y do', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
    );
    await page.waitForSelector('#hi-hat0');
    const H = () => page.evaluate(() => new URLSearchParams(location.search).get('H'));
    await page.keyboard.press('h');
    await expect.poll(H).toBe('|x---------------|');
    await page.keyboard.press('Meta+z');
    await expect.poll(H).toBe('|----------------|');
    await page.keyboard.press('Meta+Shift+z');
    await expect.poll(H).toBe('|x---------------|');
  });
});

// picks a sound for a hi-hat note from its menu
const setHat = (page, id, mode) =>
  page.evaluate(
    ([id, mode]) => {
      window.myGrooveWriter.noteRightClick({ clientX: 1, clientY: 1 }, 'hh', id);
      window.myGrooveWriter.notePopupClick('hh', mode);
    },
    [id, mode]
  );

test.describe('note clicks', () => {
  test("the hi-hat's bar is the others' size, and grows only while a hi-hat has a mark over it (Mike)", async ({
    page,
  }) => {
    const look = () =>
      page.evaluate(() => {
        const box = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return range.getBoundingClientRect();
        };
        const middle = (r) => r.top + r.height / 2;
        const bar = (row) => {
          const style = getComputedStyle(row, '::before');
          const top = row.getBoundingClientRect().top + 1 + parseFloat(style.top); // 1px: its border
          return { top, height: parseFloat(style.height), bottom: top + parseFloat(style.height) };
        };
        const hats = [...document.querySelectorAll('.hi-hat-container')].map(bar);
        const grid = document.querySelector('#musicalInput').getBoundingClientRect().top;
        return {
          hats: hats.map((h) => h.height),
          snare: bar(document.querySelector('.snare-container')).height,
          bottom: hats[0].bottom - grid,
          name: middle(box('.hh-label')) - middle(hats[0]),
          note: middle(box('#hh_cross6')) - middle(hats[0]),
          noteAt: middle(box('#hh_cross6')) - grid,
          mark: middle(box('#hh_accent0')) - hats[0].top,
        };
      });
    const set = (id, mode) => setHat(page, id, mode);
    const settled = () => page.waitForTimeout(300); // the bar's short stretch
    for (const [width, height, toms] of [
      [1366, 768, ''],
      [1366, 768, '&T1=|x---------------|----------------|'],
      [852, 393, ''],
    ]) {
      const at = `${width}x${height} ${toms}`;
      await page.setViewportSize({ width, height });
      await loadGroove(
        page,
        '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=2&H=|x-x-r-x-b-x-c-x-|x-x-x-x-x-x-x-x-|' +
          '&S=|----O-------O---|----O-------O---|&K=|o-------o-------|o-------o-------|' +
          toms
      );
      await settled();
      const plain = await look();
      expect(plain.hats, at).toEqual([plain.snare, plain.snare]); // the same size as the others
      expect(Math.abs(plain.name), at).toBeLessThan(2);
      expect(Math.abs(plain.note), at).toBeLessThan(2.5);
      for (const mark of ['accent', 'open', 'close']) {
        await set(0, mark);
        await settled();
        const grown = await look();
        expect(grown.hats[0], `${at} ${mark}`).toBeGreaterThan(plain.snare + 6);
        expect(grown.hats[1], `${at} ${mark}`).toBe(grown.hats[0]); // every measure's, side by side
        expect(grown.mark, `${at} ${mark}`).toBeGreaterThan(7); // room over the mark
        expect(Math.abs(grown.bottom - plain.bottom), `${at} ${mark}`).toBeLessThan(0.5);
        expect(Math.abs(grown.noteAt - plain.noteAt), `${at} ${mark}`).toBeLessThan(0.5); // the notes stay
        await set(0, 'normal');
        await settled();
        expect((await look()).hats, `${at} ${mark} off`).toEqual(plain.hats);
      }
      // Undo brings the mark, and the room for it, back
      await page.evaluate(() => window.myGrooveWriter.undoCommand());
      await settled();
      expect((await look()).hats[0], `${at} undo`).toBeGreaterThan(plain.snare + 6);
    }
  });

  for (const [row, note, key, accent] of [
    ['snare', '#snare4', 'S', 'O'],
    ['hi-hat', '#hi-hat4', 'H', 'X'],
  ]) {
    test(`${row}: a click is a normal stroke, another turns it off, a double click is an accent (Mike)`, async ({
      page,
    }) => {
      await page.goto(
        '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
      );
      await page.waitForSelector(note);
      const at4 = async () => new URL(page.url()).searchParams.get(key).slice(5, 6);
      await page.click(note);
      await expect.poll(at4).toBe(accent.toLowerCase());
      await page.waitForTimeout(400); // not a double click
      await page.click(note);
      await expect.poll(at4).toBe('-');
      await page.waitForTimeout(400);
      await page.dblclick(note);
      await expect.poll(at4).toBe(accent);
      await page.waitForTimeout(400);
      // one step to undo, back to no note
      await page.evaluate(() => window.myGrooveWriter.undoCommand());
      await expect.poll(at4).toBe('-');
      await page.dblclick(note);
      await expect.poll(at4).toBe(accent);
      await page.waitForTimeout(400);
      await page.click(note);
      await expect.poll(at4).toBe('-');
    });
  }

  test('a double click sounds only the accent, a click its stroke a moment later (Mike)', async ({
    page,
  }) => {
    await loadGroove(page, GROOVE.replace(/H=.*/, 'H=|----------------|&S=|----------------|'));
    await page.evaluate(() => {
      window.__sounds = [];
      window.MIDI.WebAudio = window.MIDI.WebAudio || {};
      window.MIDI.WebAudio.noteOn = (channel, note) => window.__sounds.push(note);
    });
    const sounds = () => page.evaluate(() => window.__sounds.splice(0));
    for (const [note, normal, accent] of [
      ['#snare', 38, 22],
      ['#hi-hat', 42, 108],
    ]) {
      await page.dblclick(note + '2');
      await page.waitForTimeout(600);
      expect(await sounds()).toEqual([accent]);
      await page.click(note + '6');
      await page.waitForTimeout(600);
      expect(await sounds()).toEqual([normal]);
    }
    await page.click('#kick2'); // no accent to wait for: at once
    expect(await sounds()).toEqual([35]);
  });
});

test.describe('Clear', () => {
  const GROOVE = '&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|';
  const TEXT = '&Title=Trading%20Fills&Author=Mike&Comments=Test%20Groove&Exercise=3';
  const param = (page, key) => new URL(page.url()).searchParams.get(key) || '';
  const NO_NOTES = '|' + '-'.repeat(16) + '|';

  test('asks whether the text goes too; Clear notes keeps it (Mike)', async ({ page }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16' + TEXT + GROOVE);
    const menu = page.locator('#clearContextMenu');
    await page.click('#bottomClear');
    await expect(menu).toBeVisible();
    expect(param(page, 'S')).toBe('|----O-------O---|'); // nothing cleared yet
    await page.click('#bottomClear'); // again: closed
    await expect(menu).toBeHidden();

    await page.click('#bottomClear');
    await menu.getByText('Clear notes', { exact: true }).click();
    await expect(menu).toBeHidden();
    await expect.poll(() => param(page, 'S')).toBe(NO_NOTES);
    for (const [key, text] of [
      ['Title', 'Trading Fills'],
      ['Author', 'Mike'],
      ['Comments', 'Test Groove'],
      ['Exercise', '3'],
    ])
      expect(param(page, key)).toBe(text);
    await expect(page.locator('#svgTarget')).toContainText('Trading Fills');

    await page.click('#bottomClear'); // the text is still there to ask about
    await menu.getByText('Clear notes & text').click();
    await expect.poll(() => param(page, 'Title')).toBe('');
    await expect(page.locator('#svgTarget')).not.toContainText('Trading Fills');
  });

  test('a choice made the moment the menu opens closes it too', async ({ page }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16' + TEXT + GROOVE);
    await page.evaluate(() => {
      document.getElementById('bottomClear').click();
      /** @type {HTMLElement} */ (document.querySelector('#clearContextMenu li')).click();
    });
    await expect(page.locator('#clearContextMenu')).toBeHidden({ timeout: 1000 });
    expect(param(page, 'S')).toBe(NO_NOTES);
    // a menu's item that opens a submenu still leaves both up
    await page.evaluate(() => {
      document.getElementById('metronomeOptionsAnchor').click();
      document.getElementById('metronomeOptionsContextMenuGapClick').click();
    });
    await page.waitForTimeout(200);
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeVisible();
    await expect(page.locator('#metronomeOptionsGapClickContextMenu')).toBeVisible();
  });

  test('with no text, clears the notes at once', async ({ page }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16' + GROOVE);
    await page.click('#bottomClear');
    await expect.poll(() => param(page, 'S')).toBe(NO_NOTES);
    await expect(page.locator('#clearContextMenu')).toBeHidden();
  });

  test("its menu, and Download's, fit their words and stay on screen, above the button", async ({
    page,
  }) => {
    for (const [width, height] of [
      [1366, 768],
      [852, 393],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await loadGroove(page, '/index.html?TimeSig=4/4&Div=16' + TEXT + GROOVE);
      for (const [buttonId, menuId] of [
        ['#bottomDownload', '#downloadContextMenu'],
        ['#bottomClear', '#clearContextMenu'],
      ]) {
        await page.click(buttonId);
        const menu = await page.locator(menuId).boundingBox();
        const button = await page.locator(buttonId).boundingBox();
        const words = await page.evaluate(
          (id) =>
            Math.max(
              ...[...document.querySelectorAll(id + ' li')].map((li) => {
                const range = document.createRange();
                range.selectNodeContents(li);
                return range.getBoundingClientRect().width;
              })
            ),
          menuId
        );
        expect(menu.width - words, `${menuId} at ${width}px`).toBeLessThan(50); // its padding, no more
        expect(menu.x).toBeGreaterThanOrEqual(0);
        expect(menu.x + menu.width).toBeLessThanOrEqual(width);
        expect(menu.y + menu.height).toBeLessThanOrEqual(button.y);
      }
    }
  });

  test('Clear notes & text clears the notes and the title, author, comment and exercise number; Undo brings them back', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Title=Trading%20Fills&Author=Mike&Comments=Test%20Groove&Exercise=3' +
        '&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    const fields = () =>
      page.evaluate(() =>
        ['tuneTitle', 'tuneAuthor', 'tuneComments', 'tuneExercise'].map(
          (id) => /** @type {HTMLInputElement} */ (document.getElementById(id)).value
        )
      );
    const svgText = () => page.locator('#svgTarget').innerText();
    expect(await fields()).toEqual(['Trading Fills', 'Mike', 'Test Groove', '3']);
    await expect(page.locator('#svgTarget')).toContainText('Trading Fills');

    await page.evaluate(() => window.myGrooveWriter.clearNotesAndText());
    expect(await fields()).toEqual(['', '', '', '']);
    const params = new URL(page.url()).searchParams;
    for (const key of ['Title', 'Author', 'Comments', 'Exercise'])
      expect(params.get(key) || '').toBe('');
    expect(params.get('S')).toBe('|' + '-'.repeat(16) + '|');
    expect(await svgText()).not.toContain('Trading Fills');
    expect(await svgText()).not.toContain('Test Groove');

    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    expect(await fields()).toEqual(['Trading Fills', 'Mike', 'Test Groove', '3']);
    expect(new URL(page.url()).searchParams.get('S')).toBe('|----O-------O---|');
  });
});

test.describe('two measures on one line', () => {
  // every subdivision keeps a 2-bar groove on one line of sheet music (Mike's choice: 32nds, septuplets and
  // Mixed Division used to give each measure its own line)
  // hats on every place (Mixed Division: every other place, as in a real exercise; all 96 can't share a line)
  for (const [division, hat] of [
    ['16', 'x'.repeat(16)],
    ['32', 'x'.repeat(32)],
    ['28', 'x'.repeat(28)],
    ['48', 'x-'.repeat(24)],
  ]) {
    test(`Div=${division}`, async ({ page }) => {
      const bar = (c) =>
        '|' +
        (c === 'x' ? hat : c.repeat(hat.length)) +
        '|' +
        (c === 'x' ? hat : c.repeat(hat.length)) +
        '|';
      await page.goto(
        `/index.html?TimeSig=4/4&Div=${division}&Measures=2&H=${bar('x')}&S=${bar('-')}&K=${bar('-')}`
      );
      const rows = await page.evaluate(() => {
        const tops = new Set();
        document.querySelectorAll('#svgTarget svg path.stroke').forEach((e) => {
          if (/h\d{3}/.test(e.getAttribute('d')))
            tops.add(Math.round(e.getBoundingClientRect().top));
        });
        return tops.size;
      });
      expect(rows).toBe(1);
    });
  }
});

test.describe('info pages', () => {
  for (const [file, heading, sections] of [
    ['/gscribe_about.html', 'About GrooveScribe', 6],
    ['/gscribe_help.html', 'GrooveScribe Help', 12],
  ]) {
    test(`${file} renders in the app style without errors`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(file);
      await expect(page.locator('h1')).toHaveText(heading);
      await expect(page.locator('main section')).toHaveCount(sections);
      // the shared stylesheet is applied: the app's own near-black page (--ml-bg) and Montserrat
      const look = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--ml-bg)';
        document.body.appendChild(probe);
        const appBg = getComputedStyle(probe).color;
        probe.remove();
        const body = getComputedStyle(document.body);
        return { bg: body.backgroundColor, appBg, font: body.fontFamily };
      });
      expect(look.bg).toBe(look.appBg);
      expect(look.font).toContain('Montserrat');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
      expect(errors).toEqual([]);
    });
  }

  for (const file of ['/gscribe_help.html', '/gscribe_about.html']) {
    test(`${file}: "Open GrooveScribe" opens a fully styled editor`, async ({ page }) => {
      const missing = [];
      page.on('response', (r) => {
        if (r.url().includes('/css/') && r.status() >= 400) missing.push(r.url());
      });
      await page.goto(file);
      await page.click('a.open');
      await page.waitForSelector('#svgTarget svg');
      expect(missing, 'stylesheets that failed to load').toEqual([]);
      // the top bar, the player bar and the play button all come from the stylesheets
      // (modern.css over editor/player/nav.css; colours from theme.css)
      const styles = await page.evaluate(() => ({
        header: getComputedStyle(document.getElementById('TopNav')).backgroundColor,
        play: getComputedStyle(document.querySelector('.midiPlayImage')).backgroundColor,
        bpm: getComputedStyle(document.querySelector('.tempoRow')).display,
      }));
      expect(styles.header).toBe(PAGE_INK);
      expect(styles.play).toBe(GO_GREEN);
      expect(styles.bpm).toBe('flex');
    });
  }

  test('every help contents link points at a section on the page', async ({ page }) => {
    await page.goto('/gscribe_help.html');
    const hrefs = await page.$$eval('.toc a', (links) => links.map((a) => a.getAttribute('href')));
    expect(hrefs).toHaveLength(12);
    for (const href of hrefs) {
      await expect(page.locator(href), href).toHaveCount(1);
    }
  });

  test('the About "Built with" list matches what the app loads', async ({ page }) => {
    await page.goto('/gscribe_about.html');
    const text = await page.locator('main').innerText();
    for (const name of ['abc2svg', 'jsmidgen', 'MIDI.js', 'unmute', 'Capacitor', 'Font Awesome']) {
      expect(text).toContain(name);
    }
    expect(text).not.toContain('Firebase');
  });

  test('the menu opens the Help page', async ({ page, context }) => {
    await openMenu(page);
    const [popup] = await Promise.all([context.waitForEvent('page'), page.click('#helpAnchor')]);
    await popup.waitForLoadState();
    expect(popup.url()).toContain('gscribe_help.html');
  });
});

test.describe('native app screen rotation', () => {
  // the row holds both labels; only one is visible
  const rowLabel = (page) =>
    page.evaluate(() => document.getElementById('screenRotationButton').innerText.trim());

  test('the rotation row is hidden on the web', async ({ page }) => {
    await openGroup(page, 'displayAnchor');
    await expect(page.locator('#screenRotationButton')).toBeHidden();
  });

  test.describe('inside a native app', () => {
    // Capacitor's bridge is injected into the WebView by the native app; stand in for it
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        const calls = (window.__orientationCalls = []);
        window.Capacitor = {
          isNativePlatform: () => true,
          registerPlugin: () => ({
            lock: (options) => calls.push(['lock', options.orientation]),
            unlock: () => calls.push(['unlock']),
          }),
        };
      });
      await page.reload();
      await page.waitForSelector('#svgTarget svg');
    });

    test('starts locked to landscape and offers to allow rotation', async ({ page }) => {
      expect(await page.evaluate(() => window.__orientationCalls)).toEqual([['lock', 'landscape']]);
      await openGroup(page, 'displayAnchor');
      await expect(page.locator('#screenRotationButton')).toBeVisible();
      expect(await rowLabel(page)).toBe('Allow rotation');
    });

    test('Allow rotation unlocks, and the row then offers to lock again', async ({ page }) => {
      await chooseFromGroup(page, 'displayAnchor', 'screenRotationButton');
      expect((await page.evaluate(() => window.__orientationCalls)).at(-1)).toEqual(['unlock']);

      await openGroup(page, 'displayAnchor');
      expect(await rowLabel(page)).toBe('Lock to landscape');
      await page.click('#screenRotationButton');
      expect((await page.evaluate(() => window.__orientationCalls)).at(-1)).toEqual([
        'lock',
        'landscape',
      ]);
    });

    test('the choice is remembered on the next launch', async ({ page }) => {
      await chooseFromGroup(page, 'displayAnchor', 'screenRotationButton');
      await page.reload();
      await page.waitForSelector('#svgTarget svg');
      expect(await page.evaluate(() => window.__orientationCalls)).toEqual([['unlock']]);
    });
  });
});

test.describe('bottom action row', () => {
  test('Toms and Stickings toggle the rows and light up while on', async ({ page }) => {
    const tomsShown = () =>
      page.evaluate(() => getComputedStyle(document.getElementById('tom1-container')).visibility);
    expect(await tomsShown()).toBe('hidden');
    await page.click('#bottomToms');
    expect(await tomsShown()).toBe('visible');
    await expect(page.locator('#bottomToms')).toHaveClass(/\browShown\b/);
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.getElementById('bottomToms')).color)
      )
      .toBe(ACCENT_BLUE_LIGHT);

    await page.click('#bottomStickings');
    await expect(page.locator('.stickings-container').first()).toBeVisible();
    await page.click('#bottomStickings');
    await expect(page.locator('.stickings-container').first()).toBeHidden();
  });

  test('Download opens the four download choices, and a click elsewhere closes them', async ({
    page,
  }) => {
    await page.click('#bottomDownload');
    const menu = page.locator('#downloadContextMenu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('li')).toHaveText([
      'Download SVG',
      'Download PNG (black)',
      'Download PNG (white)',
      'Download MIDI file',
    ]);
    await page.waitForTimeout(150); // the click-away handler is armed after 100ms
    await page.mouse.click(5, 300);
    await expect(menu).toBeHidden();
  });

  test('the PNGs are all black or all white, on a see-through background', async ({ page }) => {
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Title=Overlay&Author=Sam%20Drummer&Comments=Slowly&Tempo=80&Measures=1' +
        '&H=|x-X-r-c-x-o-x-x-|&S=|--g-O--gb-f-O-x-|&K=|o--o--o-x-o-----|&Stickings=|RLRRLRLLK-------|'
    );
    for (const [choice, name, ink] of [
      ['Download PNG (black)', 'Overlay.png', 0],
      ['Download PNG (white)', 'Overlay (white).png', 255],
    ]) {
      await page.click('#bottomDownload');
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.click(`#downloadContextMenu li:text-is("${choice}")`),
      ]);
      expect(file.suggestedFilename()).toBe(name);
      const png = readFileSync(await file.path()).toString('base64');
      const dots = await page.evaluate(
        async ([png, ink]) => {
          const picture = new Image();
          picture.src = 'data:image/png;base64,' + png;
          await picture.decode();
          const canvas = document.createElement('canvas');
          canvas.width = picture.naturalWidth;
          canvas.height = picture.naturalHeight;
          const pen = canvas.getContext('2d');
          pen.drawImage(picture, 0, 0);
          const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
          const count = { clear: 0, inked: 0, other: 0 };
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] === 0) count.clear++;
            else if (data[i + 3] < 255)
              continue; // a soft edge
            else if ([0, 1, 2].every((c) => data[i + c] === ink)) count.inked++;
            else count.other++;
          }
          return { ...count, all: data.length / 4 };
        },
        [png, ink]
      );
      expect(dots.other, choice).toBe(0);
      expect(dots.inked, choice).toBeGreaterThan(10000);
      expect(dots.clear / dots.all, choice).toBeGreaterThan(0.8);
    }
  });

  test('Share opens the share box', async ({ page }) => {
    await page.click('#bottomShare');
    await expect(page.locator('#fullURLPopup')).toBeVisible();
  });

  test('the Share button is white like the rest of the row', async ({ page }) => {
    const color = (id) => page.locator(id).evaluate((el) => getComputedStyle(el).color);
    expect(await color('#bottomShare')).toBe(await color('#bottomPrint'));
  });

  test('the share box is a dialog like Groove Setup: centred, Copy, then close (x) or the backdrop', async ({
    page,
  }) => {
    await page.click('#bottomShare');
    const dialog = page.locator('#fullURLPopup');
    await expect(dialog).toHaveClass(/open/);
    const card = await page.locator('#fullURLPopupCard').boundingBox();
    const viewport = page.viewportSize();
    expect(Math.abs(card.x + card.width / 2 - viewport.width / 2)).toBeLessThan(2);
    expect(Math.abs(card.y + card.height / 2 - viewport.height / 2)).toBeLessThan(2);
    expect(await page.inputValue('#fullURLPopupTextField')).toContain('TimeSig=4/4');

    await page.click('#fullURLPopupCopyButton');
    await expect(page.locator('#fullURLPopupCopyLabel')).toHaveText('Copied');
    await expect(dialog).toHaveClass(/open/); // Copy keeps it open
    await page.click('#embedCodeCheckbox');
    expect(await page.inputValue('#fullURLPopupTextField')).toMatch(/^<iframe /);

    // no Share button (its Facebook / Reddit / Email list): Copy covers sharing
    await expect(page.locator('#fullURLPopup share-button')).toHaveCount(0);

    await page.click('#fullURLPopupCloseButton');
    await expect(dialog).toBeHidden();
    await page.click('#bottomShare');
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5); // the backdrop
    await expect(dialog).toBeHidden();
  });

  test('Clear empties the grid', async ({ page }) => {
    // kick notes that are on are painted the grid's "on" colour (js/constants.js)
    const kicksOn = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('[id^="kick_circle"]')].filter(
            (el) => el.style.backgroundColor === 'rgb(61, 155, 255)'
          ).length
      );
    expect(await kicksOn()).toBeGreaterThan(0);
    await page.click('#bottomClear');
    expect(await kicksOn()).toBe(0);
  });

  test('Clear and Toms are edit-only; the rest stay in view mode', async ({ page }) => {
    await toggleViewMode(page);
    await expect(page.locator('#bottomClear')).toBeHidden();
    await expect(page.locator('#bottomToms')).toBeHidden();
    await expect(page.locator('#bottomShare')).toBeVisible();
    await expect(page.locator('#bottomPrint')).toBeVisible();
  });
});

// 1/8 and 1/16 are always in the sidebar; the other subdivisions are behind "More" (js/sidebarNav.js)
async function clickSideDivision(page, division, options) {
  const tile = page.locator('#sideDivision' + division);
  if (!(await tile.isVisible())) await page.click('#sideMore');
  await tile.click(options);
}

test.describe('time signature + subdivision sidebar', () => {
  const selected = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('#divisionSidebar .sideDivision.selected')].map((b) => b.id)
    );

  test('shows the current subdivision and switches it in one click', async ({ page }) => {
    await expect(page.locator('#divisionSidebar')).toBeVisible();
    expect(await selected(page)).toEqual(['sideDivision16']);
    await page.click('#sideDivision8');
    await expect(page.locator('#subdivision_8ths')).toHaveClass(/buttonSelected/);
    await expect.poll(() => selected(page)).toEqual(['sideDivision8']);
  });

  test('the time signature tile shows the current one and opens Groove Setup', async ({ page }) => {
    await expect(page.locator('#sideTimeSigValue')).toHaveText('4/4');
    await page.click('#sideTimeSig');
    await expect(page.locator('#grooveSetupModal')).toHaveClass(/open/);
    await page.selectOption('#timeSigPopupTimeSigTop', '6');
    await page.selectOption('#timeSigPopupTimeSigBottom', '8');
    await page.click('#grooveSetupModalDone');
    await expect(page.locator('#sideTimeSigValue')).toHaveText('6/8');
  });

  test('subdivisions that do not fit the time signature are greyed out and ignore clicks', async ({
    page,
  }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      d.dismiss();
    });
    await loadGroove(
      page,
      grooveUrl('?TimeSig=6/8&Div=8&Measures=1&H=|xxxxxx|&S=|------|&K=|o-----|')
    );
    for (const id of ['sideDivision12', 'sideDivision24', 'sideDivision48', 'sideDivision20']) {
      await expect(page.locator('#' + id)).toHaveClass(/disabled/);
    }
    // force: Playwright won't click an aria-disabled button by itself; a user still can
    await clickSideDivision(page, 12, { force: true });
    expect(await selected(page)).toEqual(['sideDivision8']);
    expect(dialogs).toEqual([]);
  });

  test('hidden in view mode and on narrow screens, where the content moves back left', async ({
    page,
  }) => {
    const contentLeft = () =>
      page.evaluate(() => document.getElementById('RightHandContent').getBoundingClientRect().left);
    expect(await contentLeft()).toBeGreaterThan(0);
    await toggleViewMode(page);
    await expect(page.locator('#divisionSidebar')).toBeHidden();
    expect(await contentLeft()).toBe(0);
    await toggleViewMode(page);
    await page.setViewportSize({ width: 800, height: 600 });
    await expect(page.locator('#divisionSidebar')).toBeHidden();
    expect(await contentLeft()).toBe(0);
  });

  test('hidden on a phone held sideways (wide but short), shown again on a laptop', async ({
    page,
  }) => {
    const contentLeft = () =>
      page.evaluate(() => document.getElementById('RightHandContent').getBoundingClientRect().left);
    await page.setViewportSize({ width: 956, height: 440 }); // iPhone 16 Pro Max, landscape
    await expect(page.locator('#divisionSidebar')).toBeHidden();
    expect(await contentLeft()).toBe(0);
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.locator('#divisionSidebar')).toBeVisible();
    expect(await contentLeft()).toBeGreaterThan(0);
  });

  test('slim (each choice its fraction over a small label) at every width it shows', async ({
    page,
  }) => {
    const layout = () =>
      page.evaluate(() => ({
        width: document.getElementById('divisionSidebar').offsetWidth,
        contentLeft: document.getElementById('RightHandContent').getBoundingClientRect().left,
        stacked: getComputedStyle(document.getElementById('sideDivision16')).flexDirection,
      }));
    for (const width of [1000, 1168, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await layout(), `at ${width}px wide`).toEqual({
        width: 96,
        contentLeft: 96,
        stacked: 'column',
      });
    }
  });
});

test.describe('maximum width', () => {
  const rightEdges = (page) =>
    page.evaluate(() =>
      ['TopNav', 'midiPlayer', 'RightHandContent'].map((id) =>
        Math.round(document.getElementById(id).getBoundingClientRect().right)
      )
    );

  test('on a screen wider than 1820px the app stops at 1820px', async ({ page }) => {
    await page.setViewportSize({ width: 2400, height: 900 });
    await expect.poll(() => rightEdges(page)).toEqual([1820, 1820, 1820]);
    // the hamburger menu still opens under its button
    await page.click('#hamburgerButton');
    const [menuRight, buttonRight] = await page.evaluate(() =>
      ['hamburgerMenu', 'hamburgerButton'].map((id) =>
        Math.round(document.getElementById(id).getBoundingClientRect().right)
      )
    );
    expect(buttonRight).toBeLessThanOrEqual(1820);
    expect(Math.abs(menuRight - buttonRight)).toBeLessThan(40);
  });

  test('narrower screens still use their full width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(() => rightEdges(page)).toEqual([1440, 1440, 1440]);
  });
});

// the subdivision the editor is on, and its notes per measure
const currentDivision = (page) =>
  page.evaluate(() => {
    const gd = window.myGrooveWriter.grooveDataFromClickableUI();
    return { div: gd.timeDivision, notes: gd.notesPerMeasure };
  });

test.describe('quintuplets', () => {
  test('the sidebar Quints button switches to five notes a beat', async ({ page }) => {
    await clickSideDivision(page, 20);
    await expect.poll(() => currentDivision(page)).toEqual({ div: 20, notes: 20 });
    await expect(page.locator('#sideDivision20')).toHaveClass(/selected/);
    // a new grid starts blank; a note off the beat shows its group as a quintuplet, and swing is off
    await page.click('#hi-hat1');
    await expect(page.locator('#ABCsource')).toHaveValue(/\(5:4:5/);
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('N/A');
    expect(new URL(page.url()).searchParams.get('Div')).toBe('20');
  });

  test('Groove Info offers 1/16 quintuplets right after 1/16 notes', async ({ page }) => {
    const options = await page.locator('#subdivisionSelect option').allTextContents();
    expect(options.indexOf('1/16 quintuplets')).toBe(options.indexOf('1/16 notes') + 1);
    await page.setViewportSize({ width: 852, height: 393 }); // a phone: no sidebar, so the dialog has them
    await page.click('#hamburgerButton');
    await page.click('#grooveSetupItem');
    await page.selectOption('#subdivisionSelect', '20');
    await page.click('#grooveSetupModalDone');
    await expect.poll(() => currentDivision(page)).toEqual({ div: 20, notes: 20 });
  });

  test('permutations explain that they are off with quintuplets', async ({ page }) => {
    await clickSideDivision(page, 20);
    await expect(page.locator('#permutationAnchor')).not.toHaveClass(/enabled/);
    await openGroup(page, 'permutationAnchor');
    await expect(page.locator('#permutationDisabledContextMenu')).toContainText('quintuplets');
  });
});

test.describe('septuplets', () => {
  test('the sidebar Septs button switches to seven notes a beat', async ({ page }) => {
    await clickSideDivision(page, 28);
    await expect.poll(() => currentDivision(page)).toEqual({ div: 28, notes: 28 });
    await expect(page.locator('#sideDivision28')).toHaveClass(/selected/);
    await page.click('#hi-hat1');
    await expect(page.locator('#ABCsource')).toHaveValue(/\(7:4:7/);
    await expect(page.locator('[id^="swingOutput"]')).toHaveText('N/A');
    expect(new URL(page.url()).searchParams.get('Div')).toBe('28');
  });

  test('the sidebar puts 1/8, 1/8 triplets, 1/16 and 1/16 triplets first, and Groove Setup lists septuplets after 1/16 triplets', async ({
    page,
  }) => {
    const sidebar = await page
      .locator('.sideDivision')
      .evaluateAll((buttons) => buttons.map((b) => b.dataset.division));
    // Custom took Mixed Division's place (its tile, 48, shows only while an old link's groove uses it)
    expect(sidebar).toEqual(['8', '12', '16', '24', '20', '28', '32', 'custom', '48']);
    const options = await page.locator('#subdivisionSelect option').allTextContents();
    expect(options.indexOf('1/16 septuplets')).toBe(options.indexOf('1/16 triplets') + 1);
    expect(options.indexOf('1/32 notes')).toBe(options.indexOf('1/16 septuplets') + 1);
  });

  test('septuplets are x/4 only, and permutations say they are off', async ({ page }) => {
    await clickSideDivision(page, 28);
    await openGroup(page, 'permutationAnchor');
    await expect(page.locator('#permutationDisabledContextMenu')).toContainText('septuplets');
    expect(
      await page.evaluate(() => window.myGrooveWriter.divisionFitsTimeSignature(28, 6, 8))
    ).toBe(false);
    expect(
      await page.evaluate(() => window.myGrooveWriter.divisionFitsTimeSignature(28, 3, 4))
    ).toBe(true);
  });
});

test.describe('drum kit', () => {
  // the start of the snare sample the player currently has for each kit (from the soundfont files)
  const snareSample = (page) =>
    page.evaluate(() => window.MIDI.Soundfont.gunshot.D2.split(',')[1].slice(0, 40));
  const kitSample = (page, kit) =>
    page.evaluate(async (kit) => {
      const file = kit === 'standard' ? 'gunshot-ogg.js' : 'kits/' + kit + '-ogg.js';
      const text = await (await fetch('soundfont/' + file)).text();
      return text.match(/"D2"\s*:\s*"data:audio\/ogg;base64,(.{40})/)[1];
    }, kit);
  const startPlayer = async (page) => {
    await pressPlay(page);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(window.MIDI && window.MIDI.Soundfont && window.MIDI.Soundfont.gunshot)
        )
      )
      .toBe(true);
    await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.stopMIDI_playback());
  };

  test('the buttons switch the kit, the sounds, and the link', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect(page.locator('#drumKit_standard')).toHaveClass(/buttonSelected/);
    await startPlayer(page);
    for (const kit of ['jazz', 'rock', 'pad', 'standard']) {
      await page.click('#drumKit_' + kit);
      await expect(page.locator('#drumKit_' + kit)).toHaveClass(/buttonSelected/);
      await expect(page.locator('#drumKitMenu_' + kit)).toHaveClass(/menuChecked/);
      expect(new URL(page.url()).searchParams.get('Kit')).toBe(kit === 'standard' ? null : kit);
      const expected = await kitSample(page, kit);
      await expect.poll(() => snareSample(page)).toBe(expected);
    }
  });

  test('a link with &Kit=rock opens with the Rock kit', async ({ page }) => {
    await loadGroove(page, grooveUrl(GROOVE + '&Kit=rock'));
    await expect(page.locator('#drumKit_rock')).toHaveClass(/buttonSelected/);
    await startPlayer(page);
    const expected = await kitSample(page, 'rock');
    await expect.poll(() => snareSample(page)).toBe(expected);
    expect(new URL(page.url()).searchParams.get('Kit')).toBe('rock');
  });

  test('the Pad kit: pad sounds for the snare, the Standard kit for everything else', async ({
    page,
  }) => {
    await startPlayer(page);
    for (const kit of ['pad']) {
      await page.click('#drumKit_pad');
      await expect.poll(() => snareSample(page)).toBe(await kitSample(page, kit));
      const notes = await page.evaluate(async (kit) => {
        const read = async (file) => {
          const text = await (await fetch('soundfont/' + file)).text();
          const out = {};
          for (const m of text.matchAll(/"([A-G]b?\d)"\s*:\s*"([^"]*)"/g)) out[m[1]] = m[2];
          return out;
        };
        const pad = await read('kits/' + kit + '-ogg.js');
        const standard = await read('gunshot-ogg.js');
        const snare = ['A0', 'Bb0', 'Db2', 'D2', 'Ab7', 'B7']; // ghost, accent, cross, normal, buzz, flam
        return {
          snareReplaced: snare.filter((n) => pad[n] !== standard[n]),
          crossStickOfItsOwn: pad.Db2 !== pad.D2, // the pad's own cross stick, not the normal hit
          othersChanged: Object.keys(standard).filter(
            (n) => !snare.includes(n) && pad[n] !== standard[n]
          ),
        };
      }, kit);
      expect(notes.snareReplaced).toEqual(['A0', 'Bb0', 'Db2', 'D2', 'Ab7', 'B7']);
      expect(notes.crossStickOfItsOwn).toBe(true);
      expect(notes.othersChanged).toEqual([]);
      expect(new URL(page.url()).searchParams.get('Kit')).toBe(kit);
    }
  });

  test('with the Pad kit the snare menu still has Cross Stick (the pad has one too)', async ({
    page,
  }) => {
    const items = async () => {
      await page.click('#snare3', { button: 'right' });
      const shown = await page.locator('#snareContextMenu li:visible').allTextContents();
      await page.evaluate(() =>
        window.myGrooveWriter.myGrooveUtils.hideContextMenu(
          document.getElementById('snareContextMenu')
        )
      );
      return shown;
    };
    expect(await items()).toContain('Cross Stick');
    await page.click('#drumKit_pad');
    const withPad = await items();
    expect(withPad).toContain('Cross Stick');
    expect(withPad).toContain('Flam');
    await page.click('#drumKit_standard');
    expect(await items()).toContain('Cross Stick');
  });

  test('with a Pad kit the snare row and its menus say Pad', async ({ page }) => {
    const label = page.locator('.snare-label').first();
    await expect(label).toHaveText('Snare');
    await page.click('#drumKit_pad');
    await expect(label).toHaveText('Pad');
    await expect(page.locator('#snareContextMenu li').nth(1)).toHaveText('Pad Normal');
    await expect(page.locator('#snareContextMenu li').nth(2)).toHaveText('Pad Accent');
    await expect(page.locator('#mute_snare_menu_item')).toHaveText('Mute'); // the row's own name is left out
    // a new measure keeps the name
    await page.click('#addMeasureButton');
    await expect(page.locator('.snare-label')).toHaveText(['Pad', 'Pad']);
    await page.click('#drumKit_rock');
    await expect(page.locator('.snare-label')).toHaveText(['Snare', 'Snare']);
    await expect(page.locator('#snareContextMenu li').nth(1)).toHaveText('Snare Normal');
  });

  test('the new sounds decode in the player (no fallback to the old kit)', async ({ page }) => {
    await startPlayer(page);
    await page.click('#drumKit_jazz');
    const expected = await kitSample(page, 'jazz');
    await expect.poll(() => snareSample(page)).toBe(expected);
    const decoded = await page.evaluate(
      () => new Promise((resolve) => window.MIDI.WebAudio.reloadInstrument('gunshot', resolve))
    );
    expect(decoded).toBe(true);
  });

  test('on narrower screens the kit is chosen in the Drum kit menu', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(page.locator('#drumKitContainer')).toBeHidden();
    await openGroup(page, 'drumKitAnchor');
    await page.click('#drumKitMenu_jazz');
    await expect(page.locator('#drumKitMenu_jazz')).toHaveClass(/menuChecked/);
    expect(new URL(page.url()).searchParams.get('Kit')).toBe('jazz');
  });

  test('the top bar never overlaps, with the kit buttons, at any width', async ({ page }) => {
    for (const width of [1820, 1600, 1440, 1280, 1240, 1239, 1150, 1149, 952, 901]) {
      await page.setViewportSize({ width, height: 700 });
      const gap = await page.evaluate(() => {
        const r = (id) => document.getElementById(id).getBoundingClientRect();
        const kitShown = r('drumKitContainer').width > 0;
        const lastRight = kitShown ? r('kitPill').right : r('countScreenButton').right;
        return r('hamburgerButton').left - lastRight;
      });
      expect(gap, `at ${width}px wide`).toBeGreaterThan(0);
    }
  });
});

test.describe('the starter groove, and links without notes', () => {
  const notes = (page) => {
    const params = new URL(page.url()).searchParams;
    return ['H', 'S', 'K'].map((voice) => params.get(voice));
  };
  const STARTER = ['|x-x-x-x-x-x-x-x-|', '|----O-------O---|', '|o-------o-------|'];
  const blank = (n) => {
    const empty = '|' + '-'.repeat(n) + '|';
    return [empty, empty, empty];
  };
  const openEditor = async (page, query = '') => {
    await page.goto('/index.html' + query);
    await page.waitForSelector('#svgTarget svg');
  };

  test('the editor opened without a groove starts on the starter groove', async ({ page }) => {
    await openEditor(page);
    expect(new URL(page.url()).searchParams.get('Div')).toBe('16');
    expect(notes(page)).toEqual(STARTER);
  });

  test('other links without notes start blank', async ({ page }) => {
    await openEditor(page, '?TimeSig=3/4&Div=8');
    expect(notes(page)).toEqual(blank(6));
  });

  test('the starter groove carries over to other subdivisions, and 1/16 notes bring it all back', async ({
    page,
  }) => {
    await openEditor(page);
    await clickSideDivision(page, 12); // the beats
    expect(notes(page)).toEqual(['|x--x--x--x--|', '|---O-----O--|', '|o-----o-----|']);
    await page.click('#sideDivision8');
    expect(notes(page)).toEqual(['|xxxxxxxx|', '|--O---O-|', '|o---o---|']);
    await page.click('#sideDivision16');
    expect(notes(page)).toEqual(STARTER);
  });

  test('once a note changes, the groove carries over as usual', async ({ page }) => {
    await openEditor(page);
    await page.click('#snare6'); // add a snare on the "&" of 2 (a normal stroke)
    await page.click('#sideDivision8');
    expect(notes(page)).toEqual(['|xxxxxxxx|', '|--Oo--O-|', '|o---o---|']);
    await clickSideDivision(page, 12); // the beats
    expect(notes(page)).toEqual(['|x--x--x--x--|', '|---O-----O--|', '|o-----o-----|']);
  });

  test('a note written on another subdivision joins the starter groove', async ({ page }) => {
    await openEditor(page);
    await clickSideDivision(page, 12);
    await page.click('#kick3'); // a kick on beat 2 in 8th triplets
    await page.click('#sideDivision16');
    expect(notes(page)).toEqual([STARTER[0], STARTER[1], '|o---o---o-------|']);
  });

  test('clearing the starter groove is a change: it does not come back', async ({ page }) => {
    await openEditor(page);
    await page.evaluate(() => window.myGrooveWriter.clearNotesAndText());
    await clickSideDivision(page, 12);
    await page.click('#sideDivision16');
    expect(notes(page)).toEqual(blank(16));
  });

  test('switching subdivision keeps every note on a place the new one also has', async ({
    page,
  }) => {
    const groove =
      '?TimeSig=4/4&Div=16&Measures=1' +
      '&H=|X-x-X-x-X-x-X-xx|&S=|----O-------O-g-|&K=|o-----o-o-------|';
    for (const [division, expected] of [
      // 8th notes: the same family, converted as before
      ['8', ['|XxXxXxXx|', '|--O---Og|', '|o--oo---|']],
      // 8th triplets, quintuplets, septuplets: the notes on the beats
      ['12', ['|X--X--X--X--|', '|---O-----O--|', '|o-----o-----|']],
      ['20', ['|X----X----X----X----|', '|-----O---------O----|', '|o---------o---------|']],
      [
        '28',
        [
          '|X------X------X------X------|',
          '|-------O-------------O------|',
          '|o-------------o-------------|',
        ],
      ],
      // 16th triplets: the notes on the 8th notes
      [
        '24',
        ['|X--x--X--x--X--x--X--x--|', '|------O-----------O--g--|', '|o--------o--o-----------|'],
      ],
    ]) {
      await loadGroove(page, groove);
      await clickSideDivision(page, division);
      expect(notes(page), 'Div=' + division).toEqual(expected);
    }
  });

  test('back from 16th triplets, the notes on the 8th notes carry over, measure by measure', async ({
    page,
  }) => {
    await loadGroove(
      page,
      '?TimeSig=4/4&Div=24&Measures=2' +
        '&H=|x-xx-xx-xx-xx-xx-xx-xx-x|x--x--x--x--x--x--x--x--|' +
        '&S=|---O-----O-----O-----O--|------------------------|' +
        '&K=|o-----o-----o-----o-----|o-----------o-----------|'
    );
    await page.click('#sideDivision16');
    expect(notes(page)).toEqual([
      '|x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|',
      '|--O---O---O---O-|----------------|',
      '|o---o---o---o---|o-------o-------|',
    ]);
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    expect(new URL(page.url()).searchParams.get('Div')).toBe('24');
  });
});

test.describe('the g logo', () => {
  test('starts GrooveScribe afresh, and Back returns to the groove', async ({ page }) => {
    const groove = page.url();
    await page.click('#logoIconUpperLeft');
    await page.waitForSelector('#svgTarget svg');
    const params = new URL(page.url()).searchParams;
    expect([params.get('TimeSig'), params.get('Div'), params.get('Tempo')]).toEqual([
      '4/4',
      '16',
      '80',
    ]);
    // on the starter groove
    expect([params.get('H'), params.get('S'), params.get('K')]).toEqual([
      '|x-x-x-x-x-x-x-x-|',
      '|----O-------O---|',
      '|o-------o-------|',
    ]);
    await page.goBack();
    await page.waitForSelector('#svgTarget svg');
    expect(page.url()).toBe(groove);
  });
});

test.describe('top bar layout', () => {
  test('the play button lines up with the sheet music card, and a 13" laptop shows everything', async ({
    page,
  }) => {
    for (const width of [1820, 1280, 1190, 1000]) {
      await page.setViewportSize({ width, height: 800 });
      const left = await page.evaluate(() =>
        ['#RightHandContent > .Printable', '[id^="midiPlayImage"]'].map((s) =>
          Math.round(document.querySelector(s).getBoundingClientRect().left)
        )
      );
      expect(left[1], `at ${width}px wide`).toBe(left[0]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const id of ['#metronomeLabel', '#drumKitLabel', '#drumKit_pad', '#hamburgerButton'])
      await expect(page.locator(id)).toBeVisible();
  });
});

test.describe('player bar lines up with the top bar', () => {
  test('the click row is evenly spaced, BPM and SWING clear the time, and the sliders end under the menu button', async ({
    page,
  }) => {
    for (const width of [1920, 1440, 1280, 1150, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      // the player is lined up a frame after a resize (js/playerAlign.js)
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      );
      const m = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        return {
          off: Math.round(r('#clickPill').left), // the click choices' pill (1/4 · 1/8 · 1/16)
          timeEnd: Math.round(r('#midiPlayer .MIDIPlayTime').right),
          icon: Math.round(r('#metronomeLabel').right),
          digitsEnd: (() => {
            const range = document.createRange();
            range.selectNodeContents(document.querySelector('#midiPlayer .MIDIPlayTime'));
            return Math.round(range.getBoundingClientRect().right);
          })(),
          menu: Math.round(r('#hamburgerButton').right),
          gaps: [
            r('#clickPill').left - r('#metronomeLabel').right,
            r('#metronomeOptionsAnchor').left - r('#clickPill').right, // the gear, then full screen (Mike)
            r('#countScreenButton').left - r('#metronomeOptionsAnchor').right,
          ],
          bpm: Math.round(r('#midiPlayer .tempoLabel').left),
          swing: Math.round(r('#midiPlayer .swingLabel').left),
          tempoEnd: Math.round(r('#midiPlayer .tempoInput').right),
          swingEnd: Math.round(r('#midiPlayer .swingInput').right),
        };
      });
      // under the pill where it reaches that far, else 16px after the time (0:00), never over it
      expect(m.bpm, `at ${width}px`).toBe(Math.max(m.off, m.timeEnd + 16));
      expect(m.swing, `at ${width}px`).toBe(m.bpm);
      // and the top bar lines up with it: the metronome icon ends where the time's digits end, and the pill and
      // the full-screen button sit evenly between it and the gear (three equal gaps; Mike's design)
      expect(Math.abs(m.icon - m.digitsEnd), `at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.max(...m.gaps) - Math.min(...m.gaps), `at ${width}px`).toBeLessThan(1);
      expect(Math.min(...m.gaps), `at ${width}px`).toBeGreaterThan(8);
      expect(m.bpm, `at ${width}px`).toBeGreaterThan(m.timeEnd);
      expect(Math.abs(m.tempoEnd - m.menu), `at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.swingEnd - m.menu), `at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('permutation mode note grid', () => {
  test('the row the permutation writes is hidden, label and all', async ({ page }) => {
    const shown = () =>
      page.evaluate(() =>
        ['.kick-label', '.kick', '.snare-label', '.snare'].map(
          (s) => getComputedStyle(document.querySelector(s)).visibility
        )
      );
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    expect(await shown()).toEqual(['hidden', 'hidden', 'visible', 'visible']);
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('snare_16ths'));
    expect(await shown()).toEqual(['visible', 'visible', 'hidden', 'hidden']);
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('none'));
    expect(await shown()).toEqual(['visible', 'visible', 'visible', 'visible']);
  });
});

// The note grid's look reads a few states from classes groove_writer.js sets (syncGridStateClasses,
// syncSidebarShownClass), not from :has() over inline styles, which made Chrome restyle the whole grid
// on every beat of playback. Each class must say exactly what the selector it replaced said.
test.describe('note grid state classes', () => {
  const mismatches = (page) =>
    page.evaluate(() => {
      const checks = [
        ['body', 'sidebarShown', ":has(#divisionSidebar[style*='block'])"],
        ['#musicalInput', 'tomsShown', ":has(.toms-container[style*='visible'])"],
        [
          '#musicalInput',
          'hatMarksShown',
          ":has(:is(.hh_accent, .hh_open, .hh_close)[style*='61, 155, 255'])",
        ],
        ['.notes-row-container', 'tomsShown', ":has(.toms-container[style*='visible'])"],
        ['.notes-row-container', 'kickRowHidden', ":has(.kick-container[style*='hidden'])"],
        ['.notes-row-container', 'snareRowHidden', ":has(.snare-container[style*='hidden'])"],
        ['.notes-row-container', 'hasHiHatFoot', ":has(.kick_splash[style*='61, 155, 255'])"],
      ];
      const wrong = [];
      for (const [selector, className, has] of checks)
        document.querySelectorAll(selector).forEach((el, i) => {
          if (el.classList.contains(className) !== el.matches(has))
            wrong.push(`${selector}[${i}] ${className}: class ${el.classList.contains(className)}`);
        });
      return wrong;
    });
  const run = (page, code) => page.evaluate(code);
  const setKick = (page, id, mode) =>
    page.evaluate(
      ([id, mode]) => {
        window.myGrooveWriter.noteRightClick({ clientX: 1, clientY: 1 }, 'kick', id);
        window.myGrooveWriter.notePopupClick('kick', mode);
      },
      [id, mode]
    );

  test('follow the toms, hi-hat foot notes, permutations, measures and view mode', async ({
    page,
  }) => {
    const steps = [
      ['load', () => {}],
      ['toms on', () => run(page, () => window.myGrooveWriter.showHideToms(true, true))],
      ['add measure', () => run(page, () => window.myGrooveWriter.addMeasureButtonClick())],
      ['accent in measure 2', () => setHat(page, 18, 'accent')],
      ['foot on in measure 2', () => setKick(page, 18, 'splash')],
      ['second foot in measure 2', () => setKick(page, 20, 'kick_and_splash')],
      ['one foot off', () => setKick(page, 18, 'normal')],
      ['the other off', () => setKick(page, 20, 'off')],
      ['foot on in measure 1', () => setKick(page, 2, 'splash')],
      ['to 1/8 triplets', () => run(page, () => window.myGrooveWriter.changeDivision(12))],
      ['undo', () => run(page, () => window.myGrooveWriter.undoCommand())],
      ['toms off', () => run(page, () => window.myGrooveWriter.showHideToms(true, false))],
      ['clear all', () => run(page, () => window.myGrooveWriter.clearNotesAndText())],
      [
        'kick permutation',
        () => run(page, () => window.myGrooveWriter.permutationPopupClick('kick_16ths')),
      ],
      [
        'snare permutation',
        () => run(page, () => window.myGrooveWriter.permutationPopupClick('snare_16ths')),
      ],
      [
        'permutation off',
        () => run(page, () => window.myGrooveWriter.permutationPopupClick('none')),
      ],
      ['open hi-hat', () => setHat(page, 2, 'open')],
      ['a plain one', () => setHat(page, 2, 'normal')],
      ['view mode', () => run(page, () => window.myGrooveWriter.swapViewEditMode())],
      ['edit mode', () => run(page, () => window.myGrooveWriter.swapViewEditMode())],
    ];
    for (const [name, step] of steps) {
      await step();
      expect(await mismatches(page), `after: ${name}`).toEqual([]);
    }
    // the steps did set every class at some point (the checks above are not vacuous)
    expect(await page.evaluate(() => document.body.classList.contains('sidebarShown'))).toBe(true);
  });

  test('a groove with hi-hat foot notes and toms opens with its classes set', async ({ page }) => {
    await loadGroove(
      page,
      grooveUrl(
        '?TimeSig=4/4&Div=16&Tempo=80&Measures=2&H=|x-x-x-x-x-x-x-x-|----------------|' +
          '&S=|----o-------o---|oooo------------|&K=|x-------x-------|o---------------|' +
          '&T1=|----------------|----oooo--------|&T4=|----------------|--------oooooooo|'
      )
    );
    expect(await mismatches(page)).toEqual([]);
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('.notes-row-container')].map((row) =>
          ['tomsShown', 'hasHiHatFoot'].filter((c) => row.classList.contains(c)).join(' ')
        )
      )
    ).toEqual(['tomsShown hasHiHatFoot', 'tomsShown']);
  });
});

test.describe('permutations in links', () => {
  const perm = (page) => {
    const params = new URL(page.url()).searchParams;
    return [params.get('Perm'), params.get('PermOpts')];
  };

  test('the link keeps the permutation and its options, and opening it brings them back', async ({
    page,
  }) => {
    expect(perm(page)).toEqual([null, null]);
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    expect(perm(page)).toEqual(['kick', null]); // default options: no PermOpts
    await page.click('label[for=PermuationOptionsSingles_sub2]');
    await page.click('label[for=PermuationOptionsQuads]');
    expect(perm(page)).toEqual(['kick', 'S134.D1234.U12.Q']);
    const svg = await getSvg(page);

    const shared = page.url();
    await page.goto('about:blank');
    await loadGroove(page, shared);
    await expect(page.locator('#PermutationOptions')).toHaveClass(/displayed/);
    await expect(page.locator('#PermuationOptionsSingles_sub2')).not.toBeChecked();
    await expect(page.locator('#PermuationOptionsQuads')).toBeChecked();
    expect(await getSvg(page)).toBe(svg);
    expect(page.url()).toBe(shared);
  });

  test('Edit Groove turns permutations off; choosing the mode again brings its options back', async ({
    page,
  }) => {
    const rowsShown = () =>
      page.evaluate(() =>
        ['.kick', '.snare'].map((s) => getComputedStyle(document.querySelector(s)).visibility)
      );
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await page.click('label[for=PermuationOptionsSingles_sub2]');
    await page.click('label[for=PermuationOptionsQuads]');
    expect(perm(page)).toEqual(['kick', 'S134.D1234.U12.Q']);

    // the button sits on the title's line
    const [title, button] = await Promise.all(
      ['#PermutationOptionsHeader', '#permutationEditGrooveButton'].map((s) =>
        page.locator(s).boundingBox()
      )
    );
    expect(Math.abs(title.y + title.height / 2 - (button.y + button.height / 2))).toBeLessThan(3);
    expect(button.x).toBeGreaterThan(title.x + title.width);

    await page.click('#permutationEditGrooveButton');
    expect(perm(page)).toEqual([null, null]);
    await expect(page.locator('#PermutationOptions')).not.toHaveClass(/displayed/);
    expect(await rowsShown()).toEqual(['visible', 'visible']);

    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    expect(perm(page)).toEqual(['kick', 'S134.D1234.U12.Q']);
    await expect(page.locator('#PermuationOptionsSingles_sub2')).not.toBeChecked();
    await expect(page.locator('#PermuationOptionsQuads')).toBeChecked();

    // each mode keeps its own: Snare Drum starts on its defaults
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('snare_16ths'));
    expect(perm(page)).toEqual(['snare', null]);

    // a different groove starts afresh
    await page.click('#permutationEditGrooveButton');
    await page.evaluate(() => window.myGrooveWriter.loadNewGroove(window.location.search));
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    expect(perm(page)).toEqual(['kick', null]);
  });

  test('undo steps back through the options, then out of permutation mode', async ({ page }) => {
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await page.click('label[for=PermuationOptionsSingles_sub2]');
    await page.click('label[for=PermuationOptionsQuads]');
    const undo = () => page.evaluate(() => window.myGrooveWriter.undoCommand());
    await undo();
    expect(perm(page)).toEqual(['kick', 'S134.D1234.U12']);
    await expect(page.locator('#PermuationOptionsQuads')).not.toBeChecked();
    await undo();
    expect(perm(page)).toEqual(['kick', null]);
    await expect(page.locator('#PermuationOptionsSingles_sub2')).toBeChecked();
    await undo();
    expect(perm(page)).toEqual([null, null]);
    await expect(page.locator('#PermutationOptions')).not.toHaveClass(/displayed/);
  });
});

test.describe('menus and notices', () => {
  test('a subdivision that does not fit says so in a GrooveScribe message box, not a browser alert', async ({
    page,
  }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      return d.dismiss();
    });
    await page.goto('/index.html?TimeSig=6/8&Div=16&Tempo=80&Measures=1');
    await page.waitForSelector('#svgTarget svg');
    // (the sidebar greys out what does not fit and skips it quietly; the editor itself explains)
    await page.evaluate(() => window.myGrooveWriter.changeDivision('custom'));
    const box = page.locator('#messageModal');
    await expect(box).toBeVisible();
    await expect(page.locator('#messageModalTitle')).toHaveText('Subdivision not available');
    await expect(page.locator('#messageModalText')).toContainText('x/4 time');
    await page.click('#messageModalOK');
    await expect(box).toBeHidden();
    expect(dialogs).toEqual([]);
  });

  test('a note menu sizes to its longest item and stays on screen', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 });
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    const kicks = page.locator('.kick');
    await kicks.nth((await kicks.count()) - 1).click({ button: 'right' });
    const menu = page.locator('#kickContextMenu');
    await expect(menu).toBeVisible();
    const items = menu.locator('li');
    for (let i = 0; i < (await items.count()); i++) {
      const h = (await items.nth(i).boundingBox()).height;
      expect(h).toBeLessThan(45); // one line each: "Kick & Hi-Hat foot" does not wrap
    }
    const box = await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(400);
  });

  test('Permutation Options fit a phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 });
    await page.goto('/index.html?Perm=kick');
    const panel = page.locator('#PermutationOptions.displayed');
    await expect(panel).toBeVisible();
    const fits = await panel.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits).toBe(true);
  });

  test('the Hi-Hat note menu fits a phone held sideways', async ({ page }) => {
    await page.setViewportSize({ width: 956, height: 440 });
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    await page.locator('.hi-hat').first().click({ button: 'right' });
    const box = await page.locator('#hhContextMenu').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(440);
  });
});

test.describe('adding measures', () => {
  test('a fifth measure (and more) is added without a warning popup', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      return d.dismiss();
    });
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    for (let i = 0; i < 5; i++) await page.click('#addMeasureButton');
    expect(new URL(page.url()).searchParams.get('Measures')).toBe('6');
    expect(dialogs).toEqual([]);
  });
});

test.describe('measures that do not fit side by side', () => {
  const TWO =
    '?TimeSig=4/4&Div=16&Tempo=80&Measures=2' +
    '&H=|x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|&S=|----O-------O---|----O-------O---|' +
    '&K=|o-------o-------|o-------o-------|';

  test('wrap one under another, lined up note for note, with no sideways scrolling', async ({
    page,
  }) => {
    for (const width of [1168, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await loadGroove(page, grooveUrl(TWO));
      const grid = await page.evaluate(() => {
        const input = document.getElementById('musicalInput');
        const firstNote = (n) =>
          document.querySelector(`#staff-container${n} .hi-hat`).getBoundingClientRect();
        const box = (n) => document.getElementById(`staff-container${n}`).getBoundingClientRect();
        return {
          scrolls: input.scrollWidth > input.clientWidth,
          below: box(2).top >= box(1).bottom,
          sameLeft: Math.round(firstNote(1).left) === Math.round(firstNote(2).left),
          sameWidth: Math.round(box(1).width) === Math.round(box(2).width),
        };
      });
      expect(grid, `at ${width}px wide`).toEqual({
        scrolls: false,
        below: true,
        sameLeft: true,
        sameWidth: true,
      });
    }
  });
});

test.describe("inside another site's frame", () => {
  // tests-e2e/embed-host.html: a lesson page with the editor in an 800px frame and the script from
  // EMBEDDING.md, served from 127.0.0.1, another site than the editor's localhost
  const openLessonPage = async (page) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto('http://127.0.0.1:8000/tests-e2e/embed-host.html' + GROOVE);
    const editor = await (await page.$('#groovescribe')).contentFrame();
    await editor.waitForSelector('#svgTarget svg', { timeout: 15000 });
    return editor;
  };
  const frameHeight = (page) =>
    page.evaluate(() => document.getElementById('groovescribe').getBoundingClientRect().height);

  test('the lesson page uses the script exactly as EMBEDDING.md gives it', () => {
    const script = (file) =>
      readFileSync(file, 'utf8').match(/<script>\s*\(function[\s\S]*?<\/script>/)[0];
    const lines = (text) => text.split('\n').map((line) => line.trim());
    expect(lines(script(new URL('./embed-host.html', import.meta.url)))).toEqual(
      lines(script(new URL('../EMBEDDING.md', import.meta.url)))
    );
  });

  test('the frame grows for permutations and shrinks back, never below 800px', async ({ page }) => {
    const editor = await openLessonPage(page);
    await page.waitForTimeout(500);
    expect(await frameHeight(page)).toBe(800); // one measure: shorter than the frame
    await editor.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await expect.poll(() => frameHeight(page)).toBeGreaterThan(1200);
    await editor.evaluate(() => window.myGrooveWriter.permutationPopupClick('none'));
    await expect.poll(() => frameHeight(page)).toBe(800);
  });

  test("on a phone held sideways, Groove Info's Done can be reached inside the frame", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 852, height: 393 });
    await page.goto('http://127.0.0.1:8000/tests-e2e/embed-host.html' + GROOVE);
    const editor = await (await page.$('#groovescribe')).contentFrame();
    await editor.waitForSelector('#svgTarget svg', { timeout: 15000 });
    await page.waitForTimeout(300);
    await editor.evaluate(() => document.getElementById('grooveSetupItem').click());
    await expect(editor.locator('#grooveSetupModal')).toHaveClass(/open/);
    // the card fits the part of the frame on screen, and scrolls to its Done button
    const frameTop = await page.evaluate(
      () => document.getElementById('groovescribe').getBoundingClientRect().top
    );
    const card = await editor.evaluate(() =>
      document.querySelector('#grooveSetupModal .navModalCard').getBoundingClientRect().toJSON()
    );
    expect(frameTop + card.bottom).toBeLessThanOrEqual(393);
    await editor.locator('#grooveSetupModalDone').scrollIntoViewIfNeeded();
    const done = await editor.evaluate(() =>
      document.getElementById('grooveSetupModalDone').getBoundingClientRect().toJSON()
    );
    expect(frameTop + done.bottom).toBeLessThanOrEqual(393);
  });

  test('a dialog opens in the part of the frame that is on screen', async ({ page }) => {
    const editor = await openLessonPage(page);
    await editor.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await expect.poll(() => frameHeight(page)).toBeGreaterThan(1200);
    await page.evaluate(() => window.scrollTo(0, 700)); // the frame's lower part is on screen
    await page.waitForTimeout(300);
    await editor.evaluate(() => window.myGrooveWriter.show_FullURLPopup());
    await expect(editor.locator('#fullURLPopup')).toHaveClass(/open/);
    const card = await editor.evaluate(() =>
      document.querySelector('#fullURLPopup .navModalCard').getBoundingClientRect().toJSON()
    );
    // frame coordinates: the screen shows 700px to 1600px of the frame
    expect(card.top).toBeGreaterThanOrEqual(700);
    expect(card.bottom).toBeLessThanOrEqual(1600);
  });
});

test.describe('templates', () => {
  const params = (page) => new URL(page.url()).searchParams;

  test('the menu lists 1, 2, 4, 8, 12 and 16 bars', async ({ page }) => {
    await loadGroove(page, GROOVE);
    await openGroup(page, 'templatesAnchor');
    await expect(page.locator('#templatesContextMenu')).toBeVisible();
    expect(await page.locator('#templatesContextMenu li').allInnerTexts()).toEqual([
      '1 bar',
      '2 bars',
      '4 bars',
      '8 bars',
      '12 bars',
      '16 bars',
    ]);
  });

  for (const bars of [1, 2, 4, 8, 12, 16]) {
    test(`${bars} bars starts a blank groove that long, keeping time signature and subdivision`, async ({
      page,
    }) => {
      // from a 3-bar groove, so 1 and 2 bars really shrink it
      await loadGroove(
        page,
        '?TimeSig=3/4&Div=8&Measures=3&H=|xxxxxx|xxxxxx|xxxxxx|&S=|--O---|--O---|--O---|&K=|o-----|o-----|o-----|'
      );
      await chooseFromGroup(
        page,
        'templatesAnchor',
        bars === 1 ? 'template1Bar' : `template${bars}Bars`
      );
      await expect(page.locator('#templatesContextMenu')).toBeHidden();
      await expect(page.locator('#hamburgerMenu')).toBeHidden();
      const p = params(page);
      expect(p.get('Measures')).toBe(String(bars));
      expect(p.get('TimeSig')).toBe('3/4');
      expect(p.get('Div')).toBe('8');
      const empty = ('|' + '-'.repeat(6)).repeat(bars) + '|';
      expect([p.get('H'), p.get('S'), p.get('K')]).toEqual([empty, empty, empty]);
      await expect(page.locator('.staff-container')).toHaveCount(bars);
    });
  }

  test("a template drops the old groove's title and comment, and keeps the author", async ({
    page,
  }) => {
    // a tester picked Half Time Shuffle from Grooves, then a template: it was still called that
    await loadGroove(
      page,
      GROOVE + '&Title=Half%20Time%20Shuffle&Author=Mike&Comments=Play%20it%20slowly'
    );
    await chooseFromGroup(page, 'templatesAnchor', 'template2Bars');
    const p = params(page);
    expect([p.get('Title'), p.get('Comments'), p.get('Author'), p.get('Tempo')]).toEqual([
      null,
      null,
      'Mike',
      '80', // the tempo stays
    ]);
    expect(await page.inputValue('#tuneTitle')).toBe('');
    expect(await page.inputValue('#tuneComments')).toBe('');
    expect(await getSvg(page)).not.toContain('Half Time Shuffle');
    // and undo brings the name back with the notes
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    expect(params(page).get('Title')).toBe('Half Time Shuffle');
    expect(await page.inputValue('#tuneTitle')).toBe('Half Time Shuffle');
  });

  test('undo brings back the groove that was there', async ({ page }) => {
    await loadGroove(page, GROOVE);
    const before = page.url();
    await chooseFromGroup(page, 'templatesAnchor', 'template8Bars');
    expect(params(page).get('Measures')).toBe('8');
    await page.evaluate(() => window.myGrooveWriter.undoCommand());
    expect(page.url()).toBe(before);
    await expect(page.locator('.staff-container')).toHaveCount(1);
  });

  test('a template turns permutation mode off', async ({ page }) => {
    await loadGroove(page, GROOVE);
    await page.evaluate(() => window.myGrooveWriter.permutationPopupClick('kick_16ths'));
    await chooseFromGroup(page, 'templatesAnchor', 'template4Bars');
    expect(params(page).get('Perm')).toBeNull();
    await expect(page.locator('#PermutationOptions')).not.toHaveClass(/displayed/);
    await expect(page.locator('.kick-container').first()).toBeVisible();
  });
});

test.describe('switching subdivision remembers the notes written', () => {
  const GROOVE16 =
    '?TimeSig=4/4&Div=16&Measures=1' +
    '&H=|X-x-X-x-X-x-X-xx|&S=|----O--g----O-g-|&K=|o-----o-o--o----|';
  const ORIGINAL = ['|X-x-X-x-X-x-X-xx|', '|----O--g----O-g-|', '|o-----o-o--o----|'];
  const notes = (page) => {
    const params = new URL(page.url()).searchParams;
    return ['H', 'S', 'K'].map((voice) => params.get(voice));
  };
  const division = async (page, d) => clickSideDivision(page, d);

  test('16ths -> 8th triplets -> quintuplets -> septuplets -> 16ths brings the whole groove back', async ({
    page,
  }) => {
    await loadGroove(page, GROOVE16);
    for (const d of ['12', '20', '28']) await division(page, d);
    await division(page, '16');
    expect(notes(page)).toEqual(ORIGINAL);
    await division(page, '8');
    await division(page, '32');
    expect(notes(page)).toEqual([
      '|X---x---X---x---X---x---X---x-x-|',
      '|--------O-----g---------O---g---|',
      '|o-----------o---o-----o---------|',
    ]);
  });

  test('changes made in the other subdivision are kept along with the remembered notes', async ({
    page,
  }) => {
    await loadGroove(page, GROOVE16);
    await division(page, '12');
    await page.evaluate(() => {
      window.myGrooveWriter.noteLeftClick(null, 'snare', 6); // add a snare on 3
      window.myGrooveWriter.noteLeftClick(null, 'kick', 0); // take the kick off 1
    });
    await division(page, '16');
    expect(notes(page)).toEqual([ORIGINAL[0], '|----O--go---O-g-|', '|------o-o--o----|']);
  });

  test('undo and redo keep the memory of each step; Clear forgets it', async ({ page }) => {
    await loadGroove(page, GROOVE16);
    await division(page, '12');
    await division(page, '16');
    const undo = () => page.evaluate(() => window.myGrooveWriter.undoCommand());
    await undo(); // back in 8th triplets
    await undo(); // the 16ths as loaded
    await page.evaluate(() => window.myGrooveWriter.redoCommand()); // 8th triplets again
    await division(page, '16');
    expect(notes(page)).toEqual(ORIGINAL);

    await division(page, '12');
    await page.evaluate(() => window.myGrooveWriter.clearNotesAndText());
    await division(page, '16');
    const empty = '|' + '-'.repeat(16) + '|';
    expect(notes(page)).toEqual([empty, empty, empty]);
  });

  test('adding or removing a measure keeps the memory of the others', async ({ page }) => {
    await loadGroove(page, GROOVE16);
    await division(page, '12');
    await page.click('#addMeasureButton'); // copies the last measure, memory and all
    await division(page, '16');
    expect(notes(page)).toEqual(ORIGINAL.map((voice) => voice + voice.slice(1)));

    await division(page, '12');
    await page.evaluate(() => window.myGrooveWriter.closeMeasureButtonClick(1));
    await division(page, '16');
    expect(notes(page)).toEqual(ORIGINAL);
  });
});

// the click switch, the tempo and the volume: left to right without touching, their middles level
function expectSideBySide([rate, controls, volume]) {
  expect(rate.right).toBeLessThan(controls.left);
  expect(controls.right).toBeLessThan(volume.left);
  expect(Math.abs(rate.middle - controls.middle)).toBeLessThan(1.5);
  expect(Math.abs(volume.middle - controls.middle)).toBeLessThan(1.5);
}

// computers and tablets: the digits (0.711 of the font's size) fill at most 58% of the height, and the buttons keep a
// big monitor's balance to them, as Mike asked (a small laptop's stop at a size to press)
function expectBigMonitorBalance(at, height, digit) {
  expect((at.size * 0.711) / height).toBeLessThan(0.581);
  expect(at.button).toBeGreaterThan(44);
  if (digit === '4' && height > 700) expect(at.button / (at.size * 0.711)).toBeLessThan(0.105);
}

test.describe('full-screen count', () => {
  // the click switch, the number, the dots: the same space between them on every screen (the digits themselves are
  // measured, not their boxes), everything in the middle and on the screen, for a short bar and a long one
  for (const [device, width, height, touch] of [
    ['a big monitor', 2560, 1440, false],
    ['a desktop', 1920, 1080, false],
    ['a laptop', 1366, 768, false],
    ['a small laptop', 1280, 640, false],
    ['an iPad held sideways', 1180, 820, true],
    ['an iPad held upright', 820, 1180, true],
    ['a small iPad held upright', 744, 1133, true],
    ['a phone held sideways', 852, 393, true],
    ['a small phone held sideways', 667, 375, true],
    ['a phone held upright', 393, 852, true],
    ['a small phone held upright', 320, 568, true],
  ]) {
    test(`is evenly spaced and centred on ${device}`, async ({ browser }) => {
      const phone = Math.min(width, height) < 500;
      const oneRow = touch && !phone; // tablets: the click switch, the tempo and the volume side by side
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      if (phone) {
        await page.addInitScript(() => {
          Element.prototype.requestFullscreen = undefined; // an iPhone has none
        });
      }
      for (const [signature, digit] of [
        ['4/4', '4'],
        ['12/8', '11'],
      ]) {
        await loadGroove(
          page,
          `/index.html?TimeSig=${signature}&Div=16&Tempo=108&Measures=1&H=|x-x-x-x-|`
        );
        await page.evaluate(() => {
          window.myGrooveWriter.myGrooveUtils.setMetronomeGapClick(true);
          document.getElementById('countScreenButton').click();
        });
        await expect(page.locator('#countScreenInfo')).toContainText('gap click');
        // on one line (a tablet's is as tall as the X beside it, 40 to 52px)
        expect((await page.locator('#countScreenInfo').boundingBox()).height).toBeLessThan(
          oneRow ? 53 : 30
        );
        if (!phone) await page.waitForFunction(() => document.fullscreenElement);
        const at = await page.evaluate(
          async ([text, oneRow]) => {
            const number = document.getElementById('countScreenBeat');
            number.textContent = text;
            await document.fonts.ready;
            const style = getComputedStyle(number);
            const pen = document.createElement('canvas').getContext('2d');
            pen.font = `700 ${style.fontSize} ${style.fontFamily}`;
            const ink = pen.measureText(text);
            const mark = document.createElement('span'); // an empty inline block sits on the baseline
            mark.style.cssText = 'display:inline-block;width:0;height:0';
            number.append(mark); // (it can move the number, so the baseline is counted from the number's own top)
            const fromTop =
              mark.getBoundingClientRect().bottom - number.getBoundingClientRect().top;
            mark.remove();
            const baseline = number.getBoundingClientRect().top + fromTop;
            const box = (query) => document.querySelector(query).getBoundingClientRect();
            const offCentre = (query) => {
              const { left, right } = box(query);
              return Math.abs((left + right) / 2 - window.innerWidth / 2);
            };
            const dots = box('#countScreenDots');
            return {
              font: number.ownerDocument.fonts.check(pen.font),
              size: parseFloat(style.fontSize),
              button: box('#countScreenPlay').width,
              above:
                baseline -
                ink.actualBoundingBoxAscent -
                (oneRow ? 0 : box('#countScreenRate').bottom),
              sameRow: ['.countRate', '.countControls', '.countVolume'].map((query) => {
                const { left, right, top, bottom } = box(query);
                const under =
                  query === '.countControls'
                    ? parseFloat(getComputedStyle(document.querySelector(query)).paddingBottom)
                    : 0;
                return { left, right, middle: (top + bottom - under) / 2 };
              }),
              below: dots.top - baseline - ink.actualBoundingBoxDescent,
              underDots:
                box(window.innerHeight > 500 && !oneRow ? '#countScreenVolume' : '.countControls')
                  .top - dots.bottom,
              offCentre: Math.max(
                ...[
                  ...(oneRow ? [] : ['#countScreenRate']),
                  '#countScreenBeat',
                  '#countScreenDots',
                  '#countScreenBpm',
                ].map(offCentre),
                window.innerHeight > 500 && !oneRow ? offCentre('#countScreenVolume') : 0
              ),
              outside: [...document.querySelectorAll('#countScreen button, #countScreen i, output')]
                .map((el) => el.getBoundingClientRect())
                .filter((r) => r.width && (r.left < 0 || r.right > window.innerWidth)).length,
            };
          },
          [digit, oneRow]
        );
        if (oneRow) expectSideBySide(at.sameRow);
        // (the real font comes from the web, which the tests block: a stand-in's digits sit a little differently)
        const slack = 3 + at.size * 0.06;
        expect(Math.abs(at.above - at.below)).toBeLessThan(slack);
        expect(at.above).toBeGreaterThan(4);
        expect(at.underDots).toBeGreaterThan(11);
        expect(at.offCentre).toBeLessThan(1);
        expect(at.outside).toBe(0);
        if (width > height && !phone) expect(at.size).toBeGreaterThan(height * 0.62);
        if (!phone) expectBigMonitorBalance(at, height, digit);
        await page.evaluate(() => document.getElementById('countScreenClose').click());
      }
      await context.close();
    });
  }

  // Chrome there puts its hidden bars' room back a few seconds into full screen (js/countOnPage.js). What an iPad does is
  // played here: the page's height, 820px less the bars, and the page left too high when full screen ends.
  test.describe('Chrome on an iPad', () => {
    const CHROME =
      'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1';
    // four measures: a page long enough to slide
    const GROOVE =
      '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=4&H=|x-x-x-x-|x-x-x-x-|x-x-x-x-|x-x-x-x-|';

    async function openOnIPad(browser, { userAgent = CHROME, width = 1180, mode = true } = {}) {
      const context = await browser.newContext({
        userAgent,
        viewport: { width, height: 683 }, // under Chrome's bars, 137px with the iPad's own
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.addInitScript((hasMode) => {
        const fixed = (object, name, get) => Object.defineProperty(object, name, { get });
        fixed(window.screen, 'width', () => 820); // its upright size, however it is held
        fixed(window.screen, 'height', () => 1180);
        let full = null;
        window.fullScreenAsks = [];
        fixed(document, 'fullscreenElement', () => full);
        const tell = () => document.dispatchEvent(new Event('fullscreenchange'));
        Element.prototype.requestFullscreen = hasMode
          ? function () {
              window.fullScreenAsks.push(this.id || this.tagName);
              full = this;
              setTimeout(tell);
              return Promise.resolve();
            }
          : undefined;
        const slip = () => window.scrollTo(0, 105); // the bars come back, and the page is not moved down
        const leave = () => {
          full = null;
          tell();
          slip();
          setTimeout(slip, 700);
        };
        document.exitFullscreen = () => {
          setTimeout(leave, 200);
          return Promise.resolve();
        };
      }, mode);
      await loadGroove(page, GROOVE);
      await page.click('#countScreenButton');
      return { context, page };
    }

    // where things are on the page, and the number's size
    const measure = (page) =>
      page.evaluate(() => {
        const top = (query) => document.querySelector(query).getBoundingClientRect().top;
        return {
          close: top('#countScreenClose'),
          dots: top('#countScreenDots'),
          play: top('#countScreenPlay'),
          size: parseFloat(getComputedStyle(document.getElementById('countScreenBeat')).fontSize),
        };
      });

    test('the count keeps its place and size as the bars go', async ({ browser }) => {
      const { context, page } = await openOnIPad(browser);
      expect(await page.evaluate(() => window.fullScreenAsks)).toEqual(['HTML']);
      await expect(page.locator('#countScreenInfo')).toHaveText('4/4');
      const onScreen = async (pageTop) => {
        const at = await measure(page);
        return [at.close + pageTop, at.dots + pageTop, at.play + pageTop, at.size].map(Math.round);
      };
      await page.waitForTimeout(300);
      const first = await onScreen(137); // the page is still under the bars
      // full screen, the iPad's own bars over (32px) and under it; then the band, 137px
      for (const [height, pageTop] of [
        [755, 32],
        [683, 137],
      ]) {
        await page.setViewportSize({ width: 1180, height });
        await page.waitForTimeout(300);
        const now = await onScreen(pageTop);
        first.forEach((value, i) => expect(Math.abs(now[i] - value)).toBeLessThanOrEqual(1));
        await expect(page.locator('#countScreenInfo')).toHaveText('4/4');
      }
      await context.close();
    });

    test('closing it puts the editor back where it was', async ({ browser }) => {
      const { context, page } = await openOnIPad(browser);
      expect(
        await page.evaluate(() => document.getElementById('GrooveWriter').offsetHeight)
      ).toBeGreaterThan(683 + 105);
      await page.waitForTimeout(300);
      await page.evaluate(() => document.getElementById('countScreenClose').click());
      await expect(page.locator('#countScreen')).toBeHidden();
      await page.waitForTimeout(1200); // past both slides
      await expect.poll(() => page.evaluate(() => document.documentElement.className)).toBe('');
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(2);
      expect((await page.locator('#TopNav').boundingBox()).y).toBeGreaterThan(-2);
      expect(await page.locator('#countScreen').getAttribute('style')).toBeFalsy();
      // and again, closed by the browser's own X
      await page.click('#countScreenButton');
      await expect(page.locator('#countScreen')).toBeVisible();
      await page.waitForTimeout(300);
      await page.evaluate(() => document.exitFullscreen());
      await expect(page.locator('#countScreen')).toBeHidden();
      await page.waitForTimeout(1200); // past both slides
      await expect.poll(() => page.evaluate(() => document.documentElement.className)).toBe('');
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(2);
      await context.close();
    });

    test('the count fills the page where there is no such full screen', async ({ browser }) => {
      for (const [options, asks] of [
        [{ mode: false }, []],
        [{ width: 780 }, []], // beside another app
        [{ userAgent: CHROME.replace(/CriOS\S+/, 'Version/18.5') }, ['countScreen']], // Safari
      ]) {
        const { context, page } = await openOnIPad(browser, options);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.fullScreenAsks)).toEqual(asks);
        expect(await page.locator('#countScreen').boundingBox()).toEqual({
          x: 0,
          y: 0,
          width: options.width || 1180,
          height: 683,
        });
        await context.close();
      }
    });
  });

  test('opens with the metronome on, counts the beats, sets the tempo, and closes', async ({
    page,
  }) => {
    await loadGroove(page, '/index.html?TimeSig=3/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-x-x-|');
    await expect(page.locator('#countScreen')).toBeHidden();
    await page.click('#countScreenButton');
    await expect(page.locator('#countScreen')).toBeVisible();
    // Roboto Mono for the numbers, the metronome turned on at 1/4 notes, a dot per beat
    expect(
      await page.evaluate(
        () => getComputedStyle(document.getElementById('countScreenBeat')).fontFamily
      )
    ).toContain('Roboto Mono');
    expect(await page.evaluate(() => window.myGrooveWriter.class_metronome_frequency)).toBe(4);
    await expect(page.locator('#countScreenDots i')).toHaveCount(3);
    await expect(page.locator('#countScreenInfo')).toHaveText(/3\/4/);
    await expect(page.locator('#countScreenBpm')).toHaveText('90');

    // the player's notes move the count (here fed straight in: the place within one pass)
    const play = (percent) =>
      page.evaluate((p) => window.myGrooveWriter.countScreenNotePlaying('metronome', p), percent);
    await play(0.001);
    await expect(page.locator('#countScreenBeat')).toHaveText('1');
    await expect(page.locator('#countScreenDots i.on.one')).toHaveCount(1);
    await play(0.4);
    await expect(page.locator('#countScreenBeat')).toHaveText('2');
    await play(0.7);
    await expect(page.locator('#countScreenBeat')).toHaveText('3');
    await expect(page.locator('#countScreenDots i.on')).toHaveAttribute('data-beat', '3');

    // tempo: + / - and the arrow keys
    await page.click('#countScreenFaster');
    await page.click('#countScreenFaster');
    await expect(page.locator('#countScreenBpm')).toHaveText('92');
    await page.click('#countScreenSlower');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#countScreenBpm')).toHaveText('90');
    expect(await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.getTempo())).toBe(90);

    // Esc closes it, and the metronome goes back off
    await page.keyboard.press('Escape');
    await expect(page.locator('#countScreen')).toBeHidden();
    expect(await page.evaluate(() => window.myGrooveWriter.class_metronome_frequency)).toBe(0);
  });

  test('a tap in the middle starts and stops, and the stop icon is a square', async ({ page }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-|');
    await page.waitForSelector('[id^="midiPlayImage"].Stopped', { timeout: 15000 });
    const playing = () => page.evaluate(() => window.MIDI.Player.playing);
    const { width, height } = page.viewportSize();
    // the second click of a double click on the button that opens it is not for the count
    await page.evaluate(() => {
      document.getElementById('countScreenButton').click();
      document.getElementById('countScreenTapToPlay').click();
    });
    await page.waitForTimeout(500);
    expect(await playing()).toBe(false);
    await page.mouse.click(width * 0.5, height * 0.45); // on the number
    await expect.poll(playing).toBe(true);
    const icon = page.locator('#countScreenPlay.playing i');
    const { width: across, height: down } = await icon.boundingBox();
    expect(Math.abs(across - down)).toBeLessThan(0.5);
    expect(
      await icon.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))
    ).toBeLessThan(across * 0.15);
    await page.mouse.click(width * 0.75, height * 0.45); // beside it
    await expect.poll(playing).toBe(false);
    await page.mouse.click(width * 0.04, height * 0.45); // the screen's edge: nothing
    await page.waitForTimeout(300);
    expect(await playing()).toBe(false);
  });

  test('a tap on the tempo opens a number pad for a new one', async ({ page }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-|');
    await page.waitForSelector('[id^="midiPlayImage"].Stopped', { timeout: 15000 });
    await page.click('#countScreenButton');
    const pad = page.locator('#countScreenPad');
    const bpm = page.locator('#countScreenBpm');
    const tempo = () => page.evaluate(() => window.myGrooveWriter.myGrooveUtils.getTempo());
    const press = async (...keys) => {
      for (const key of keys) await pad.locator(`[data-key="${key}"]`).click();
    };
    await expect(pad).toBeHidden();

    // the digits show in the tempo's place, and Set takes them
    await bpm.click();
    await expect(pad).toBeVisible();
    await expect(bpm).toHaveText('90');
    await press('1', '3', '7', 'back', '5');
    await expect(bpm).toHaveText('135');
    expect(await tempo()).toBe(90);
    await press('set');
    await expect(pad).toBeHidden();
    await expect(bpm).toHaveText('135');
    expect(await tempo()).toBe(135);

    // a tap beside the pad takes them too, and does nothing else there; a tempo is kept to 10-300
    await bpm.click();
    await press('4');
    await page.mouse.click(page.viewportSize().width * 0.2, page.viewportSize().height * 0.4);
    await expect(pad).toBeHidden();
    expect(await tempo()).toBe(10);
    await bpm.click();
    await press('9', '9', '9', 'set');
    expect(await tempo()).toBe(300);
    await bpm.click();
    const play = await page.locator('#countScreenPlay').boundingBox();
    await page.mouse.click(play.x + play.width / 2, play.y + play.height / 2);
    await expect(pad).toBeHidden();
    expect(await tempo()).toBe(300); // nothing typed: as it was
    expect(await page.evaluate(() => window.MIDI.Player.playing)).toBe(false);

    // on a keyboard: Enter takes the digits, Esc leaves the tempo (and the count) as it was
    await bpm.click();
    await page.keyboard.type('725');
    await page.keyboard.press('Backspace');
    await expect(bpm).toHaveText('72');
    await page.keyboard.press('Enter');
    await expect(pad).toBeHidden();
    expect(await tempo()).toBe(72);
    await bpm.click();
    await page.keyboard.type('200');
    await page.keyboard.press('Escape');
    await expect(pad).toBeHidden();
    await expect(bpm).toHaveText('72');
    await expect(page.locator('#countScreen')).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get('Tempo')).toBe('72');
  });

  test('the number pad fits every screen, over the middle of the tempo row', async ({
    browser,
  }) => {
    for (const [width, height, touch] of [
      [1440, 900, false],
      [1180, 820, true],
      [820, 1180, true],
      [852, 393, true],
      [667, 320, true],
      [320, 568, true],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
      });
      const page = await context.newPage();
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = undefined;
      });
      await loadGroove(page, '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-|');
      await page.click('#countScreenButton');
      await expect(page.locator('#countScreenTempo')).toBeVisible();
      await page.evaluate(() => document.fonts.ready); // the digits' width comes with their font
      const before = await page.locator('#countScreenTempo').boundingBox();
      await page.click('#countScreenTempo');
      const pad = await page.locator('#countScreenPad').boundingBox();
      expect(pad.x).toBeGreaterThan(0);
      expect(pad.y).toBeGreaterThan(0);
      expect(Math.abs(pad.x + pad.width / 2 - width / 2)).toBeLessThan(1);
      expect(pad.y + pad.height).toBeLessThan(before.y); // the tempo stays in sight
      expect(await page.locator('#countScreenTempo').boundingBox()).toEqual(before);
      const key = await page.locator('#countScreenPad button').first().boundingBox();
      expect(Math.min(key.width, key.height)).toBeGreaterThan(40);
      await context.close();
    }
  });

  test('the click volume slider: above the controls, upright at the right edge on phones', async ({
    page,
  }) => {
    await loadGroove(page, '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-|');
    // no real full screen here: Chromium refuses to resize a full-screen window (the phone size below)
    await page.evaluate(() => {
      Element.prototype.requestFullscreen = undefined;
    });
    await page.click('#countScreenButton');
    await expect(page.locator('#countScreenVolumeOutput')).toHaveText('100%');
    const setVolume = (v) =>
      page.evaluate((v) => {
        const input = document.getElementById('countScreenVolume');
        input.value = String(v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, v);
    await setVolume(150);
    await expect(page.locator('#countScreenVolumeOutput')).toHaveText('150%');
    expect(
      await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.getMetronomeVolume())
    ).toBe(150);
    // the metronome Options' slider follows it
    await expect(page.locator('#metronomeVolumeSlider')).toHaveValue('150');
    await expect(page.locator('#metronomeVolumeOutput')).toHaveText('150%');
    // the arrow keys move the slider, not the tempo
    await page.focus('#countScreenVolume');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#countScreenBpm')).toHaveText('90');
    await expect(page.locator('#countScreenVolumeOutput')).toHaveText('155%');

    const boxes = () =>
      page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const v = r('#countScreenVolume');
        return {
          v: { w: v.width, h: v.height, bottom: v.bottom, left: v.left },
          controls: r('.countControls').top,
        };
      });
    let b = await boxes();
    expect(b.v.w).toBeGreaterThan(b.v.h); // across, above the controls
    expect(b.v.bottom).toBeLessThanOrEqual(b.controls);
    await page.setViewportSize({ width: 852, height: 393 });
    b = await boxes();
    expect(b.v.h).toBeGreaterThan(b.v.w); // upright, at the right edge
    expect(b.v.left).toBeGreaterThan(852 - 80);
  });

  test('the 1/4, 1/8, 1/16 switch picks the click, and the row is evenly spaced', async ({
    page,
  }) => {
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-x-x-x-x-|'
    );
    await page.click('#countScreenButton');
    await expect(page.locator('#countScreenRate button.selected')).toHaveText('1/4');
    await page.click('#countScreenRate button[data-rate="8"]');
    await expect(page.locator('#countScreenRate button.selected')).toHaveText('1/8');
    expect(await page.evaluate(() => window.myGrooveWriter.class_metronome_frequency)).toBe(8);
    await expect(page.locator('#metronome8ths')).toHaveClass(/buttonSelected/);
    await page.click('#countScreenRate button[data-rate="16"]');
    expect(await page.evaluate(() => window.myGrooveWriter.class_metronome_frequency)).toBe(16);

    // TAP, -, BPM, + and play / stop are equally spaced, and the tempo doesn't move them
    const gaps = () =>
      page.evaluate(() => {
        const r = [
          '#countScreenTap',
          '#countScreenSlower',
          '.countBpm',
          '#countScreenFaster',
          '#countScreenPlay',
        ].map((s) => document.querySelector(s).getBoundingClientRect());
        return r.slice(1).map((x, i) => Math.round(x.left - r[i].right));
      });
    const before = await gaps();
    expect(new Set(before).size).toBe(1);
    await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.setTempo(120));
    await page.click('#countScreenFaster');
    expect(await gaps()).toEqual(before);

    // the metronome was off before the count opened, so it goes back off
    await page.click('#countScreenClose');
    expect(await page.evaluate(() => window.myGrooveWriter.class_metronome_frequency)).toBe(0);
  });

  test('TAP sets the tempo from the taps', async ({ page }) => {
    await loadGroove(
      page,
      '/index.html?TimeSig=4/4&Div=16&Tempo=90&Measures=1&H=|x-x-x-x-x-x-x-x-|'
    );
    await page.click('#countScreenButton');
    await page.evaluate(() => {
      // four taps half a second apart: 120 BPM
      let now = 1000;
      performance.now = () => now;
      const tap = document.getElementById('countScreenTap');
      for (let i = 0; i < 4; i++) {
        tap.click();
        now += 500;
      }
    });
    await expect(page.locator('#countScreenBpm')).toHaveText('120');
    await page.click('#countScreenClose');
    await expect(page.locator('#countScreen')).toBeHidden();
  });
});

test.describe('note grid help', () => {
  // the card used to scroll inside itself as the new measure came into view, cutting off its top
  for (const [where, width, height] of [
    ['a laptop', 1366, 768],
    ['a phone held sideways', 844, 390],
  ]) {
    test(`adding measures keeps the top of the grid card in view: ${where}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await loadGroove(
        page,
        '/index.html?TimeSig=4/4&Div=16&Tempo=100&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|&Stickings=|RLRRLRLLRLRRLRLL|'
      );
      const card = page.locator('#musicalInput');
      for (const measures of [2, 3]) {
        await page.click('#addMeasureButton');
        await expect(page.locator('.staff-container')).toHaveCount(measures);
        await page.waitForTimeout(700); // (the smooth scroll)
        expect(await card.evaluate((el) => el.scrollTop)).toBe(0);
      }
    });
  }

  test('hovering a note previews it and shows a tip until the user right-clicks one', async ({
    page,
  }) => {
    await loadGroove(page, '/index.html');
    const center = (id) =>
      page.evaluate((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      }, id);
    const notes = () =>
      page.evaluate(() => window.myGrooveWriter.grooveDataFromClickableUI().snare_array.join());
    const before = await notes();

    let [x, y] = await center('snare6');
    await page.mouse.move(x, y);
    await expect(page.locator('#snare6')).toHaveClass(/previewNote/);
    await expect(page.locator('#gridTip')).toHaveClass(/open/);
    await expect(page.locator('#gridTip')).toContainText('Right-click: accents, ghost notes');
    expect(await notes()).toBe(before); // a preview is never read as a note

    await page.mouse.click(x, y);
    await expect(page.locator('#snare6')).not.toHaveClass(/previewNote/);
    expect(await notes()).not.toBe(before);

    // after a right-click on a note, no more tips (the preview stays)
    await page.mouse.click(x, y, { button: 'right' });
    await page.keyboard.press('Escape');
    [x, y] = await center('kick3');
    await page.mouse.move(x, y);
    await expect(page.locator('#kick3')).toHaveClass(/previewNote/);
    await page.waitForTimeout(900);
    await expect(page.locator('#gridTip')).not.toHaveClass(/open/);
  });

  test('the ? opens a legend of what the grid does, and Esc closes it', async ({ page }) => {
    await loadGroove(page, '/index.html');
    await expect(page.locator('#gridHelp')).toBeHidden();
    await page.click('#gridHelpButton');
    await expect(page.locator('#gridHelp')).toBeVisible();
    await expect(page.locator('#gridHelp')).toContainText('Right-click a note');
    await page.keyboard.press('Escape');
    await expect(page.locator('#gridHelp')).toBeHidden();
  });
});

test.describe('keyboard shortcuts in the editor', () => {
  test("the ? panel's last line opens them over the groove; the X, Esc and a click beside close them", async ({
    page,
  }) => {
    await loadGroove(page, '/index.html');
    const sheet = page.locator('#shortcutSheet');
    const close = [
      () => page.click('#shortcutSheetCloseButton'),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(5, 300),
    ];
    for (const closeIt of close) {
      await page.click('#gridHelpButton');
      await page.click('.gridHelpShortcuts');
      await expect(sheet).toBeVisible();
      await expect(page.locator('#gridHelp')).toBeHidden();
      await expect(sheet).toContainText('Copy a beat');
      await closeIt();
      await expect(sheet).toBeHidden();
    }
  });

  test('the ? key opens them, but not while typing; the note keys wait while they are open', async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    const link = () => page.evaluate(() => location.search);
    const before = await link();
    await page.keyboard.press('?');
    await expect(page.locator('#shortcutSheet')).toBeVisible();
    await page.keyboard.press('k');
    await page.waitForTimeout(200);
    expect(await link()).toBe(before);
    await page.keyboard.press('Escape');
    await page.click('#sideTimeSig');
    await page.locator('#tuneTitle').fill('');
    await page.locator('#tuneTitle').pressSequentially('Why?');
    await expect(page.locator('#tuneTitle')).toHaveValue('Why?');
    await expect(page.locator('#shortcutSheet')).toBeHidden();
  });

  test('they fit a small laptop, and a narrow window in one column', async ({ page }) => {
    await loadGroove(page, '/index.html');
    for (const [width, height] of [
      [1280, 600],
      [560, 700],
    ]) {
      await page.setViewportSize({ width, height });
      await page.keyboard.press('?');
      const card = await page.locator('.shortcutSheetCard').boundingBox();
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(width);
      expect(card.y + card.height).toBeLessThanOrEqual(height);
      await page.keyboard.press('Escape');
    }
  });
});
test.describe('note grid help on touch screens', () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true });
  test('on a tablet the legend speaks of taps and fits the screen', async ({ page }) => {
    await loadGroove(page, '/index.html');
    await page.tap('#gridHelpButton');
    await expect(page.locator('#gridHelp')).toContainText('Double-tap a note');
    await expect(page.locator('.gridHelpShortcuts')).toHaveCount(0); // (no keyboard, no shortcuts line)
    const legend = await page.locator('#gridHelp').boundingBox();
    expect(legend.y).toBeGreaterThanOrEqual(0);
    expect(legend.y + legend.height).toBeLessThanOrEqual(768);
  });

  test('held sideways: there is no ? (the grid gets the room)', async ({ page }) => {
    await page.setViewportSize({ width: 852, height: 393 });
    await loadGroove(page, '/index.html');
    await expect(page.locator('#gridHelpButton')).toBeHidden();
  });
});

test.describe('subdivision sidebar: More', () => {
  test('1/8, 1/16 and their triplets show; More opens the rest, is remembered, and the selected one always shows', async ({
    page,
  }) => {
    await loadGroove(page, '/index.html');
    for (const d of [8, 12, 16, 24]) await expect(page.locator('#sideDivision' + d)).toBeVisible();
    await expect(page.locator('#sideDivision28')).toBeHidden();
    await page.click('#sideMore');
    await expect(page.locator('#sideMore')).toHaveAttribute('aria-expanded', 'true');
    await page.click('#sideDivision28');
    await expect(page.locator('#sideDivision28')).toHaveClass(/selected/);
    await page.click('#sideMore'); // Less
    await expect(page.locator('#sideDivision28')).toBeVisible(); // the selected one stays
    await expect(page.locator('#sideDivision20')).toBeHidden();
    await page.click('#sideMore');
    await page.reload();
    await page.waitForSelector('#svgTarget svg');
    await expect(page.locator('#sideMore')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#sideDivision20')).toBeVisible();
  });
});

test.describe('bottom row', () => {
  test('Toms, Stickings, Download, Print, Share, then a dimmer Clear, evenly spaced', async ({
    page,
  }) => {
    for (const [width, height] of [
      [1440, 900],
      [852, 393],
    ]) {
      await page.setViewportSize({ width, height });
      await loadGroove(page, '/index.html');
      const boxes = await page.evaluate(() =>
        [
          'bottomToms',
          'bottomStickings',
          'bottomDownload',
          'bottomPrint',
          'bottomShare',
          'bottomClear',
        ].map((id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { left: Math.round(r.left), width: Math.round(r.width), top: Math.round(r.top) };
        })
      );
      const lefts = boxes.map((b) => b.left);
      expect(lefts, `at ${width}px`).toEqual([...lefts].sort((a, b) => a - b)); // in this order
      expect(new Set(boxes.map((b) => b.top)).size, `one line at ${width}px`).toBe(1);
      const steps = lefts.slice(1).map((l, i) => l - lefts[i]);
      expect(Math.max(...steps) - Math.min(...steps), `even at ${width}px`).toBeLessThanOrEqual(1);
    }
    const colour = (id) =>
      page.evaluate((id) => getComputedStyle(document.getElementById(id)).color, id);
    expect(await colour('bottomClear')).not.toBe(await colour('bottomShare'));
  });
});

test.describe('muted rows', () => {
  test('a muted row ends with a quiet speaker-off icon, its notes fade back, and the icon unmutes it', async ({
    page,
  }) => {
    await page.evaluate(() => window.myGrooveWriter.muteInstrument('snare', 1, true));
    const button = page.locator('#unmutesnareButton1');
    await expect(button.locator('.muteIcon svg')).toBeVisible();
    await expect(page.locator('.fa-ban')).toHaveCount(0); // not the old red "no" sign
    const opacity = (selector) =>
      page.evaluate((s) => getComputedStyle(document.querySelector(s)).opacity, selector);
    expect(await opacity('#snare0')).toBe('0.28');
    expect(await opacity('#kick0')).toBe('1'); // the other rows are untouched
    await button.click();
    await expect(button).toBeHidden();
    expect(await opacity('#snare0')).toBe('1');
  });
});

test.describe('fixes from the bug hunt', () => {
  const TWO_BARS =
    '?TimeSig=4/4&Div=16&Tempo=240&Measures=2&H=|x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|' +
    '&S=|----O-------O---|----O-------O---|&K=|o-------o-------|o-------o-------|';

  test('a % or a $ in the title, author and comment shows on the sheet music', async ({ page }) => {
    await loadGroove(
      page,
      grooveUrl(GROOVE + '&Title=100%25%20Funk&Author=%241%20Band&Comments=At%2050%25%20speed')
    );
    const texts = await page.locator('#svgTarget text').allTextContents();
    expect(texts).toEqual(expect.arrayContaining(['100% Funk', '$1 Band', 'At 50% speed']));
  });

  // the count-in is one bar, whatever the length of the groove: it lit two bars at double speed (beats 1 and 3 of
  // each), and the full-screen count said 1, 3, 1, 3
  for (const [name, query] of [
    ['one bar', '?TimeSig=4/4&Div=16&Tempo=240&Measures=1&H=|x-x-x-x-x-x-x-x-|'],
    ['two bars', TWO_BARS],
    ['a permutation', GROOVE.replace('Tempo=80', 'Tempo=240') + '&Perm=kick&PermOpts=T1234'],
  ]) {
    test(`the count-in counts and lights the first bar's beats: ${name}`, async ({ page }) => {
      await loadGroove(page, grooveUrl(query));
      await page.waitForSelector('[id^="midiPlayImage"].Stopped');
      const seen = await page.evaluate(async () => {
        const writer = window.myGrooveWriter;
        const gu = writer.myGrooveUtils;
        writer.metronomeOptionsMenuPopupClick('CountIn');
        writer.openCountScreen();
        const seen = { countIn: [], groove: [] };
        const showBeat = writer.countScreenNotePlaying;
        writer.countScreenNotePlaying = function (type) {
          showBeat.apply(this, arguments);
          if (type === 'clear' || type === 'complete') return;
          const list = gu.countInGrooveBars ? seen.countIn : seen.groove;
          // (the sheet music lights right after this)
          queueMicrotask(() => {
            const cell = [...document.querySelectorAll('[id^="bg-highlight"]')].filter(
              (el) => el.style.background && el.style.background !== 'transparent'
            );
            const now = [
              document.getElementById('countScreenBeat').textContent,
              cell.map((el) => Number(el.id.replace('bg-highlight', ''))).join(),
              document.querySelectorAll('#svgTarget .highlighted').length > 0
                ? gu.abcNoteNumCurrentlyHighlighted
                : 'none',
            ].join(' ');
            if (list[list.length - 1] !== now) list.push(now);
          });
        };
        gu.startMIDI_playback();
        for (let i = 0; i < 100 && seen.groove.length < 9; i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
        gu.stopMIDI_playback();
        return seen;
      });
      // the count, the place lit in the grid, the note lit on the sheet music (1/8 or 1/16 notes written)
      const notesPerBeat = name === 'a permutation' ? 4 : 2;
      expect(seen.countIn).toEqual(
        [0, 1, 2, 3].map((beat) => `${beat + 1} ${beat * 4} ${beat * notesPerBeat}`)
      );
      // then the groove, from its start
      expect(seen.groove[0]).toBe('1 0 0');
      expect(seen.groove).toContain(`2 4 ${notesPerBeat}`);
    });
  }

  test('the accent grid on 1/8 triplets writes and plays three notes a beat', async ({ page }) => {
    const accentGrid = async (division) => {
      const row = 'x'.repeat(division);
      await loadGroove(
        page,
        grooveUrl(`?TimeSig=4/4&Div=${division}&Measures=1&Perm=snare&PermOpts=A.S1&H=|${row}|`)
      );
      return page.evaluate(() => {
        const abc = document.getElementById('ABCsource').value;
        return {
          groups: abc.match(/\(\d+:\d+:\d+/g),
          ghosts: abc.split('!(.!!).!').length - 1,
          accents: abc.split('!accent!').length - 1,
        };
      });
    };
    // one accent and two ghost notes a beat, and as many notes as the 3 over them says
    expect(await accentGrid(12)).toEqual({
      groups: Array(4).fill('(3:3:3'),
      ghosts: 8,
      accents: 4,
    });
    // 1/16 triplets keep the ghost notes on every note
    expect(await accentGrid(24)).toEqual({
      groups: Array(4).fill('(6:6:6'),
      ghosts: 20,
      accents: 4,
    });
  });

  test('unticking "1" under Triples takes its bar away', async ({ page }) => {
    await loadGroove(page, grooveUrl(GROOVE + '&Perm=kick&PermOpts=T1234'));
    const bars = () => page.evaluate(() => window.myGrooveWriter.countScreenState().barsInPass);
    expect(await bars()).toBe(4);
    await page.click('label[for="PermuationOptionsTriples_sub1"]');
    expect(await bars()).toBe(3);
  });

  test('a blank groove from Templates has no muted rows; a new subdivision keeps them', async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    const mute = page.locator('#unmutesnareButton1');
    await page.evaluate(() => window.myGrooveWriter.muteInstrument('snare', 1, true));
    await page.evaluate(() => window.myGrooveWriter.changeDivision(8));
    await expect(mute).toBeVisible();
    await page.evaluate(() => window.myGrooveWriter.startBlankGroove(2));
    await expect(mute).toBeHidden();
  });

  test('going back to a kit while another is being put in plays the kit chosen', async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    await page.waitForSelector('[id^="midiPlayImage"].Stopped');
    const swaps = await page.evaluate(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const standard = window.MIDI.Soundfont.gunshot;
      const audio = window.MIDI.WebAudio;
      const reload = audio.reloadInstrument;
      const swaps = [];
      audio.reloadInstrument = function (instrument, callback) {
        const kit = window.MIDI.Soundfont.gunshot === standard ? 'standard' : 'jazz';
        // decoding takes its time, as on a phone
        reload.call(audio, instrument, async (ok) => {
          await wait(300);
          swaps.push(kit);
          callback(ok);
        });
      };
      window.myGrooveWriter.setDrumKit('jazz');
      while (window.MIDI.Soundfont.gunshot === standard) await wait(5);
      window.myGrooveWriter.setDrumKit('standard');
      for (let i = 0; i < 60 && swaps[swaps.length - 1] !== 'standard'; i++) await wait(50);
      return swaps;
    });
    expect(swaps).toContain('jazz');
    expect(swaps[swaps.length - 1]).toBe('standard');
  });

  test('of two reloads of the sounds at once, the last one stays', async ({ page }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    await page.waitForSelector('[id^="midiPlayImage"].Stopped');
    const heard = await page.evaluate(async () => {
      const { MIDI } = window;
      const sound = MIDI.Soundfont.gunshot;
      const one = (key) => ({ C4: sound[key] });
      const keys = Object.keys(sound).filter((key) => sound[key]);
      const ctx = MIDI.Player.ctx;
      const decode = ctx.decodeAudioData;
      const delays = [200, 0]; // the first reload finishes last
      ctx.decodeAudioData = function (data, ok, failed) {
        const delay = delays.shift() || 0;
        return decode.call(ctx, data, (buffer) => setTimeout(() => ok(buffer), delay), failed);
      };
      const reload = (soundfont) => {
        MIDI.Soundfont.gunshot = soundfont;
        return new Promise((done) => MIDI.WebAudio.reloadInstrument('gunshot', done));
      };
      const first = keys[0];
      const last = keys.find((key) => sound[key].length !== sound[first].length);
      await Promise.all([reload(one(first)), reload(one(last))]);
      // what note C4 plays now, by its length
      const played = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () {
        played.push(this.buffer.duration);
        return start.apply(this, arguments);
      };
      MIDI.noteOn(9, MIDI.keyToNote.C4, 100, 0);
      await reload(one(last));
      MIDI.noteOn(9, MIDI.keyToNote.C4, 100, 0);
      await reload(one(first));
      MIDI.noteOn(9, MIDI.keyToNote.C4, 100, 0);
      return played;
    });
    expect(heard[0]).toBe(heard[1]);
    expect(heard[0]).not.toBe(heard[2]);
  });

  test('a reload of the sounds that fails leaves the one before it in place, and each says how it went', async ({
    page,
  }) => {
    await loadGroove(page, grooveUrl(GROOVE));
    await page.waitForSelector('[id^="midiPlayImage"].Stopped');
    const result = await page.evaluate(async () => {
      const { MIDI } = window;
      const kit = MIDI.Soundfont.gunshot;
      const reload = (soundfont) => {
        MIDI.Soundfont.gunshot = soundfont;
        return new Promise((done) => MIDI.WebAudio.reloadInstrument('gunshot', done));
      };
      // Mike's numbers going in (a note the kit has no sound for), then a kit that can't be decoded
      const snare = kit.D2;
      const broken = 'data:audio/ogg;base64,' + btoa('not a sound at all');
      const said = await Promise.all([reload({ Gb5: snare }), reload({ D2: broken })]);
      let played = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () {
        played++;
        return start.apply(this, arguments);
      };
      MIDI.noteOn(9, MIDI.keyToNote.Gb5, 100, 0);
      const numberPlays = played === 1;
      // and the next reload still works
      const next = await reload(kit);
      return { said, numberPlays, next };
    });
    expect(result).toEqual({ said: [true, false], numberPlays: true, next: true });
  });
});

test.describe('the K sticking', () => {
  test('comes after R/L, shows on the sheet music and is kept by the link', async ({ page }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|oo--oo--oo--oo--|&K=|--oo--oo--oo--oo|&Stickings=|RL--------------|'
    );
    await page.waitForSelector('#svgTarget svg');
    const letters = () =>
      page.$$eval('#svgTarget svg text', (texts) =>
        texts
          .map((t) => t.textContent.trim())
          .filter((t) => /^(R|L|R\/L|K|1|2)$/.test(t))
          .join(' ')
      );
    // the letters cover one another in the cell: click the cell itself
    const step = () => page.locator('#sticking4').click();
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await step();
      seen.push((await letters()).replace(/^R L ?/, ''));
    }
    expect(seen).toEqual(['R', 'L', 'R/L', 'K', '2', '']);
    for (let i = 0; i < 4; i++) await step();
    expect(page.url()).toContain('Stickings=|RL--K');
    await page.reload();
    await page.waitForSelector('#svgTarget svg');
    expect(await letters()).toBe('R L K');
    await expect(page.locator('#sticking_kick4')).toHaveCSS('color', 'rgb(242, 244, 247)');
  });
});
