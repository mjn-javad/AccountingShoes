"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Hesabyar interface error", error);
  }, [error]);

  return <main className="fatal-error" dir="rtl">
    <section>
      <span>!</span>
      <h1>نمایش این بخش با مشکل روبه‌رو شد</h1>
      <p>اطلاعات شما حذف نشده است. دوباره تلاش کنید؛ اگر مشکل ادامه داشت، برنامه را ببندید و مجدداً اجرا کنید.</p>
      {error.digest && <small>کد پیگیری: {error.digest}</small>}
      <button onClick={reset}>تلاش دوباره</button>
    </section>
    <style>{`.fatal-error{min-height:100vh;display:grid;place-items:center;background:#f8fafc;font-family:inherit;padding:24px}.fatal-error section{max-width:520px;background:white;border:1px solid #e2e8f0;border-radius:20px;padding:36px;text-align:center;box-shadow:0 20px 50px #0f172a12}.fatal-error span{display:grid;place-items:center;width:52px;height:52px;margin:auto;border-radius:50%;background:#fee2e2;color:#b91c1c;font-size:28px;font-weight:800}.fatal-error h1{font-size:22px;margin:18px 0 10px}.fatal-error p{color:#64748b;line-height:1.9}.fatal-error small{display:block;color:#94a3b8;margin:10px}.fatal-error button{border:0;border-radius:10px;background:#0f766e;color:white;padding:11px 22px;font:inherit;cursor:pointer}`}</style>
  </main>;
}

