'use client';
import { Moon, Sun } from 'lucide-react';
import { ic } from './ui';

/** Switches between light and dark. Going back to what the device uses forgets the choice, so Rev.U follows the device again.
 *  Both labels are in the page and CSS shows one, because the server cannot know the theme. */
export function ThemeToggle({ variant }: { variant: 'icon' | 'row' }) {
  const flip = () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    if (dark === matchMedia('(prefers-color-scheme: dark)').matches) localStorage.removeItem('theme');
    else localStorage.setItem('theme', dark ? 'dark' : 'light');
    window.dispatchEvent(new Event('storage')); // the script in the root layout applies it, here and in other tabs
  };
  const text = variant === 'icon' ? 'sr-only' : undefined;
  return (
    <button type="button" className={variant === 'icon' ? 'ib' : undefined} onClick={flip}>
      <span className="on-light"><Moon {...ic} /><span className={text}>Dark mode</span></span>
      <span className="on-dark"><Sun {...ic} /><span className={text}>Light mode</span></span>
    </button>
  );
}
