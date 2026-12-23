import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import 'katex/dist/katex.min.css';
import './globals.css';

const figtree = Figtree({ variable: '--font-figtree', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Rev.U',
  description: 'Review for the Civil Engineering licensure exam: lessons, step-by-step solutions and spaced repeats.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#e3f2ec' };

// Runs before the first paint, so a dark page never flashes white. The saved choice wins, then the device's own setting.
const THEME = `(function(d,m){function f(){var t;try{t=localStorage.getItem('theme')}catch(e){}
d.dataset.theme=t||(m.matches?'dark':'light');document.querySelectorAll('meta[name=theme-color]').forEach(function(e){e.content=d.dataset.theme=='dark'?'#17342b':'#e3f2ec'})}
f();m.addEventListener('change',f);addEventListener('storage',f);addEventListener('DOMContentLoaded',f)})(document.documentElement,matchMedia('(prefers-color-scheme: dark)'))`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={figtree.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>{children}</body>
    </html>
  );
}
