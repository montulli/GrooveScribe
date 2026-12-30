// The player on a lesson page of mikeslessons.com's kind: loaded by a plain script tag, drawn by the page's own script
// into its own element, beside the page's own styles (tests-e2e/lesson-page.html), and its full-screen count.
import { test, expect } from './fixtures.js';

const LESSON = '/tests-e2e/lesson-page.html';

/** @param {import('@playwright/test').Page} page */
async function openLesson(page, lesson = 'one') {
  await page.goto(`${LESSON}?lesson=${lesson}`);
  await playersReady(page);
}
async function playersReady(page) {
  const buttons = page.locator('#lesson .midiPlayImage');
  await expect(buttons.first()).toHaveClass(/Stopped|Paused/, { timeout: 15000 });
  await expect(page.locator('#lesson .midiPlayImage:not(.Stopped):not(.Paused)')).toHaveCount(0);
}
const beat = (page) => page.locator('#countScreenBeat');

test.describe('a lesson page', () => {
  test('a plain script tag still draws the groove, in the new look', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openLesson(page);
    await expect(page.locator('#notation-one-1 .svgTarget svg')).toBeVisible();
    await expect(page.locator('#notation-one-1')).toHaveClass(/GrooveDisplay/);
    expect(errors).toEqual([]);
    // none of the page's styles in the bar, and none of its colours changed by ours
    const looks = await page.evaluate(() => {
      const box = getComputedStyle(document.querySelector('.tempoTextField'));
      return {
        box: box.backgroundColor,
        label: getComputedStyle(document.querySelector('.metronomeVolumeRow label')).marginBottom,
        bar: getComputedStyle(document.querySelector('header')).backgroundColor,
      };
    });
    expect(looks).toEqual({ box: 'rgba(0, 0, 0, 0)', label: '0px', bar: 'rgb(84, 175, 255)' });
  });

  test("the note being played is lit in the editor's blue", async ({ page }) => {
    await openLesson(page);
    await page.locator('#lesson .midiPlayImage').click();
    const lit = page.locator('#lesson .abcr.highlighted').first();
    await expect(lit).toHaveCSS('fill', 'rgb(36, 132, 192)');
  });

  test('a groove written into the page by a script is drawn where the script is', async ({
    page,
  }) => {
    await page.route('**/old-lesson.html', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><script src="/js/groove_display.js"></script><p id="a">Before</p>
          <script>GrooveDisplay.AddGrooveDisplayToPage('?TimeSig=4/4&Div=8&Tempo=90&Measures=1&H=|xxxxxxxx|&S=|--O---O-|&K=|o---o---|', true, true, false);</script>
          <p id="b">After</p>`,
      })
    );
    await page.goto('/old-lesson.html');
    await expect(page.locator('#a + script + .GrooveDisplay .svgTarget svg')).toBeVisible();
    await expect(page.locator('.GrooveDisplay + #b')).toHaveCount(1);
  });

  test('all of a long groove shows, with no scrolling space of its own', async ({ page }) => {
    await openLesson(page, 'long');
    const room = await page.evaluate(() => {
      const music = document.querySelector('.svgTarget');
      return {
        hidden: music.scrollHeight - music.clientHeight,
        over: music.clientHeight - innerHeight,
      };
    });
    expect(room.hidden).toBeLessThanOrEqual(1);
    expect(room.over).toBeGreaterThan(0);
  });

  test('after a change of lesson the space bar plays the new one', async ({ page }) => {
    await openLesson(page);
    await page.locator('#notation-one-1 .midiPlayImage').click();
    await expect(page.locator('#notation-one-1 .midiPlayImage')).toHaveClass(/Playing/);
    await page.locator('#notation-one-1 .midiPlayImage').click();
    await page.evaluate(() => window.showLesson('two'));
    await playersReady(page);
    await page.keyboard.press('Space');
    await expect(page.locator('#notation-two-1 .midiPlayImage')).toHaveClass(/Playing/);
  });

  for (const width of [320, 360, 390, 430, 852]) {
    test(`the bar's controls have room at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 393 });
      await openLesson(page);
      const { bar, controls, clipped } = await page.evaluate(() => {
        const box = (element) => {
          const { left, right } = element.getBoundingClientRect();
          return { part: element.className, left, right };
        };
        const all = document.querySelectorAll(
          '#lesson .playerControlsRow > *, #lesson .tempoAndProgress > *'
        );
        const number = document.querySelector('.tempoTextField');
        number.value = '128';
        return {
          bar: box(document.querySelector('#lesson .playerControl')),
          controls: [...all]
            .filter((e) => e.offsetWidth && !e.classList.contains('tempoAndProgress'))
            .map(box)
            .sort((x, y) => x.left - y.left),
          clipped: number.scrollWidth - number.clientWidth,
        };
      });
      expect(clipped).toBeLessThanOrEqual(0);
      // (on a wider bar Swing is under BPM, not beside it)
      const beside = controls.filter(({ part }) => width < 500 || !/swingRow/.test(part));
      beside.forEach((control, i) => {
        if (i) expect(control.left, control.part).toBeGreaterThanOrEqual(beside[i - 1].right - 0.5);
      });
      expect(beside.at(-1).part).toMatch(/midiCountScreen/); // the full-screen button, in the corner
      expect(beside.at(-1).right).toBeLessThanOrEqual(bar.right);
    });
  }

  test.describe('on a phone held upright', () => {
    test.use({ viewport: { width: 393, height: 660 }, hasTouch: true });
    const tempo = (page) => page.locator('.tempoTextField');
    const swing = (page) => page.locator('.swingOutput');
    // the bottom of a box, where its word is
    const tapWord = async (page, box) => {
      const { x, y, width, height } = await page.locator(box).boundingBox();
      await page.touchscreen.tap(x + width / 2, y + height - 7);
    };

    test('BPM and Swing are two boxes to type in: no sliders, no logo', async ({ page }) => {
      await openLesson(page);
      for (const gone of ['.tempoInput', '.swingInput', '.midiGSLogo'])
        await expect(page.locator(gone)).toBeHidden();
      await expect(page.locator('.tempoLabel')).toBeVisible();
      await expect(page.locator('.swingLabel')).toBeVisible();
      await expect(tempo(page)).toHaveAttribute('inputmode', 'numeric'); // the phone's number keyboard
      await expect(swing(page)).toHaveAttribute('inputmode', 'numeric');
      // each number over the middle of its word
      const off = await page.evaluate(() =>
        ['.tempoRow', '.swingRow'].map((row) => {
          const box = document.querySelector(row).getBoundingClientRect();
          const number = document.querySelector(`${row} .tempoTextField, ${row} .swingOutput`);
          const its = number.getBoundingClientRect();
          return Math.max(Math.abs(box.left - its.left), Math.abs(box.top - its.top));
        })
      );
      expect(Math.max(...off)).toBeLessThan(1);
    });

    test('a tap and a number set the tempo', async ({ page }) => {
      await openLesson(page);
      await tapWord(page, '.tempoRow');
      await expect(tempo(page)).toBeFocused();
      await page.keyboard.type('64'); // takes the old tempo's place
      await page.keyboard.press('Enter');
      await expect(tempo(page)).toHaveValue('64');
      await expect(tempo(page)).not.toBeFocused(); // the keyboard goes
      await expect(page.locator('.tempoInput')).toHaveValue('64'); // what the groove plays at

      await tempo(page).tap();
      await page.keyboard.type('999');
      await page.locator('.midiPlayImage').tap(); // Play straight after: the tempo first, kept playable
      await expect(tempo(page)).toHaveValue('300');
      await expect(page.locator('.midiPlayImage')).toHaveClass(/Playing/);
      await page.locator('.midiPlayImage').tap();

      await tempo(page).tap();
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Enter'); // nothing typed: the tempo stays
      await expect(tempo(page)).toHaveValue('300');
    });

    test('a tap and a number set the swing', async ({ page }) => {
      await openLesson(page);
      await tapWord(page, '.swingRow');
      await page.keyboard.type('25');
      await page.keyboard.press('Enter');
      await expect(swing(page)).toHaveText('25%');
      await expect(page.locator('.swingInput')).toHaveValue('25');
    });
  });
});

test.describe("a lesson's full-screen count", () => {
  test('fills the screen, counts the groove and gives the lesson back, still playing', async ({
    page,
  }) => {
    await openLesson(page);
    await page.locator('.midiCountScreen').click();
    await expect(page.locator('#countScreen')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.id))
      .toBe('countScreen');
    await expect(page.locator('#countScreenInfo')).toHaveText('4/4');
    await expect(page.locator('#countScreenBpm')).toHaveText('120');
    await page.locator('#countScreenPlay').click();
    for (const count of ['2', '3', '4', '1'])
      await expect(beat(page)).toHaveText(count, { timeout: 5000 });
    // the stop square is there (the page's button styles took it away)
    const square = await page.locator('#countScreenPlay i').boundingBox();
    expect(square.width).toBeGreaterThan(8);
    expect(square.height).toBeCloseTo(square.width, 0);
    await page.locator('#countScreenClose').click();
    await expect(page.locator('#countScreen')).toBeHidden();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    await expect(page.locator('#notation-one-1 .midiPlayImage')).toHaveClass(/Playing/);
  });

  test('each groove on a page has its own: its time signature, tempo and click', async ({
    page,
  }) => {
    await openLesson(page, 'two');
    await expect(page.locator('.midiCountScreen')).toHaveCount(2);
    await page.locator('#notation-two-2 .midiCountScreen').click();
    await expect(page.locator('#countScreenInfo')).toHaveText('3/4');
    await expect(page.locator('#countScreenDots i')).toHaveCount(3);
    await page.locator('#countScreenFaster').click();
    await page.locator('#countScreenVolume').fill('150');
    await page.locator('#countScreenPlay').click();
    for (const count of ['2', '3', '1'])
      await expect(beat(page)).toHaveText(count, { timeout: 5000 });
    await page.locator('#countScreenPlay').click();
    await page.locator('#countScreenClose').click();
    await expect(page.locator('#notation-two-2 .tempoTextField')).toHaveValue('121');
    await expect(page.locator('#notation-two-2 .metronomeVolumeOutput')).toHaveText('150%'); // the gear menu follows
    await expect(page.locator('#notation-two-1 .tempoTextField')).toHaveValue('120');
    await page.locator('#notation-two-1 .midiCountScreen').click();
    await expect(page.locator('#countScreenInfo')).toHaveText('4/4');
    await expect(page.locator('#countScreenDots i')).toHaveCount(4);
    await expect(page.locator('#countScreen')).toHaveCount(1);
  });

  test('gives the page back where it was', async ({ page }) => {
    await page.setViewportSize({ width: 852, height: 300 });
    await openLesson(page, 'long');
    const place = () => page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); // the bar, at the end
    await expect.poll(place).toBeGreaterThan(200);
    const before = await place();
    await page.locator('.midiCountScreen').click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.id))
      .toBe('countScreen');
    await page.locator('#countScreenClose').click();
    await expect(page.locator('#countScreen')).toBeHidden();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    await expect.poll(place).toBe(before);
  });

  test('turns a click that was off on, and off again when it closes', async ({ page }) => {
    await openLesson(page);
    const metronome = page.locator('.midiMetronomeMenu');
    await metronome.click();
    await expect(metronome).not.toHaveClass(/selected/);
    await page.locator('.midiCountScreen').click();
    await expect(page.locator('#countScreenRate .selected')).toHaveText('1/4');
    await page.locator('#countScreenClose').click();
    await expect(metronome).not.toHaveClass(/selected/);
  });

  test('without a full-screen mode (an iPhone) it covers the page, its fixed bar too', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      delete Element.prototype.requestFullscreen;
    });
    await page.setViewportSize({ width: 852, height: 393 });
    await openLesson(page);
    await page.locator('.midiCountScreen').click();
    const onTop = await page.evaluate(() =>
      [
        [5, 5],
        [426, 30],
        [845, 385],
      ].every(([x, y]) => Boolean(document.elementFromPoint(x, y).closest('#countScreen')))
    );
    expect(onTop).toBe(true);
  });

  for (const [allow, buttons] of [
    ['fullscreen', 1],
    ["fullscreen 'none'", 0],
  ]) {
    test(`in a frame with allow="${allow}" there ${buttons ? 'is a' : 'is no'} button`, async ({
      page,
    }) => {
      await page.route('**/framed.html', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><iframe width="900" height="240" allow="${allow}" src="/GrooveEmbed.html?TimeSig=4/4&Div=8&Tempo=90&Measures=1&H=|xxxxxxxx|&S=|--O---O-|&K=|o---o---|"></iframe>`,
        })
      );
      await page.goto('/framed.html');
      const frame = page.frameLocator('iframe');
      await expect(frame.locator('.midiGSLogo')).toBeVisible();
      await expect(frame.locator('.midiCountScreen')).toHaveCount(buttons);
    });
  }
});
