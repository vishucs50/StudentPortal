import "./style.css";
import { Toaster } from "sonner";
export const metadata = { title: "ExamShield | Examination security" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster richColors />
      </body>
    </html>
  );
}
