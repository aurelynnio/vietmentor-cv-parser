import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import './globals.css';

const fontSans = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-app',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'CV Studio — PDF CV Parser & Editor',
  description:
    'Upload a PDF CV up to 5 MB, review six parsed sections, edit inline with validation, and export a clean Vietnamese-ready PDF.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f3f6f7',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={fontSans.variable}>
      <body className="min-h-screen bg-canvas text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
