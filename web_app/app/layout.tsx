import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import ClientLayout from '@/components/ClientLayout';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'BrailleAI — Vision Reader',
  description: 'Upload Braille images and get instant text using on-device YOLO detection.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Prevent theme flash: apply saved classes before paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{
              var m=JSON.parse(localStorage.getItem('"braille:colorMode"')||'"light"')||'light';
              var v=JSON.parse(localStorage.getItem('"braille:variant"')||'"ocean"')||'ocean';
              var dark=m==='dark';
              var cls=[];
              if(dark)cls.push('dark');
              cls.push('theme-'+v);
              document.documentElement.className=cls.join(' ');
            }catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-txt">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
