import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App Crash Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0B10] text-zinc-100 flex items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-[#151520] border border-rose-500/50 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500 flex items-center justify-center mx-auto text-xl">
              ⚠️
            </div>
            <h2 className="text-base font-black text-white">エラーが発生しました</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              一時的な描画エラーが発生しました。下のボタンを押してアプリを再読み込みしてください。
            </p>
            <div className="p-2.5 rounded-xl bg-zinc-950 text-[10px] text-rose-300 font-mono text-left overflow-x-auto">
              {this.state.error?.message || 'Unknown Error'}
            </div>
            <button
              type="button"
              onClick={() => {
                window.location.reload();
              }}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs transition shadow-lg shadow-rose-600/30"
            >
              アプリを再読み込み
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
