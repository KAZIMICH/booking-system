import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Verde Marea",
  description: "Локальная система бронирования ресторана",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
