import "./style.css";
import { tryBrand } from "@/lib/brand";
export async function generateMetadata() {
  return {
    title: (await tryBrand()).name,
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
