"use client";
import { useEffect } from "react";

function ServiceWorkerLoader() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}

export default function RootLayout({ children }) {
  return (
    <html lang="de">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#4f46e5" />
      </head>
      <body>
        <ServiceWorkerLoader />
        {children}
      </body>
    </html>
  );
}
