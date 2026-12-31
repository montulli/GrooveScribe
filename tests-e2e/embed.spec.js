import { test, expect } from './fixtures.js';
import { pressPlay } from './helpers.js';

// Verifies the embed pages (which load embedPlayer.js as an ES module and
// self-inject the MIDI/abc2svg libraries) actually render in a browser. These
// pages have no unit coverage, so this guards the increment-2 conversion.

const GROOVE =
  '?TimeSig=4/4&Div=16&Tempo=80&Measures=1' +
  '&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o-------o-------|';

function collectErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|net::ERR_/.test(t)) return; // blocked externals (fonts)
    errors.push(t);
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return errors;
}

test('GrooveEmbed.html renders a groove from the URL without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/GrooveEmbed.html' + GROOVE);
  // AddGrooveDisplayToPage builds an SVG once the injected libraries load.
  await page.waitForSelector('svg', { timeout: 15000 });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('GrooveMultiDisplay.html renders multiple grooves', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/html_examples_and_tests/GrooveMultiDisplay.html');
  await page.waitForSelector('svg', { timeout: 15000 });
  // It embeds many grooves; expect more than one rendered.
  const count = await page.locator('svg').count();
  expect(count).toBeGreaterThan(1);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('grooveDBTest.html renders (GrooveDBFormatPutGrooveOnPage path)', async ({ page }) => {
  // Exercises GrooveDBFormatPutGrooveOnPage, which now uses DOM insertion instead
  // of document.write so it works under deferred ES-module loading.
  const errors = collectErrors(page);
  await page.goto('/html_examples_and_tests/grooveDBTest.html');
  await page.waitForSelector('svg', { timeout: 15000 });
  expect(await page.locator('svg').count()).toBeGreaterThan(1);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('GrooveDBCreateGroove.html redirects to the GrooveDB authoring mode of the editor', async ({
  page,
}) => {
  await page.goto('/html_examples_and_tests/GrooveDBCreateGroove.html');
  await page.waitForURL(/\/index\.html\?GDB_Author=1/);
  await expect(page.locator('#GrooveDB_MetaData')).toBeVisible();
});

test('index.html?GDB_Author=1 (the GrooveDB authoring tool) works with the menu UI', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/index.html?GDB_Author=1');
  await page.waitForSelector('#svgTarget svg', { timeout: 15000 });

  // authoring mode: the GrooveDB text block is shown, there is no view/edit switch
  await expect(page.locator('#GrooveDB_MetaData')).toBeVisible();
  await expect(page.locator('#viewEditButton')).toHaveCount(0);

  // the hamburger menu and the Groove Setup dialog work
  await page.click('#hamburgerButton');
  await expect(page.locator('#hamburgerMenu')).toBeVisible();
  await page.click('#grooveSetupItem');
  await expect(page.locator('#grooveSetupModal')).toBeVisible();
  await page.selectOption('#timeSigPopupTimeSigTop', '3');
  await page.click('#grooveSetupModalDone');
  await expect(page.locator('#timeSigLabel')).toHaveText('3/4');

  // editing updates the GrooveDB source text
  await page.click('#hi-hat0');
  expect(await page.inputValue('#GrooveDB_source')).toContain('TimeSig=3/4');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('phones: BPM and SWING words hidden, the player and its menu fit the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 700 });
  await page.goto('/GrooveEmbed.html' + GROOVE);
  await page.waitForSelector('svg', { timeout: 15000 });
  await expect(page.locator('.tempoLabel')).toBeHidden();
  await expect(page.locator('.swingLabel')).toBeHidden();
  await expect(page.locator('.tempoTextField')).toBeVisible(); // the numbers stay
  const box = await page.locator('.playerControl').boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(480);
  expect((await page.locator('.tempoInput').boundingBox()).width).toBeGreaterThan(100);

  // the options menu stays on a 320px screen
  await page.setViewportSize({ width: 320, height: 700 });
  await page.locator('.midiMetronomeOptions').click();
  const menu = await page.locator('.metronomeOptionsMenu').boundingBox();
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1000, height: 700 });
  await expect(page.locator('.tempoLabel')).toBeVisible();
});

test.describe('typing the swing amount', () => {
  const swingText = (page) => page.locator('.swingOutput');
  const swingSlider = (page) => page.locator('.swingInput').inputValue();

  test('click, type and Enter sets the swing (kept within 0-50%)', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/GrooveEmbed.html' + GROOVE);
    await page.waitForSelector('svg', { timeout: 15000 });
    await expect(swingText(page)).toHaveText('0%');

    await swingText(page).click();
    await page.keyboard.type('25');
    await page.keyboard.press('Enter');
    await expect(swingText(page)).toHaveText('25%');
    expect(await swingSlider(page)).toBe('25');
    expect(await page.evaluate(() => window.MIDI?.Player?.playing ?? false)).toBe(false);

    await swingText(page).click();
    await page.keyboard.type('80'); // too much: the slider tops out at 50
    await swingText(page).blur();
    await expect(swingText(page)).toHaveText('50%');

    await swingText(page).click();
    await page.keyboard.type('12');
    await page.keyboard.press('Escape'); // never mind
    await expect(swingText(page)).toHaveText('50%');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('cannot be typed into for a division that cannot swing', async ({ page }) => {
    await page.goto('/GrooveEmbed.html' + GROOVE.replace('Div=16', 'Div=12'));
    await page.waitForSelector('svg', { timeout: 15000 });
    await expect(swingText(page)).toHaveText('N/A');
    await expect(swingText(page)).toHaveAttribute('contenteditable', 'false');
  });
});

test.describe('reverse stickings button', () => {
  const STICKINGS =
    '?TimeSig=4/4&Div=16&Tempo=80&Measures=1' +
    '&H=|----------------|&S=|OooOooOooOooOooO|&K=|----------------|' +
    '&Stickings=|RLLRLRBRLc------|';
  // the sticking letters drawn above the notes, in order ("both" is drawn R/L)
  const stickingLetters = (page) =>
    page.$$eval('.svgTarget svg text', (texts) =>
      texts
        .map((t) => t.textContent)
        .filter((t) => /^(R|L|R\/L)$/.test(t))
        .join(' ')
    );

  test('swaps every R and L, and back again, lit while reversed', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/GrooveEmbed.html' + STICKINGS);
    await page.waitForSelector('svg', { timeout: 15000 });
    const button = page.locator('.midiReverseStickings');
    await expect(button).toBeVisible();
    expect(await stickingLetters(page)).toBe('R L L R L R R/L R L');

    await button.click();
    expect(await stickingLetters(page)).toBe('L R R L R L R/L L R'); // "both" stays
    await expect(button).toHaveClass(/selected/);

    await button.click();
    expect(await stickingLetters(page)).toBe('R L L R L R R/L R L');
    await expect(button).not.toHaveClass(/selected/);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('is not shown for a groove without R/L stickings', async ({ page }) => {
    await page.goto('/GrooveEmbed.html' + GROOVE);
    await page.waitForSelector('svg', { timeout: 15000 });
    await expect(page.locator('.midiReverseStickings')).toBeHidden();
  });
});

test.describe('metronome options menu', () => {
  const metronome = (page) => page.locator('.midiMetronomeMenu');
  const options = (page) => page.locator('.midiMetronomeOptions');

  async function openExpanded(page, query = GROOVE) {
    await page.goto('/GrooveEmbed.html' + query);
    await page.waitForSelector('svg', { timeout: 15000 });
  }

  test('the player is always full (no expand button), options shown', async ({ page }) => {
    await page.goto('/GrooveEmbed.html' + GROOVE);
    await page.waitForSelector('svg', { timeout: 15000 });
    await expect(page.locator('.playerControl')).toHaveClass(/large/);
    await expect(page.locator('.midiExpandImage')).toHaveCount(0);
    await expect(options(page)).toBeVisible();
  });

  test('picks the note value, which turns the metronome on and stays for the on/off icon', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await openExpanded(page);
    await expect(metronome(page)).toHaveClass(/selected/); // on by default

    await options(page).click();
    const menu = page.locator('.metronomeOptionsMenu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-frequency="4"]')).toHaveClass(/checked/); // the default
    await menu.locator('[data-frequency="16"]').click();
    await expect(menu).toBeHidden(); // closes once picked
    await expect(metronome(page)).toHaveClass(/selected/);

    // the icon turns it off, and back on at 1/16 (not the old fixed 1/4)
    await metronome(page).click();
    await expect(metronome(page)).not.toHaveClass(/selected/);
    await metronome(page).click();
    await expect(metronome(page)).toHaveClass(/selected/);
    const freq = await page.evaluate(() => {
      // the groove's frequency goes into the editor link the g logo opens
      let opened = '';
      window.open = (url) => {
        opened = url;
        return { focus() {} };
      };
      document.querySelector('.midiGSLogo').click();
      return opened.match(/MetronomeFreq=(\d+)/)?.[1];
    });
    expect(freq).toBe('16');

    await options(page).click();
    await expect(menu.locator('[data-frequency="16"]')).toHaveClass(/checked/);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Gap Click checks itself and turns the metronome on', async ({ page }) => {
    await openExpanded(page, GROOVE + '&MetronomeFreq=0');
    await expect(metronome(page)).not.toHaveClass(/selected/);
    await options(page).click();
    const gapClick = page.locator('[data-gap-click]');
    await expect(gapClick).toHaveText('Gap Click');
    await gapClick.click();
    await expect(gapClick).toHaveClass(/checked/);
    await expect(metronome(page)).toHaveClass(/selected/);
    await expect(options(page)).toHaveClass(/selected/);
    await gapClick.click(); // and off again; the metronome stays on
    await expect(gapClick).not.toHaveClass(/checked/);
    await expect(options(page)).not.toHaveClass(/selected/);
    await expect(metronome(page)).toHaveClass(/selected/);
  });

  test('Volume sets the whole player and shares the setting with the editor', async ({ page }) => {
    await openExpanded(page);
    await options(page).click();
    await expect(page.locator('.playerVolumeOutput')).toHaveText('100%');
    await page.locator('.playerVolume').fill('30');
    await expect(page.locator('.playerVolumeOutput')).toHaveText('30%');
    expect(await page.evaluate(() => window.localStorage.getItem('gsVolume'))).toBe('30');
  });

  test('Click volume sets the click apart from the drums and lights the Options button', async ({
    page,
  }) => {
    await openExpanded(page);
    await options(page).click();
    const slider = page.locator('.metronomeVolume');
    await expect(page.locator('.metronomeVolumeOutput')).toHaveText('100%');
    await slider.fill('150');
    await expect(page.locator('.metronomeVolumeOutput')).toHaveText('150%');
    await expect(page.locator('.metronomeOptionsMenu')).toBeVisible();
    await expect(options(page)).toHaveClass(/selected/);
    expect(
      await page.evaluate(() => [window.MIDI.noteVolume[76], window.MIDI.noteVolume[38]])
    ).toEqual([1.5, undefined]);
  });

  test('the metronome starts on, at 1/4 notes', async ({ page }) => {
    await openExpanded(page);
    await expect(metronome(page)).toHaveClass(/selected/);
    await options(page).click();
    await expect(page.locator('[data-frequency="4"]')).toHaveClass(/checked/);
  });

  test('a link with MetronomeFreq=0 starts it off', async ({ page }) => {
    await openExpanded(page, GROOVE + '&MetronomeFreq=0');
    await expect(metronome(page)).not.toHaveClass(/selected/);
    await metronome(page).click(); // and the icon turns it on at 1/4
    await expect(metronome(page)).toHaveClass(/selected/);
  });

  test('a link with MetronomeFreq=8 starts at 1/8', async ({ page }) => {
    await openExpanded(page, GROOVE + '&MetronomeFreq=8');
    await expect(metronome(page)).toHaveClass(/selected/);
    await options(page).click();
    await expect(page.locator('[data-frequency="8"]')).toHaveClass(/checked/);
  });

  test('a triplet groove has the click on triplets (Trip) too, and any other has not', async ({
    page,
  }) => {
    await openExpanded(page); // (1/16 notes)
    await options(page).click();
    await expect(page.locator('.metronomeFrequency')).toHaveText(['1/4', '1/8', '1/16']);
    await openExpanded(
      page,
      '?TimeSig=4/4&Div=12&Tempo=90&Measures=1&H=|xxxxxxxxxxxx|&S=|---O-----O--|&MetronomeFreq=12'
    );
    await expect(metronome(page)).toHaveClass(/selected/);
    await options(page).click();
    await expect(page.locator('.metronomeFrequency')).toHaveText(['1/4', '1/8', 'Trip', '1/16']);
    await expect(page.locator('.metronomeFrequency.checked')).toHaveText('Trip');
  });

  test('a click outside closes the menu', async ({ page }) => {
    await openExpanded(page);
    await options(page).click();
    await expect(page.locator('.metronomeOptionsMenu')).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.locator('.metronomeOptionsMenu')).toBeHidden();
  });

  test('Auto Speed Up shows its settings and raises the tempo while playing', async ({ page }) => {
    const errors = collectErrors(page);
    // one short measure at 200 BPM: a pass every 1.2s
    await openExpanded(
      page,
      '?TimeSig=4/4&Div=16&Tempo=200&Measures=1' +
        '&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o---------o-----|'
    );
    await options(page).click();
    const settings = page.locator('.metronomeSpeedUpSettings');
    await expect(settings).toBeHidden();
    await page.locator('[data-speed-up]').click();
    await expect(page.locator('[data-speed-up]')).toHaveClass(/checked/);
    await expect(settings).toBeVisible();
    await expect(options(page)).toHaveClass(/selected/);

    // speed the test up: +10 BPM every 3 seconds instead of every few minutes
    await page.evaluate(() => {
      const bpm = document.querySelector('.speedUpBpm');
      bpm.value = '10';
      const minutes = document.querySelector('.speedUpMinutes');
      minutes.min = '0';
      minutes.step = 'any';
      minutes.value = '0.05';
    });
    await page.keyboard.press('Escape');
    const tempo = () => page.locator('[id^="tempoTextField"]').inputValue();
    expect(await tempo()).toBe('200');

    await pressPlay(page);
    await expect.poll(async () => Number(await tempo()), { timeout: 15000 }).toBeGreaterThan(200);
    await page.click('[id^="midiPlayImage"]');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('the compact player', () => {
  const WITH_STICKINGS =
    '?TimeSig=4/4&Div=16&Title=Rock%20Groove&Tempo=90&Measures=1' +
    '&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-o-----|&Stickings=|R-R-R-R-R-R-R-R-|';
  const layout = (page) =>
    page.evaluate(() => {
      const box = (sel) => document.querySelector(sel).getBoundingClientRect();
      const time = document.querySelector('.MIDIPlayTime');
      // how far the drawn music reaches (its staff lines)
      let left = Infinity;
      let right = -Infinity;
      document.querySelectorAll('.svgTarget svg path').forEach((drawn) => {
        const r = drawn.getBoundingClientRect();
        if (!r.width && !r.height) return;
        left = Math.min(left, r.left);
        right = Math.max(right, r.right);
      });
      const bar = box('.playerControl');
      return {
        barHeight: Math.round(box('.playerControlsRow').height),
        barBottom: bar.bottom,
        barMatchesMusic: Math.abs(bar.left - left) <= 1 && Math.abs(bar.right - right) <= 1,
        bpmAndSwingOneRow:
          Math.round(box('.tempoInput').top) === Math.round(box('.swingInput').top),
        sliderWidths: [box('.tempoInput').width, box('.swingInput').width],
        timeShown: getComputedStyle(time).display !== 'none',
        scrollsSideways: document.scrollingElement.scrollWidth > window.innerWidth,
      };
    });

  // the Share box's embed code puts the player in a frame 240px tall: there the music is at most ~600px
  // wide (its height is capped), so the bar is too and BPM and Swing stack; a taller page draws the music
  // (and the bar) wider, with BPM and Swing on one row
  for (const [width, height, oneRow, timeShown] of [
    [1600, 240, false, true],
    [900, 240, false, true],
    [470, 240, false, false], // (a phone held upright has no sliders: lesson-page.spec.js)
    [1400, 900, true, true],
  ]) {
    test(`at ${width} x ${height} the bar spans the music, sliders ${oneRow ? 'on one row' : 'stacked'}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/GrooveEmbed.html' + WITH_STICKINGS);
      await page.waitForSelector('svg', { timeout: 15000 });
      await expect.poll(async () => (await layout(page)).barMatchesMusic).toBe(true);
      const l = await layout(page);
      expect(l.barHeight).toBe(52);
      expect(l.barBottom).toBeLessThanOrEqual(height); // the music never pushes the player out of view
      expect(l.bpmAndSwingOneRow).toBe(oneRow);
      expect(l.timeShown).toBe(timeShown);
      expect(l.scrollsSideways).toBe(false);
      for (const w of l.sliderWidths) expect(w).toBeGreaterThan(100);
    });
  }

  test('the reverse-stickings button is a swap icon (two arrows), grey off and green on', async ({
    page,
  }) => {
    await page.goto('/GrooveEmbed.html' + WITH_STICKINGS);
    await page.waitForSelector('svg', { timeout: 15000 });
    const button = page.locator('.midiReverseStickings');
    const icon = () =>
      button.evaluate((b) => ({
        arrows: b.querySelectorAll('svg path.reverseArrows').length,
        letters: b.querySelectorAll('svg text').length,
        stroke: getComputedStyle(b.querySelector('path')).stroke,
      }));
    const off = await icon();
    expect(off).toMatchObject({ arrows: 2, letters: 0 });
    await button.click();
    const on = await icon();
    expect(on.stroke).not.toBe(off.stroke);
    await button.click();
    expect((await icon()).stroke).toBe(off.stroke);
  });
});

test('the embedded player plays the drum kit its link asks for (&Kit=pad)', async ({ page }) => {
  const snare = () =>
    page.evaluate(() =>
      window.MIDI && window.MIDI.Soundfont && window.MIDI.Soundfont.gunshot
        ? window.MIDI.Soundfont.gunshot.D2.split(',')[1].slice(0, 40)
        : null
    );
  const kitSnare = (file) =>
    page.evaluate(async (file) => {
      const text = await (await fetch('soundfont/' + file)).text();
      return text.match(/"D2"\s*:\s*"data:audio\/ogg;base64,(.{40})/)[1];
    }, file);
  await page.goto('/GrooveEmbed.html' + GROOVE + '&Kit=pad');
  await pressPlay(page);
  await expect.poll(snare, { timeout: 15000 }).toBe(await kitSnare('kits/pad-ogg.js'));
  expect(await kitSnare('kits/pad-ogg.js')).not.toBe(await kitSnare('gunshot-ogg.js'));
});

// which grooves on a page show the playing button (1 = the first)
const playingGrooves = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.midiPlayImage')]
      .map((el, i) => (/Playing/.test(el.className) ? i + 1 : 0))
      .filter(Boolean)
  );

// A lesson page with several grooves: the space bar plays / stops the one last played or clicked on, the first on
// the page until then (Mike's request; it used to be whichever player loaded last)
test('the space bar works the groove last played or clicked on', async ({ page }) => {
  await page.goto('/tests-e2e/three-players.html');
  await expect(page.locator('.midiPlayImage.Stopped')).toHaveCount(3);
  const playing = () => playingGrooves(page);
  await page.keyboard.press('Space');
  await expect.poll(playing).toEqual([1]); // the first on the page
  await page.keyboard.press('Space');
  await expect.poll(playing).toEqual([]);
  await page.locator('.svgTarget').nth(1).click(); // a click on the second groove's music
  await page.keyboard.press('Space');
  await expect.poll(playing).toEqual([2]);
  await page.keyboard.press('Space');
  await expect.poll(playing).toEqual([]);
  await page.locator('.midiPlayImage').nth(2).click(); // the third's play button
  await expect.poll(playing).toEqual([3]);
  await page.keyboard.press('Space');
  await expect.poll(playing).toEqual([]);
});

// Pre-release audit, the player on a lesson page
test.describe('lesson-page player (pre-release fixes)', () => {
  const bars = (row, n) => '|' + Array(n).fill(row).join('|') + '|';
  const groove = (n, tempo = 90) =>
    `/GrooveEmbed.html?TimeSig=4/4&Div=16&Title=Trading%20Fills&Tempo=${tempo}&Measures=${n}` +
    `&H=${bars('x-x-x-x-x-x-x-x-', n)}&S=${bars('----O-------O---', n)}&K=${bars('o-------o-------', n)}`;

  for (const [n, width] of [
    [2, 600],
    [3, 900],
    [4, 393],
  ]) {
    test(`${n} bars in the Share box's 240px frame at ${width}px: the player stays in view`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 240 });
      await page.goto(groove(n));
      await page.waitForSelector('svg', { timeout: 15000 });
      const bottom = await page.evaluate(
        () => document.querySelector('.playerControl').getBoundingClientRect().bottom
      );
      expect(bottom).toBeLessThanOrEqual(240);
      expect(await page.evaluate(() => document.scrollingElement.scrollHeight)).toBeLessThanOrEqual(
        240
      );
    });
  }

  test('the music scrolls to the line being played', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 240 });
    await page.goto(groove(3, 240));
    await page.waitForSelector('svg', { timeout: 15000 });
    const scrollTop = () => page.evaluate(() => document.querySelector('.svgTarget').scrollTop);
    expect(await scrollTop()).toBe(0);
    await pressPlay(page);
    await expect.poll(scrollTop, { timeout: 15000 }).toBeGreaterThan(0);
  });

  test('starting another groove on the page stops the one playing, its button too', async ({
    page,
  }) => {
    await page.goto('/tests-e2e/three-players.html');
    await expect(page.locator('.midiPlayImage.Stopped')).toHaveCount(3);
    const playing = () => playingGrooves(page);
    await page.locator('.midiPlayImage').nth(0).click();
    await expect.poll(playing).toEqual([1]);
    await page.locator('.midiPlayImage').nth(2).click(); // one tap switches to the third
    await expect.poll(playing).toEqual([3]);
    expect(await page.evaluate(() => window.MIDI.Player.playing)).toBe(true);
    await page.locator('.midiPlayImage').nth(2).click(); // and stops it
    await expect.poll(playing).toEqual([]);
    expect(await page.evaluate(() => window.MIDI.Player.playing)).toBe(false);
  });

  test('a tap on the music opens GrooveScribe in a new tab, not inside the frame', async ({
    page,
  }) => {
    await page.goto(groove(1));
    await page.waitForSelector('svg', { timeout: 15000 });
    const link = page.locator('.svgTarget a');
    await expect(link).toHaveAttribute('target', '_blank');
    expect(await link.getAttribute('href')).toMatch(
      /^https:\/\/www\.mikeslessons\.com\/gscribe\/\?TimeSig=4\/4/
    );
  });

  test('opened on its own on a phone, the player is laid out at the phone width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(groove(1));
    await page.waitForSelector('svg', { timeout: 15000 });
    expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain(
      'width=device-width'
    );
  });
});

test("the logo's link to the editor keeps the count stickings at 1/32", async ({ page }) => {
  const counts = 'c'.repeat(32);
  await page.addInitScript(() => {
    window.opened = [];
    window.open = (url) => {
      window.opened.push(url);
      return { focus() {} };
    };
  });
  await page.goto(
    `/GrooveEmbed.html?TimeSig=4/4&Div=32&Measures=1&Stickings=|${counts}|&H=|${'x'.repeat(32)}|`
  );
  await page.waitForSelector('svg', { timeout: 15000 });
  await page.locator('[id^="midiGSLogo"]').click();
  expect(await page.evaluate(() => window.opened[0])).toContain(`Stickings=|${counts}|`);
});
