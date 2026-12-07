import { test, expect } from './fixtures.js';

// Verifies the embed pages (which load groove_display.js as an ES module and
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
    await expect(button).toBeVisible(); // in the compact player too
    await expect(page.locator('.midiExpandImage')).toBeVisible();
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
