// Ambient declarations for vendored third-party globals. These libraries are
// loaded via <script> tags (not ES imports), so tsc's checkJs otherwise flags
// every use as "Cannot find name". Their real definitions live in the vendored
// sources: MIDI.js (MIDI), jsmidgen (Midi), abc2svg (Abc), pablo (Pablo), and
// share-button (Share / ShareButton). Typed as `any` — we only need tsc to know
// they exist, not to type-check third-party APIs.

declare var MIDI: any;
declare var Midi: any;
declare var Abc: any;
declare var Pablo: any;
declare function unmute(
  context: any,
  allowBackgroundPlayback?: boolean,
  forceIOSBehavior?: boolean
): { dispose(): void };
declare var Share: any;
declare var ShareButton: any;

// The form fields of index.html, by id, so that getElementById gives .value / .checked without a cast at
// every use. An id built at run time ('tempoInput' + n) is a plain string to tsc: cast those where they are used.
interface Document {
  getElementById(
    elementId:
      | 'tuneTitle'
      | 'tuneAuthor'
      | 'showLegend'
      | 'embedCodeCheckbox'
      | 'fullURLPopupTextField'
      | 'metronomeAutoSpeedupTempoIncreaseAmount'
      | 'metronomeAutoSpeedupTempoIncreaseInterval'
      | 'metronomeAutoSpeedUpKeepGoingForever'
      | `PermuationOptions${string}`
  ): HTMLInputElement | null;
  getElementById(
    elementId: 'tuneComments' | 'ABCsource' | 'GrooveDB_source'
  ): HTMLTextAreaElement | null;
  getElementById(
    elementId: 'timeSigPopupTimeSigTop' | 'timeSigPopupTimeSigBottom'
  ): HTMLSelectElement | null;
}
