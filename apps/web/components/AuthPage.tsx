import type { ReactNode } from "react";
import { HierarchySquare3 } from "iconsax-react";
import AuthArt from "@/components/AuthArt";
import { APP_NAME } from "@/lib/config";
import "./AuthPage.css";

// The layout of every page you see before you are signed in: a picture on the
// left and the form on the right. On a phone the picture is a strip on top.
export default function AuthPage({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-picture"><AuthArt /></div>
      <div className="auth-side">
        <div className="auth-content">
          <p className="auth-logo">
            <span aria-hidden="true"><HierarchySquare3 size={28} variant="Bold" color="currentColor" /></span>
            {APP_NAME.toLowerCase()}
          </p>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {note && <p className="mt-2 text-sm text-muted">{note}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </main>
  );
}
