import type { Metadata } from 'next';
import { DM_Sans, Fraunces, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-fraunces',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Attune — Fight Right Couples Guide',
  description:
    'A tabletop couples conversation companion grounded in Gottman Institute principles and Fight Right. Uses the Gemini Decisions API to monitor speaker and listener health in real time with a flipped face-to-face split screen.',
  openGraph: {
    title: 'Attune — Fight Right Couples Guide',
    description:
      'Place your phone between you and turn conflict into connection with face-to-face real-time Gottman coaching.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Attune — Fight Right Couples Guide',
    description:
      'Place your phone between you and turn conflict into connection with face-to-face real-time Gottman coaching.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}
    >
      <body suppressHydrationWarning className="min-h-screen bg-[#f4f5f2] text-[#171b18] antialiased">
        {children}
      </body>
    </html>
  );
}
