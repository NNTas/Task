// pages/_app.tsx
import type { AppProps } from 'next/app';
import '../styles/globals.css';  // ← ここが正しい相対パス！（styles/globals.cssをインポート）

export default function MyApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}