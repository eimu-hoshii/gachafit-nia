// 完全サイレント・音楽保護（Music-Safe）バイブレーション通知モジュール
// スマホの音楽再生（Spotify, Apple Music等）を一切停止・妨害しない完全無音仕様

class SoundAndSpeechManager {
  constructor() {
    this.audioCtx = null;
  }

  // AudioContextは音楽保護のため起動しない
  initAudio() {}

  // 端末バイブレーション（振動のみで通知）
  vibrate(pattern = [200, 100, 200]) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // 非対応端末では無視
      }
    }
  }

  playTone() {}
  playGachaTick() {}
  playGachaReveal() {
    this.vibrate([60, 40, 80]);
  }
  playSetDone() {
    this.vibrate([100]);
  }

  // インターバルカウントダウン（音を出さず、終了時のみバイブレーション通知）
  playCountdownAlert(secondsLeft) {
    if (secondsLeft === 0) {
      // 0秒時のみ振動で次セット開始を通知（音楽は途切れない）
      this.vibrate([250, 100, 250]);
    }
  }

  playWorkoutComplete() {
    this.vibrate([150, 100, 150, 100, 300]);
  }

  // 音声読み上げは音楽保護＆ニア撤去のため完全停止
  speak() {}
}

export const soundManager = new SoundAndSpeechManager();
