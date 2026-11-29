import assert from 'node:assert/strict';
import test from 'node:test';
import { pauseVideos } from '../src/features/media/pause-videos.js';

function fakeVideo({ paused = false, ended = false, connected = true } = {}) {
  return {
    paused,
    ended,
    isConnected: connected,
    pauses: 0,
    plays: 0,
    pause() {
      this.paused = true;
      this.pauses += 1;
    },
    play() {
      this.paused = false;
      this.plays += 1;
      return Promise.resolve();
    },
  };
}

function fakeWindow() {
  const handlers = new Set();
  return {
    handlers,
    addEventListener(type, fn) {
      if (type === 'play') handlers.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === 'play') handlers.delete(fn);
    },
    emitPlay(target) {
      for (const fn of [...handlers]) fn({ target });
    },
  };
}

function fakeRoot(videos) {
  return { querySelectorAll: (selector) => (selector === 'video' ? videos : []) };
}

test('opening the gallery pauses the videos that are playing', () => {
  const playing = fakeVideo();
  const alreadyPaused = fakeVideo({ paused: true });
  const ended = fakeVideo({ paused: true, ended: true });
  const win = fakeWindow();

  pauseVideos(fakeRoot([playing, alreadyPaused, ended]), win);

  assert.equal(playing.pauses, 1);
  assert.equal(playing.paused, true);
  assert.equal(alreadyPaused.pauses, 0);
  assert.equal(ended.pauses, 0);
  assert.equal(win.handlers.size, 1);
});

test('closing the gallery resumes only the videos it paused', () => {
  const playing = fakeVideo();
  const wasPaused = fakeVideo({ paused: true });
  const win = fakeWindow();

  const release = pauseVideos(fakeRoot([playing, wasPaused]), win);
  release();

  assert.equal(playing.plays, 1);
  assert.equal(playing.paused, false);
  assert.equal(wasPaused.plays, 0);
  assert.equal(win.handlers.size, 0);
});

test('a video that starts while the gallery is open is paused too', () => {
  const win = fakeWindow();
  const release = pauseVideos(fakeRoot([]), win);
  const late = fakeVideo();

  win.emitPlay(late);
  assert.equal(late.paused, true);
  assert.equal(late.pauses, 1);

  release();
  assert.equal(late.plays, 1);
});

test('a disconnected or already ended video is not resumed', () => {
  const removed = fakeVideo();
  const ended = fakeVideo();
  const win = fakeWindow();

  const release = pauseVideos(fakeRoot([removed, ended]), win);
  removed.isConnected = false;
  ended.ended = true;
  ended.paused = true;
  release();

  assert.equal(removed.plays, 0);
  assert.equal(ended.plays, 0);
});
