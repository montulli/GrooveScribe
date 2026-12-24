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

  test('Share & Export lists share, print and the three downloads', async ({ page }) => {
    await openGroup(page, 'shareExportAnchor');
    expect(await visibleEntries(page, 'shareExportContextMenu')).toEqual([
      'Share link',
      'Print',
      'Download SVG images',
      'Download PNG images',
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
    await expect(page.locator('#metronomeOptionsContextMenu')).toBeHidden({ timeout: 1500 });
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

test.describe('Book page', () => {
  test('keeps pages together as a book: thumbnails, moving, one PDF of every page, a book link', async ({
    page,
    browser,
  }) => {
    page.on('dialog', (d) => d.accept());
    const newPage = async (title) => {
      await page.keyboard.press('Control+Alt+KeyB');
      await page.fill('#bookTitle', 'Groove Essentials');
      await page.fill('#bookPageTitle', title);
      await page.click('#bookPageModal [data-count="4"]');
      await page.click('#bookPageStart');
      await page.click('#kick0');
    };
    await newPage('One');
    await newPage('Two');
    await page.click('#bookBarPreview');
    await expect(page.locator('.bookThumbName')).toHaveText(['1. One', '2. Two']);
    await expect(page.locator('.bookThumb.on')).toHaveAttribute('data-page', '1');
    await expect(page.locator('.bookPagesTitle')).toHaveText('Groove Essentials');
    // a tap on another page opens it
    await page.click('.bookThumb[data-page="0"] img');
    await expect(page.locator('.bookSheetTitle')).toHaveText('One');
    // move it down
    await page.click('.bookThumb.on [data-move="1"]');
    await expect(page.locator('.bookThumbName')).toHaveText(['1. Two', '2. One']);
    // its page number follows: page 2, an even page, has it at the left (outside corners, Mike's pick)
    await expect(page.locator('.bookSheet .bookPageNum')).toHaveText('2');
    await expect(page.locator('.bookSheet .bookPageNum')).toHaveClass(/left/);
    await page.click('.bookThumb[data-page="0"] img');
    await expect(page.locator('.bookSheet .bookPageNum')).toHaveText('1');
    await expect(page.locator('.bookSheet .bookPageNum')).not.toHaveClass(/left/);
    // every page in one print
    await page.evaluate(() => {
      window.print = () => {};
    });
    const framesBefore = page.frames().length;
    await page.click('#bookPreviewBook');
    await expect.poll(() => page.frames().length).toBeGreaterThan(framesBefore);
    const frame = page.frames()[page.frames().length - 1];
    await expect
      .poll(async () => (await frame.content()).match(/<svg[^>]*width="2550"/g)?.length)
      .toBe(2);
    // the book link opens the whole book in a fresh browser
    const code = await page.evaluate(() => window.bookLinkForTests());
    const fresh = await browser.newContext();
    const other = await fresh.newPage();
    await other.goto('/index.html?BookAll=' + code);
    await other.click('#bookBarPreview');
    await expect(other.locator('.bookThumbName')).toHaveText(['1. Two', '2. One']);
    await fresh.close();
  });

  test('writes numbered exercises one at a time, keeping each, and picks up after a reload', async ({
    page,
  }) => {
    // not in the menu: only the shortcut opens it, and not while typing in a box
    await expect(page.locator('#bookPageItem')).toHaveCount(0);
    await page.click('#hamburgerButton');
    await page.click('#grooveSetupItem');
    await page.click('#tuneTitle');
    await page.keyboard.press('Control+Alt+KeyB');
    await expect(page.locator('#bookPageModal')).not.toHaveClass(/open/);
    await page.click('#grooveSetupModalCancel');

    const state = () =>
      page.evaluate(() => {
        const q = new URL(location.href).searchParams;
        return {
          on: document.querySelector('.bookChip.on')?.textContent,
          exercise: q.get('Exercise'),
          kick: q.get('K'),
        };
      });
    await page.keyboard.press('Control+Alt+KeyB'); // the hidden shortcut
    await page.fill('#bookPageTitle', 'Sixteenth-Note Grooves');
    // Mike's defaults: 6 staffs, 1 bar a line
    await expect(page.locator('#bookPageModal [data-count="6"]')).toHaveClass(/on/);
    await expect(page.locator('#bookPageModal [data-bars="1"]')).toHaveClass(/on/);
    await page.click('#bookPageModal [data-bars="2"]');
    await page.click('#bookPageStart');
    await expect(page.locator('#bookBar')).toBeVisible();
    await expect(page.locator('#bookBarTitle')).toHaveText('Sixteenth-Note Grooves');
    await expect(page.locator('.bookChip')).toHaveCount(6);
    const blank = '|' + '-'.repeat(16) + '|' + '-'.repeat(16) + '|';
    expect(await state()).toEqual({ on: '1', exercise: '1', kick: blank }); // a blank 2-bar exercise

    await page.click('#kick0');
    const first = (await state()).kick;
    await page.click('.bookChip[data-exercise="2"]');
    expect(await state()).toEqual({ on: '2', exercise: '2', kick: blank });
    await page.click('#kick4');
    const second = (await state()).kick;
    await page.click('.bookChip[data-exercise="1"]');
    expect(await state()).toEqual({ on: '1', exercise: '1', kick: first });

    await page.reload();
    await expect(page.locator('#bookBar')).toBeVisible();
    await page.click('.bookChip[data-exercise="2"]');
    expect(await state()).toEqual({ on: '2', exercise: '2', kick: second });

    // Done hides the strip; the menu's Continue brings the page back where it was
    await page.click('#bookBarDone');
    await expect(page.locator('#bookBar')).toBeHidden();
    await page.keyboard.press('Control+Alt+KeyB'); // the hidden shortcut
    await expect(page.locator('#bookPageTitle')).toHaveValue('Sixteenth-Note Grooves');
    await page.click('#bookPageContinue');
    expect(await state()).toEqual({ on: '2', exercise: '2', kick: second });

    // the page preview: every staff, the written ones drawn, all one width; a tap on a line edits it
    await page.click('#bookBarPreview');
    await expect(page.locator('#bookPreview')).toBeVisible();
    await expect(page.locator('.bookSheetTitle')).toHaveText('Sixteenth-Note Grooves');
    await expect(page.locator('.bookLine')).toHaveCount(6);
    // Mike's logo mark, centred at the bottom of the page
    await expect(page.locator('.bookSheet .bookMark circle')).toHaveCount(11);
    await expect(page.locator('.bookLine svg')).toHaveCount(2);
    await expect(page.locator('.bookEmpty')).toHaveCount(4);
    const widths = await page
      .locator('.bookLineMusic')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    expect(new Set(widths).size).toBe(1);
    // the page as one picture, and as a link that opens it anywhere
    const [picture] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#bookPreviewPicture'),
    ]);
    expect(picture.suggestedFilename()).toBe('Sixteenth-Note Grooves.png');
    const link = await page.evaluate(
      () => location.origin + location.pathname + '?Book=' + window.bookPageLinkForTests()
    );
    const other = await page.context().browser().newContext();
    const fresh = await other.newPage();
    await fresh.goto(link);
    await expect(fresh.locator('#bookBarTitle')).toHaveText('Sixteenth-Note Grooves');
    await expect(fresh.locator('.bookChip')).toHaveCount(6);
    expect(new URL(fresh.url()).searchParams.get('K')).toBe(first);
    await other.close();

    await page.click('.bookLine[data-exercise="1"]');
    await expect(page.locator('#bookPreview')).toBeHidden();
    expect(await state()).toEqual({ on: '1', exercise: '1', kick: first });

    // 1 bar a line: the next new exercise starts 1 bar long; and a page of 4 staffs
    await page.keyboard.press('Control+Alt+KeyB'); // the hidden shortcut
    await page.click('#bookPageModal [data-bars="1"]');
    await page.click('#bookPageModal [data-count="4"]');
    await page.click('#bookPageContinue');
    await expect(page.locator('.bookChip')).toHaveCount(4);
    await page.click('.bookChip[data-exercise="3"]');
    expect(new URL(page.url()).searchParams.get('Measures')).toBe('1');
  });

  // ---- a page with written exercises, each told from the others by its second kick
  const kick = (n) => 'o' + '-'.repeat(n) + 'o' + '-'.repeat(14 - n);
  const exercise = (n, extra = '') =>
    `?TimeSig=4/4&Div=16${extra}&Exercise=${n}&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|${kick(n)}|`;
  const openBook = async (page, pages, current = 0) => {
    await page.goto('/gscribe_help.html'); // (the editor saves the book it has when it is left)
    await page.evaluate((book) => window.localStorage.setItem('gsBook', JSON.stringify(book)), {
      title: '',
      current,
      pages,
    });
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageContinue');
  };
  const openPage = (page, { count = 6, written = count, current = 1, extra = () => '' }) => {
    const exercises = {};
    for (let n = 1; n <= written; n++) exercises[n] = exercise(n, extra(n));
    return openBook(page, [
      { title: 'Kicks', subtitle: '', count, bars: 1, current, active: true, exercises },
    ]);
  };
  // which exercise is in each place on the page being worked on (0: a blank one)
  const places = (page) =>
    page.evaluate(() => {
      const book = JSON.parse(window.localStorage.getItem('gsBook'));
      const { exercises, count } = book.pages[book.current];
      return Array.from({ length: count }, (_, i) => {
        const kicks = new URLSearchParams(exercises[i + 1] || '').get('K') || '';
        return Math.max(0, kicks.replace(/\|/g, '').indexOf('o', 1) - 1);
      }).join('');
    });
  const onScreen = (page) =>
    page.evaluate(() => {
      const link = new URL(location.href).searchParams;
      return {
        chip: document.querySelector('.bookChip.on').textContent,
        number: link.get('Exercise'),
        kick: link.get('K').replace(/\|/g, ''),
      };
    });
  const chip = (n) => `.bookChip[data-exercise="${n}"]`;
  const line = (n) => `.bookLine[data-exercise="${n}"] .bookLineMusic`;
  const drag = async (page, from, to, beforeLettingGo) => {
    const a = await page.locator(from).boundingBox();
    const b = await page.locator(to).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    if (beforeLettingGo) await beforeLettingGo();
    await page.mouse.up();
  };

  test('a blank exercise can start from the one before it, without its note; Undo makes it blank again', async ({
    page,
  }) => {
    await openPage(page, {
      written: 5,
      extra: (n) => (n === 5 ? '&Title=Five&Comments=Watch%20the%20a' : ''),
    });
    const copy = page.locator('#bookBarCopy');
    await expect(copy).toBeHidden(); // exercise 1 has notes
    await page.click(chip(6));
    await expect(copy).toHaveText('Copy exercise 5');
    await copy.click();
    expect(await onScreen(page)).toEqual({ chip: '6', number: '6', kick: kick(5) });
    const link = new URL(page.url()).searchParams;
    expect([link.get('Title'), link.get('Comments')]).toEqual([null, null]); // they are about 5
    await expect(copy).toBeHidden();
    await page.keyboard.press('Control+z');
    expect(await onScreen(page)).toEqual({ chip: '6', number: '6', kick: '-'.repeat(16) });
    await expect(copy).toBeVisible();
    await page.click('#kick3'); // or the first note by hand
    await expect(copy).toBeHidden();
  });

  test('a number dragged to another place moves its exercise; the one on screen keeps its Undo', async ({
    page,
  }) => {
    await openPage(page, { current: 4 });
    await page.click('#kick15');
    const edited = kick(4).slice(0, 15) + 'o';
    await drag(page, chip(4), chip(2), async () => {
      await expect(page.locator(chip(4))).toHaveClass(/dragged/);
    });
    expect(await places(page)).toBe('142356');
    expect(await onScreen(page)).toEqual({ chip: '2', number: '2', kick: edited });
    await page.keyboard.press('Control+z'); // takes back the note, not the number
    expect(await onScreen(page)).toEqual({ chip: '2', number: '2', kick: kick(4) });
    // one that isn't on screen, over the one that is
    await drag(page, chip(6), chip(1));
    expect(await places(page)).toBe('614235');
    expect(await onScreen(page)).toEqual({ chip: '3', number: '3', kick: kick(4) });
    // Esc puts it back, and letting go then is no click on it
    await drag(page, chip(1), chip(5), () => page.keyboard.press('Escape'));
    expect(await places(page)).toBe('614235');
    expect((await onScreen(page)).chip).toBe('3');
    // a click is still a click, and the page picks up there after a reload
    await page.click(chip(5));
    expect(await onScreen(page)).toEqual({ chip: '5', number: '5', kick: kick(3) });
    await page.reload();
    await expect(page.locator('.bookChip.on')).toHaveText('5');
    expect(await places(page)).toBe('614235');
  });

  test('a line dragged in the preview moves its exercise, a blank one too; a click still opens it', async ({
    page,
  }) => {
    await openPage(page, { written: 5, current: 3 });
    await page.click('#bookBarPreview');
    await drag(page, line(3), line(2));
    expect(await places(page)).toBe('132450');
    await expect(page.locator('#bookPreviewBack')).toHaveText('Back to exercise 2');
    await drag(page, line(6), line(1));
    expect(await places(page)).toBe('013245');
    await expect(page.locator('.bookLineMusic').first()).toHaveClass(/empty/);
    // Esc puts a line back without closing the preview
    await drag(page, line(2), line(5), () => page.keyboard.press('Escape'));
    expect(await places(page)).toBe('013245');
    await expect(page.locator('#bookPreview')).toBeVisible();
    await page.click(line(5));
    await expect(page.locator('#bookPreview')).toBeHidden();
    expect(await onScreen(page)).toEqual({ chip: '5', number: '5', kick: kick(4) });
  });

  test('Duplicate adds a copy right after the page and opens it; changing it leaves the original', async ({
    page,
  }) => {
    await openPage(page, { extra: (n) => (n === 2 ? '&Comments=Slowly' : '') });
    const pages = () =>
      page.evaluate(() => JSON.parse(window.localStorage.getItem('gsBook')).pages);
    await page.click('#bookBarPreview');
    const [original] = await pages();
    await page.click('[data-duplicate]');
    await expect(page.locator('.bookThumbName')).toHaveText(['1. Kicks', '2. Kicks']);
    await expect(page.locator('.bookThumb.on')).toHaveAttribute('data-page', '1');
    await expect(page.locator('.bookSheet .bookPageNum')).toHaveText('2');
    expect((await pages())[1].exercises).toEqual(original.exercises);
    await page.click(line(2));
    await page.click('#kick15');
    await page.click('#bookBarPreview');
    const [first, second] = await pages();
    expect(first.exercises).toEqual(original.exercises);
    expect(second.exercises[2]).not.toBe(original.exercises[2]);
  });

  // the page as Print / PDF hands it to the printer (or the whole book, by its own button)
  const printed = async (page, button = '#bookPreviewPrint') => {
    const before = page.frames().length;
    await page.click(button);
    await expect.poll(() => page.frames().length).toBeGreaterThan(before);
    const frame = page.frames()[page.frames().length - 1];
    await frame.waitForSelector('svg');
    return frame;
  };

  test("an exercise's comment is a note under its staff, on screen and on paper", async ({
    page,
  }) => {
    const long =
      'Play this with the click on 2 and 4 only, then on the "a" of every beat, and keep it slow & <steady> all the way';
    const notes = { 1: 'Watch the & of 2', 3: long };
    await openPage(page, {
      count: 4,
      extra: (n) =>
        '&Stickings=|R-L-R-L-R-L-R-L-|' +
        (notes[n] ? '&Comments=' + encodeURIComponent(notes[n]) : ''),
    });
    await page.click('#bookBarPreview');
    await expect(page.locator('.bookNote')).toHaveText([notes[1], long]);
    const under = await page.evaluate(() => {
      const music = document.querySelector('.bookLineMusic');
      const staff = [...music.querySelectorAll('path')].find((p) =>
        /h\d{3}/.test(p.getAttribute('d') || '')
      );
      return (
        music.querySelector('.bookNote').getBoundingClientRect().top -
        staff.getBoundingClientRect().bottom
      );
    });
    expect(under).toBeGreaterThan(0);
    await expect(page.locator('.bookNote').first()).toHaveCSS('font-style', 'italic');
    // the comment on screen in the editor is grey: the page's sticking letters stay black, as they print
    const letters = (frame, sheet) =>
      frame.evaluate(
        (sheet) =>
          [...document.querySelectorAll(sheet + ' svg text')]
            .filter((t) => /^[RL]$/.test(t.textContent))
            .map((t) => window.getComputedStyle(t).fill + window.getComputedStyle(t).font),
        sheet
      );
    const onPage = await letters(page, '#bookSheet');
    expect(onPage).toHaveLength(32);
    expect(onPage[0]).toContain('rgb(0, 0, 0)');
    const frame = await printed(page);
    expect(await letters(frame, 'body')).toEqual(onPage);
    // on paper: the short note on one line, the long one broken where it was on screen
    const lines = await frame.evaluate(() =>
      [...document.querySelectorAll('body > svg > text[fill="#6e6e73"]')].map((t) => t.textContent)
    );
    expect(lines[0]).toBe(notes[1]);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.slice(1).join('')).toBe(long);
    // in italics, which nothing else on the page is
    const italics = await frame.evaluate(() =>
      [...document.querySelectorAll('body > svg > text[font-style="italic"]')].map(
        (t) => t.textContent
      )
    );
    expect(italics).toEqual(lines);
  });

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

  test("the browser checks the spelling of everything that prints, but not of the author's name", async ({
    page,
  }) => {
    for (const id of [
      'tuneTitle',
      'tuneComments',
      'bookTitle',
      'bookPageTitle',
      'bookPageSubtitle',
    ])
      await expect(page.locator('#' + id)).toHaveAttribute('spellcheck', 'true');
    expect(await page.locator('#tuneAuthor').getAttribute('spellcheck')).toBeNull();
    await openPage(page, {});
    await page.click('#bookBarPreview');
    for (const head of ['.bookSheetTitle', '.bookSheetSub'])
      await expect(page.locator(head)).toHaveAttribute('spellcheck', 'true');
    await page.getByText('+ New chapter').click();
    await expect(page.locator('.bookChapterField')).toHaveAttribute('spellcheck', 'true');
  });

  test('the staffs line up at both ends and are the same distance apart, notes or not', async ({
    page,
  }) => {
    // exercise 5's drawing is a little taller than the others (a second beam under an accent)
    const long =
      'Start slowly and only speed up once it feels easy. Count out loud the whole time, too';
    const notes = { 1: 'Steady', 4: long + ', and listen to the kick' };
    const staffs = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.bookLineMusic path')]
          .filter((path) => /h\d{3}/.test(path.getAttribute('d')))
          .map((path) => path.getBoundingClientRect())
          .map((r) => ({ left: r.left, right: r.right, top: r.top }))
      );
    const spread = (values) => Math.max(...values) - Math.min(...values);
    for (const extra of [
      () => '',
      (n) => (notes[n] ? '&Comments=' + encodeURIComponent(notes[n]) : ''),
    ]) {
      await openPage(page, { extra });
      await page.click('#bookBarPreview');
      const lines = await staffs();
      expect(lines).toHaveLength(6);
      expect(spread(lines.map((l) => l.left))).toBeLessThan(0.3);
      expect(spread(lines.map((l) => l.right))).toBeLessThan(0.3);
      expect(spread(lines.slice(1).map((l, i) => l.top - lines[i].top))).toBeLessThan(0.5);
    }
    // the long note keeps clear of the exercise under it
    const clear = await page.evaluate(() => {
      const note = document.querySelectorAll('.bookNote')[1].getBoundingClientRect();
      const next = [...document.querySelectorAll('.bookLine')[4].querySelectorAll('svg path')];
      const drawn = next.map((p) => p.getBoundingClientRect()).filter((r) => r.width || r.height);
      return Math.min(...drawn.map((r) => r.top)) - note.bottom;
    });
    expect(clear).toBeGreaterThan(5);
  });

  test('a page too full for the paper is drawn closer, to stay one letter page clear of the logo', async ({
    page,
  }) => {
    const layout = () =>
      page.evaluate(() => {
        const sheet = document.querySelector('#bookSheet').getBoundingClientRect();
        const logo = document.querySelector('.bookMark').getBoundingClientRect().top;
        const lines = [...document.querySelectorAll('.bookLineMusic')].map((music) => {
          const parts = [...music.querySelectorAll('path, use, text, .bookNote')]
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.width || r.height);
          return {
            top: Math.min(...parts.map((r) => r.top)),
            bottom: Math.max(...parts.map((r) => r.bottom)),
          };
        });
        return {
          letter: Math.abs(sheet.height / sheet.width - 11 / 8.5) < 0.005,
          apart: lines.slice(1).every((l, i) => l.top > lines[i].bottom),
          overLogo: lines[lines.length - 1].bottom < logo,
          closer: Boolean(document.querySelector('.bookSheetLines.full')),
        };
      });
    const fits = { letter: true, apart: true, overLogo: true };
    await openPage(page, { count: 8 });
    await page.click('#bookBarPreview');
    expect(await layout()).toEqual({ ...fits, closer: false }); // 8 plain lines have the room
    await openPage(page, {
      count: 8,
      extra: () =>
        '&Stickings=|R-L-R-L-R-L-R-L-|&T1=|o---------------|&Comments=Keep%20the%20foot%20steady',
    });
    await page.click('#bookBarPreview');
    expect(await layout()).toEqual({ ...fits, closer: true });
  });

  test('an exercise of four bars prints both of its lines, no accent cut off', async ({ page }) => {
    const four = (row) => '|' + (row + '|').repeat(4);
    await page.evaluate(
      (query) =>
        window.localStorage.setItem(
          'gsBook',
          JSON.stringify({
            title: '',
            current: 0,
            pages: [
              {
                title: 'Four',
                subtitle: '',
                count: 4,
                bars: 2,
                current: 1,
                active: true,
                exercises: { 1: query },
              },
            ],
          })
        ),
      `?TimeSig=4/4&Div=16&Exercise=1&Tempo=80&Measures=4&H=${four('x-x-x-x-x-x-x-x-')}&S=${four('----O-------O---')}&K=${four(kick(3))}`
    );
    await page.goto('/index.html');
    await page.waitForSelector('#svgTarget svg');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageContinue');
    await page.click('#bookBarPreview');
    // (the second line's accents, raised with their beams, go a little past the top of its drawing)
    const drawings = (frame, selector) =>
      frame.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)].map(
            (svg) => window.getComputedStyle(svg).overflow
          ),
        selector
      );
    expect(await drawings(page, '.bookLineMusic svg')).toEqual(['visible', 'visible']);
    const frame = await printed(page);
    const music = 'body > svg > svg:not(:has(circle))'; // (the logo has circles)
    expect(await drawings(frame, music)).toEqual(['visible', 'visible']);
  });

  // ---- chapters (Mike's camp books: Day 1, Day 2 ...; his pick, option C: the day's name at the foot of its pages)
  const written = (title) => ({
    title,
    subtitle: '',
    count: 4,
    bars: 1,
    current: 1,
    active: true,
    exercises: { 1: exercise(1) },
  });
  const day = (title) => ({ ...written(title), exercises: {}, chapter: true });
  const heading = (page, name) => page.locator('.bookChapterFold', { hasText: name });
  const thumb = (page, name) => page.locator('.bookThumb', { hasText: name }).locator('img');
  // the open day's three dots, and one of the tools they bring out
  const dots = (page) => page.click('.bookChapterMore');
  const tool = (page, what) => page.click(`.bookChapterTools [data-chapter-do="${what}"]`);
  // what is at the foot of the page: its number and its day
  const expectFoot = async (page, number, name) => {
    await expect(page.locator('.bookSheet .bookPageNum')).toHaveText(number);
    await expect(page.locator('.bookSheet .bookPageChapter')).toHaveText(name);
  };
  // the pages in order, the start of a chapter with a # in front, and the one being worked on
  const bookNow = (page) =>
    page.evaluate(() => {
      const { pages, current } = JSON.parse(window.localStorage.getItem('gsBook'));
      return [pages.map((p) => (p.chapter ? '#' : '') + p.title).join(', '), pages[current].title];
    });

  test('+ New chapter starts a day: its name is at the foot of its pages, and the list shows a day at a time', async ({
    page,
  }) => {
    await openBook(page, [written('Kicks'), written('Ghost Notes')]);
    await page.click('#bookBarPreview');
    const names = page.locator('.bookThumbName');
    const days = page.locator('.bookChapter');
    await expect(days).toHaveCount(0); // a book without chapters is as it was
    await expect(page.locator('.bookPageChapter')).toHaveCount(0);
    // the first goes in front of the pages already written, which keep their numbers
    await page.click('#bookChapterAdd');
    await expect(page.locator('.bookChapterField')).toHaveValue('Day 1');
    await page.keyboard.press('Enter');
    await expect(names).toHaveText(['1. Kicks', '2. Ghost Notes']);
    await expectFoot(page, '1', 'Day 1');
    // the next at the end, the open one now; the page being worked on is still that one
    await page.click('#bookChapterAdd');
    await page.keyboard.press('Enter');
    await expect(days).toHaveText(['Day 12 pages', 'Day 2no pages']);
    await expect(names).toHaveCount(0);
    await expectFoot(page, '1', 'Day 1');
    // a new page goes in the day that is open
    await page.click('#bookPagesAdd');
    await page.fill('#bookPageTitle', 'Fills');
    await page.click('#bookPageStart');
    expect(await bookNow(page)).toEqual(['#Day 1, Kicks, Ghost Notes, #Day 2, Fills', 'Fills']);
    await page.click('#bookBarPreview');
    await expect(names).toHaveText(['3. Fills']);
    await expectFoot(page, '3', 'Day 2');
    // a day's name brings its pages out and folds them, and a page there opens
    await heading(page, 'Day 1').click();
    await expect(names).toHaveText(['1. Kicks', '2. Ghost Notes']);
    await expectFoot(page, '3', 'Day 2');
    await heading(page, 'Day 1').click();
    await expect(names).toHaveCount(0);
    await heading(page, 'Day 1').click();
    await thumb(page, '2. Ghost Notes').click();
    await expect(page.locator('.bookSheetTitle')).toHaveText('Ghost Notes');
    await expectFoot(page, '2', 'Day 1');
  });

  test("a day's name is typed over in the list: Enter or a click elsewhere keeps it, Esc puts it back", async ({
    page,
  }) => {
    await openBook(page, [day('Day 1'), written('Kicks'), written('Fills')], 1);
    await page.click('#bookBarPreview');
    const name = page.locator('.bookChapterName');
    const rename = async (text) => {
      await dots(page);
      await tool(page, 'name');
      await page.keyboard.type(text);
    };
    await rename('Day 1: Time and Feel');
    // (the space bar types a space here, and the note keys letters)
    expect(await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.isPlaying())).toBe(false);
    await page.keyboard.press('Enter');
    await expect(name).toHaveText('Day 1: Time and Feel');
    await expectFoot(page, '1', 'Day 1: Time and Feel');
    expect(await bookNow(page)).toEqual(['#Day 1: Time and Feel, Kicks, Fills', 'Kicks']);
    // its pages in the list have it too
    const pictures = await page.evaluate(() =>
      [...document.querySelectorAll('.bookThumb img')].map((img) =>
        decodeURIComponent(img.getAttribute('src')).includes('>Day 1: Time and Feel<')
      )
    );
    expect(pictures).toEqual([true, true]);
    // Esc puts the old name back, and leaves the preview open; an empty name isn't one
    await rename('x');
    await page.keyboard.press('Escape');
    await expect(name).toHaveText('Day 1: Time and Feel');
    await expect(page.locator('#bookPreview')).toBeVisible();
    await rename('');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await expect(name).toHaveText('Day 1: Time and Feel');
    // a click elsewhere keeps the name, and does what it always does: a page opens, or the next day starts
    await rename('Monday');
    await thumb(page, '2. Fills').click();
    await expectFoot(page, '2', 'Monday');
    expect(await bookNow(page)).toEqual(['#Monday, Kicks, Fills', 'Fills']);
    await rename('Day 1');
    await page.click('#bookChapterAdd');
    await expect(name).toHaveText('Day 1');
    await expectFoot(page, '2', 'Day 1');
    await page.keyboard.type('Day 2: Fills');
    await page.keyboard.press('Enter');
    expect(await bookNow(page)).toEqual(['#Day 1, Kicks, Fills, #Day 2: Fills', 'Fills']);
  });

  test("a page's title and subtitle are typed over on the page: Enter or a click elsewhere keeps them, Esc doesn't", async ({
    page,
  }) => {
    await openBook(page, [written('Kicks'), written('Fills')]);
    await page.click('#bookBarPreview');
    const title = page.locator('.bookSheetTitle');
    const subtitle = page.locator('.bookSheetSub');
    const heads = () =>
      page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('gsBook')).pages.map((p) => [p.title, p.subtitle])
      );
    await title.click();
    await page.keyboard.type('Kick  Variations ');
    // (the space bar types a space here)
    expect(await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.isPlaying())).toBe(false);
    await page.keyboard.press('Enter');
    await expect(title).toHaveText('Kick Variations');
    await expect(page.locator('.bookThumbName')).toHaveText(['1. Kick Variations', '2. Fills']);
    await expect(page.locator('#bookBarTitle')).toHaveText('Kick Variations');
    // Esc puts the old one back, and leaves the preview open
    await title.click();
    await page.keyboard.type('x');
    await page.keyboard.press('Escape');
    await expect(title).toHaveText('Kick Variations');
    await expect(page.locator('#bookPreview')).toBeVisible();
    // no subtitle: a grey "Add a subtitle" by the title while the mouse is there, never on paper
    await page.mouse.move(2, 2);
    await expect(subtitle).toHaveCSS('opacity', '0');
    await title.hover();
    await expect(subtitle).toHaveCSS('opacity', '1');
    // a click elsewhere keeps what was typed, and does what it always does
    await subtitle.click();
    await page.keyboard.type('Hats steady');
    await thumb(page, '2. Fills').click();
    await expect(title).toHaveText('Fills');
    expect(await heads()).toEqual([
      ['Kick Variations', 'Hats steady'],
      ['Fills', ''],
    ]);
    const printed = await page.evaluate(() =>
      [...document.querySelectorAll('.bookThumb img')].map((img) => {
        const svg = decodeURIComponent(img.getAttribute('src'));
        return [svg.includes('>Hats steady<'), svg.includes('Add a')];
      })
    );
    expect(printed).toEqual([
      [true, false],
      [false, false],
    ]);
    // a title may be taken away
    await title.click();
    await page.keyboard.press('Delete');
    await page.click('#bookPreviewBack');
    await expect(page.locator('#bookPreview')).toBeHidden();
    expect((await heads())[1]).toEqual(['', '']);
  });

  test('a day moves with its pages, the days staying in order; deleting it keeps its pages', async ({
    page,
  }) => {
    let question = '';
    page.on('dialog', (d) => {
      question = d.message();
      d.accept();
    });
    await openBook(page, [day('Day 1'), written('A'), day('Day 2: Fills'), written('B')], 1);
    await page.click('#bookBarPreview');
    await heading(page, 'Day 2').click();
    await dots(page);
    await tool(page, 'up');
    expect(await bookNow(page)).toEqual(['#Day 1: Fills, B, #Day 2, A', 'A']);
    await expectFoot(page, '2', 'Day 2');
    await expect(page.locator('.bookChapter.open')).toContainText('Day 1: Fills'); // still the open one
    // a page moved past a day's name is in that day, its number the same
    await heading(page, 'Day 2').click();
    await page.click('.bookThumb.on [data-move="-1"]');
    expect(await bookNow(page)).toEqual(['#Day 1: Fills, B, A, #Day 2', 'A']);
    await expectFoot(page, '2', 'Day 1: Fills');
    await page.click('.bookThumb.on [data-move="1"]');
    await expectFoot(page, '2', 'Day 2');
    await dots(page);
    await tool(page, 'delete');
    expect(question).toBe(
      'Delete the chapter "Day 2"? Its page stays in the book, in "Day 1: Fills".'
    );
    expect(await bookNow(page)).toEqual(['#Day 1: Fills, B, A', 'A']);
    await expect(page.locator('.bookThumbName')).toHaveText(['1. B', '2. A']);
  });

  test("the day's name prints at the foot of every page, across from its number, clear of the logo", async ({
    page,
  }) => {
    const long = 'Day 2: Ghost Notes and Linear Grooves II'; // as long as a name can be
    const pages = [day('Day 1'), written('A & <B>'), written('B'), day(long), written('C')];
    await openBook(page, [...pages, written('D')], 1);
    await page.click('#bookBarPreview');
    // the foot of the page and what it lines up with, as shares of the page
    const foot = () =>
      page.evaluate(() => {
        const sheet = document.querySelector('#bookSheet').getBoundingClientRect();
        const box = (el) => {
          const r = el.getBoundingClientRect();
          const share = (x) => ((x - sheet.left) / sheet.width) * 100;
          return { left: share(r.left), right: share(r.right), bottom: r.bottom };
        };
        const of = (selector) => box(document.querySelector(selector));
        const staff = [...document.querySelectorAll('.bookLineMusic path')].find((p) =>
          /h\d{3}/.test(p.getAttribute('d') || '')
        );
        return {
          name: of('.bookPageChapter'),
          number: of('.bookPageNum'),
          logo: of('.bookMark'),
          title: of('.bookSheetTitle'),
          staff: box(staff),
        };
      });
    const near = (a, b) => expect(Math.abs(a - b)).toBeLessThan(0.3);
    const expectLinedUp = async (pageNumber) => {
      await expect(page.locator('.bookSheet .bookPageNum')).toHaveText(String(pageNumber));
      const { name, number, logo, title, staff } = await foot();
      if (pageNumber % 2) {
        near(name.left, title.left);
        near(number.right, staff.right);
        expect(logo.left - name.right).toBeGreaterThan(1.9);
      } else {
        near(name.right, staff.right);
        expect(name.left - logo.right).toBeGreaterThan(1.9);
      }
      expect(Math.abs(name.bottom - number.bottom)).toBeLessThan(1);
    };
    await expectLinedUp(1);
    await thumb(page, '2. B').click();
    await expectLinedUp(2);
    await heading(page, 'Day 2').click();
    await thumb(page, '3. C').click();
    await expectLinedUp(3);
    await thumb(page, '4. D').click();
    await expectLinedUp(4);
    // on paper: every page once, those of a folded day too
    const frame = await printed(page, '#bookPreviewBook');
    const words = await frame.evaluate(() =>
      [...document.querySelectorAll('body > svg')].map((svg) =>
        [...svg.querySelectorAll(':scope > text')].map((t) => t.textContent)
      )
    );
    // (each page's title, its exercise's number, its own number and its day)
    expect(words).toEqual([
      ['A & <B>', '1', '1', 'Day 1'],
      ['B', '1', '2', 'Day 1'],
      ['C', '1', '3', long],
      ['D', '1', '4', long],
    ]);
  });

  test('a page put away with Done is saved again once it is opened from the list', async ({
    page,
  }) => {
    await openBook(page, [written('A')]);
    await page.click('#bookBarDone');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageStart'); // on to a new page, and back to the one put away
    await page.click('#bookBarPreview');
    await thumb(page, '1. A').click();
    await page.click('#bookPreviewBack');
    await expect(page.locator('#bookBar')).toBeVisible();
    await page.click('#kick15');
    const edited = (await onScreen(page)).kick;
    await page.click(chip(2)); // (leaving an exercise saves it)
    const saved = await page.evaluate(
      () => JSON.parse(window.localStorage.getItem('gsBook')).pages[0].exercises[1]
    );
    expect(saved).toContain('K=|' + edited + '|');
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
  test('a link opened in view mode shows no Toms or Clear all (they are for editing)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?Mode=view&TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|'
    );
    await page.waitForSelector('#svgTarget svg');
    await expect(page.locator('#bottomToms')).toBeHidden();
    await expect(page.locator('#bottomClearAll')).toBeHidden();
    await expect(page.locator('#bottomShare')).toBeVisible();
    // and edit mode shows them again
    await page.evaluate(() => window.myGrooveWriter.swapViewEditMode());
    await expect(page.locator('#bottomToms')).toBeVisible();
    await expect(page.locator('#bottomClearAll')).toBeVisible();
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

  test('the book page never saves another groove over an exercise', async ({ page }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageStart');
    await page.click('#kick0'); // exercise 1: a kick on 1
    await page.click('.bookChip[data-exercise="2"]');
    await page.click('#snare4'); // exercise 2: a snare on 2
    await page.click('.bookChip[data-exercise="1"]');
    // Undo stops at the start of exercise 1: it can't bring exercise 2's groove in
    await page.evaluate(() => {
      window.myGrooveWriter.undoCommand();
      window.myGrooveWriter.undoCommand();
    });
    const notes = () =>
      page.evaluate(() => {
        const gd = window.myGrooveWriter.grooveDataFromClickableUI();
        return [gd.kick_array.filter(Boolean).length, gd.snare_array.filter(Boolean).length];
      });
    expect(await notes()).toEqual([1, 0]);
    // the bare editor (the g logo, a bookmark) opens its starter groove: the page waits, its strip hidden
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#bookBar')).toBeHidden();
    await page.goto('/index.html?TimeSig=4/4&Div=16&H=|x-x-x-x-x-x-x-x-|'); // and a lesson link
    await page.waitForSelector('#hi-hat0');
    const exercises = await page.evaluate(
      () => JSON.parse(window.localStorage.getItem('gsBook')).pages[0].exercises
    );
    expect(exercises['1']).toContain('K=|o---');
    expect(exercises['1']).not.toContain('H=|X');
    expect(exercises['2']).toContain('S=|----o'); // (a click adds a normal stroke)
    // Ctrl+Alt+B, Continue page brings exercise 1 back
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageContinue');
    await expect(page.locator('#bookBar')).toBeVisible();
    expect(await notes()).toEqual([1, 0]);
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
    // a book link cut short: everything after it at start-up still works
    await page.goto('/index.html?BookAll=not-a-book');
    await page.waitForSelector('#hi-hat0');
    await expect(page.locator('#gridHelpButton')).toHaveCount(1);
    await page.keyboard.press('Control+Alt+KeyB');
    await expect(page.locator('#bookPageModal')).toHaveClass(/open/);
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
    await page.goto(groove('TimeSig=4/4&Div=32&Beats=4444&Measures=1'));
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
    expect(new URL(page.url()).searchParams.get('Beats')).toBe('4444');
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

  test('the tempo box keeps to 30-300 and ignores a box left empty', async ({ page }) => {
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
        `/index.html?TimeSig=4/4&Div=32&Beats=${beats}&Tempo=80&Measures=${beats.split('|').length - 2}`
      );
      await page.waitForSelector('#hi-hat0');
      for (const off of await labelOffsets(page)) expect(off).toBeLessThanOrEqual(1);
    });
  }

  test('an iPad held sideways fits a custom measure with a 1/32 beat, add-measure button included', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/index.html?TimeSig=4/4&Div=32&Beats=4448&Tempo=80&Measures=1');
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
    await expect(page.locator('#bookPageModal')).not.toHaveClass(/open/);
    // and in edit mode, with nothing over it, R works
    await page.keyboard.press('r');
    expect(await rides(page)).toBe(1);
  });

  test('the book page opens with Ctrl+Alt+B only (Shift+B no longer does: no one finds it by accident)', async ({
    page,
  }) => {
    await page.goto(G);
    await page.waitForSelector('#hi-hat0');
    await page.keyboard.press('Shift+B');
    await expect(page.locator('#bookPageModal')).not.toHaveClass(/open/);
    await page.keyboard.press('Control+Alt+KeyB');
    await expect(page.locator('#bookPageModal')).toHaveClass(/open/);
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
        [...document.querySelectorAll('.countControls > *, .countClose')].every((el) => {
          const box = el.getBoundingClientRect();
          return box.left >= 0 && box.right <= window.innerWidth && box.width >= 40;
        })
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

  test("the book preview's page list stays clear of the page on an iPad held upright", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.click('#bookPageStart');
    await page.click('#bookBarPreview');
    const pages = await page.locator('#bookPages').boundingBox();
    const sheet = await page.locator('#bookSheet').boundingBox();
    expect(sheet.x).toBeGreaterThanOrEqual(pages.x + pages.width);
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

  test('a second editor tab never saves over the book, and a blank exercise shows as not written', async ({
    page,
    context,
  }) => {
    await page.goto('/index.html');
    await page.waitForSelector('#hi-hat0');
    await page.keyboard.press('Control+Alt+KeyB');
    await page.fill('#bookPageTitle', 'Page 1');
    await page.click('#bookPageStart');
    await page.click('#kick0');
    await page.click('.bookChip[data-exercise="2"]'); // exercise 2 visited, left blank
    const other = await context.newPage(); // a second tab, on the bare editor
    await other.goto('/index.html');
    await other.waitForSelector('#hi-hat0');
    await expect(other.locator('#bookBar')).toBeHidden(); // its page waits
    // the first tab adds a page
    await page.keyboard.press('Control+Alt+KeyB');
    await page.fill('#bookPageTitle', 'Page 2');
    await page.click('#bookPageStart');
    await page.click('#kick4');
    await page.click('.bookChip[data-exercise="2"]');
    await other.close({ runBeforeUnload: true }); // the second tab closes
    await page.click('.bookChip[data-exercise="1"]');
    const pages = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('gsBook')).pages.map((p) => p.title)
    );
    expect(pages).toEqual(['Page 1', 'Page 2']);
    // page 1's exercise 2 was only visited: the preview says it isn't written
    await page.click('#bookBarPreview');
    await page.click('.bookThumb[data-page="0"] img');
    await expect(page.locator('.bookLine[data-exercise="2"] .bookEmpty')).toHaveText(
      'Not written yet'
    );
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
      return { Div: u.get('Div'), Beats: u.get('Beats'), H: u.get('H'), S: u.get('S') };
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
        Div: '32',
        Beats: '|4444|', // each measure its own pattern (Same in every measure off)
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
      .toMatchObject({ Beats: '|4544|', S: '|--------O---------------O-------|' });
    expect(await shownSnares(page)).toBe(17);
    await expect(page.locator('#beatLabel0_1')).toHaveText('Quints');
    expect(await page.inputValue('#ABCsource')).toContain('V:Hands');
    // the 8th-note hi-hat on beat 2's & has no quintuplet place: set aside, and back with 1/16 notes
    await choose(page, 0, 1, 4);
    await expect
      .poll(() => q(page))
      .toMatchObject({ Beats: '|4444|', H: '|x-x-----x-x-----x-x-----x-x-----|' });
    // undo goes back a beat change at a time
    await page.keyboard.press('Control+z');
    await expect.poll(() => q(page)).toMatchObject({ Beats: '|4544|' });
    // a regular subdivision again
    await page.click('#sideDivision16');
    await expect.poll(() => q(page)).toMatchObject({ Div: '16', Beats: null });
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
    await expect.poll(async () => (await q(page)).Beats).toBe('|4444|4444|');
    await choose(page, 1, 1, 5); // measure 2, beat 2: quintuplets, in measure 2 only
    await expect.poll(async () => (await q(page)).Beats).toBe('|4444|4544|');
    await expect(page.locator('#beatLabel0_1')).toHaveText('1/16');
    await expect(page.locator('#beatLabel1_1')).toHaveText('Quints');
    // ticking Same in every measure: every measure takes the pattern of the one it is ticked in
    await page.click('#beatLabel0_0');
    await expect(page.locator('#beatChooserTitle')).toHaveText('Measure 1 · Beat 1');
    await page.click('#beatChooserSame');
    await expect.poll(async () => (await q(page)).Beats).toBe('4444');
  });

  test('Same in every measure: on, a beat changes in every measure; off, in its own (Mike)', async ({
    page,
  }) => {
    const empty = '|' + '-'.repeat(32) + '|' + '-'.repeat(32) + '|';
    await page.goto(
      `/index.html?TimeSig=4/4&Div=32&Beats=4536&Tempo=80&Measures=2&H=${empty}&S=${empty}&K=${empty}`
    );
    await page.waitForSelector('#beatLabel1_0');
    await choose(page, 1, 0, 8);
    await expect.poll(async () => (await q(page)).Beats).toBe('8536');
    await page.click('#beatLabel1_0');
    await page.click('#beatChooserSame'); // stays open
    await expect(page.locator('#beatChooser')).toBeVisible();
    await expect(page.locator('#beatChooserTitle')).toHaveText('Measure 2 · Beat 1');
    await expect.poll(async () => (await q(page)).Beats).toBe('|8536|8536|');
    await page.click('#beatChooser .beatChoice[data-notes="2"]');
    await expect.poll(async () => (await q(page)).Beats).toBe('|8536|2536|');
    // on again: every measure takes this one's pattern
    await page.click('#beatLabel1_0');
    await page.click('#beatChooserSame');
    await expect.poll(async () => (await q(page)).Beats).toBe('2536');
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
      .poll(() => page.evaluate(() => new URLSearchParams(location.search).get('Beats')))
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

test.describe('the note keys (R, H, S and K)', () => {
  test('each press puts a ride on the next spot from 1, Shift+R skips one, and it wraps after the last (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
    );
    await page.waitForSelector('#hi-hat0');
    const H = () => page.evaluate(() => new URLSearchParams(location.search).get('H'));
    await page.keyboard.press('r');
    await page.keyboard.press('r');
    await page.keyboard.press('Shift+R');
    await page.keyboard.press('r');
    await expect.poll(H).toBe('|rr-r------------|');
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+R'); // to the end of the measure
    await page.keyboard.press('Control+z'); // undo the last ride, then put it back: one press, one step
    await expect.poll(H).toBe('|rr--------------|');
    await page.keyboard.press('Control+y');
    await page.keyboard.press('r'); // past the last spot: back on 1
    await expect.poll(H).toBe('|rr-r------------|');
  });

  test('H, S, K and F step along their own rows; R and H share the hi-hat row, K and F the kick row, each keeping the other (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|--x---o---------|'
    );
    await page.waitForSelector('#hi-hat0');
    const row = (key) => page.evaluate((k) => new URLSearchParams(location.search).get(k), key);
    for (let i = 0; i < 4; i++) await page.keyboard.press('h');
    await page.keyboard.press('r'); // the hi-hat row's next spot, beat 2
    await expect.poll(() => row('H')).toBe('|xxxxr-----------|');
    await page.keyboard.press('s'); // the snare row starts on 1, whatever the others did
    await page.keyboard.press('Shift+S');
    await page.keyboard.press('s');
    await expect.poll(() => row('S')).toBe('|o-o-------------|');
    await page.keyboard.press('Shift+K');
    await page.keyboard.press('Shift+K');
    await page.keyboard.press('k'); // on the hi-hat foot: a kick with the foot kept
    await page.keyboard.press('k');
    await page.keyboard.press('f'); // the kick row's next spot: a foot
    await page.keyboard.press('Shift+F');
    await page.keyboard.press('f'); // on a kick: the foot with the kick kept
    await expect.poll(() => row('K')).toBe('|--Xox-X---------|');
    await page.keyboard.press('Control+z'); // one press, one undo step
    await expect.poll(() => row('K')).toBe('|--Xox-o---------|');
    await page.keyboard.press('Control+k'); // with Ctrl (the browser's own shortcuts) a letter places nothing
    await page.keyboard.press('Control+h');
    await expect.poll(() => row('H')).toBe('|xxxxr-----------|');
  });

  test('O, B and C join the hi-hat row and A and G the snare row, sharing their places; Ctrl with them is left alone (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
    );
    await page.waitForSelector('#hi-hat0');
    const row = (key) => page.evaluate((k) => new URLSearchParams(location.search).get(k), key);
    for (const key of ['h', 'o', 'r', 'b', 'c']) await page.keyboard.press(key);
    await page.keyboard.press('Shift+O');
    await page.keyboard.press('c');
    await expect.poll(() => row('H')).toBe('|xorbc-c---------|');
    for (const key of ['s', 'a', 'g']) await page.keyboard.press(key);
    await expect.poll(() => row('S')).toBe('|oOg-------------|');
    await page.keyboard.press('Control+a'); // the browser's select all, not an accent
    await page.keyboard.press('Control+Alt+b'); // the book page's shortcut, not a ride bell
    await page.keyboard.press('Escape');
    await expect.poll(() => row('S')).toBe('|oOg-------------|');
    await expect.poll(() => row('H')).toBe('|xorbc-c---------|');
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

test.describe('snare clicks', () => {
  test('a click is a normal stroke, another turns it off, a double click is an accent (Mike)', async ({
    page,
  }) => {
    await page.goto(
      '/index.html?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|----------------|&S=|----------------|&K=|----------------|'
    );
    await page.waitForSelector('#snare4');
    const snareAt4 = async () => new URL(page.url()).searchParams.get('S').slice(5, 6);
    await page.click('#snare4');
    await expect.poll(snareAt4).toBe('o');
    await page.waitForTimeout(400); // not a double click
    await page.click('#snare4');
    await expect.poll(snareAt4).toBe('-');
    await page.waitForTimeout(400);
    await page.dblclick('#snare4');
    await expect.poll(snareAt4).toBe('O');
    await page.waitForTimeout(400);
    await page.click('#snare4');
    await expect.poll(snareAt4).toBe('-');
  });
});

test.describe('Clear all', () => {
  test('clears the notes and the title, author, comment and exercise number; Undo brings them back', async ({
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

    await page.evaluate(() => window.myGrooveWriter.clearAllNotes());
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

  test('Download opens the three download choices, and a click elsewhere closes them', async ({
    page,
  }) => {
    await page.click('#bottomDownload');
    const menu = page.locator('#downloadContextMenu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('li')).toHaveCount(3);
    await page.waitForTimeout(150); // the click-away handler is armed after 100ms
    await page.mouse.click(5, 300);
    await expect(menu).toBeHidden();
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

  test('Clear all empties the grid', async ({ page }) => {
    // kick notes that are on are painted the grid's "on" colour (js/constants.js)
    const kicksOn = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('[id^="kick_circle"]')].filter(
            (el) => el.style.backgroundColor === 'rgb(61, 155, 255)'
          ).length
      );
    expect(await kicksOn()).toBeGreaterThan(0);
    await page.click('#bottomClearAll');
    expect(await kicksOn()).toBe(0);
  });

  test('Clear all and Toms are edit-only; the rest stay in view mode', async ({ page }) => {
    await toggleViewMode(page);
    await expect(page.locator('#bottomClearAll')).toBeHidden();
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
  const STARTER = ['|X-x-X-x-X-x-X-x-|', '|----O-------O---|', '|o-------o-------|'];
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
    expect(notes(page)).toEqual(['|X--X--X--X--|', '|---O-----O--|', '|o-----o-----|']);
    await page.click('#sideDivision8');
    expect(notes(page)).toEqual(['|XxXxXxXx|', '|--O---O-|', '|o---o---|']);
    await page.click('#sideDivision16');
    expect(notes(page)).toEqual(STARTER);
  });

  test('once a note changes, the groove carries over as usual', async ({ page }) => {
    await openEditor(page);
    await page.click('#snare6'); // add a snare on the "&" of 2 (a normal stroke)
    await page.click('#sideDivision8');
    expect(notes(page)).toEqual(['|XxXxXxXx|', '|--Oo--O-|', '|o---o---|']);
    await clickSideDivision(page, 12); // the beats
    expect(notes(page)).toEqual(['|X--X--X--X--|', '|---O-----O--|', '|o-----o-----|']);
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
    await page.evaluate(() => window.myGrooveWriter.clearAllNotes());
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
      '|X-x-X-x-X-x-X-x-|',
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
      ['foot on in measure 2', () => setKick(page, 18, 'splash')],
      ['second foot in measure 2', () => setKick(page, 20, 'kick_and_splash')],
      ['one foot off', () => setKick(page, 18, 'normal')],
      ['the other off', () => setKick(page, 20, 'off')],
      ['foot on in measure 1', () => setKick(page, 2, 'splash')],
      ['to 1/8 triplets', () => run(page, () => window.myGrooveWriter.changeDivision(12))],
      ['undo', () => run(page, () => window.myGrooveWriter.undoCommand())],
      ['toms off', () => run(page, () => window.myGrooveWriter.showHideToms(true, false))],
      ['clear all', () => run(page, () => window.myGrooveWriter.clearAllNotes())],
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

  test('undo and redo keep the memory of each step; Clear all forgets it', async ({ page }) => {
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
    await page.evaluate(() => window.myGrooveWriter.clearAllNotes());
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

test.describe('full-screen count', () => {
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

test.describe('note grid help on touch screens', () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true });
  test('on a tablet the legend speaks of taps and fits the screen', async ({ page }) => {
    await loadGroove(page, '/index.html');
    await page.tap('#gridHelpButton');
    await expect(page.locator('#gridHelp')).toContainText('Double-tap a note');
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
  test('Toms, Stickings, Download, Print, Share, then a dimmer Clear all, evenly spaced', async ({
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
          'bottomClearAll',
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
    expect(await colour('bottomClearAll')).not.toBe(await colour('bottomShare'));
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
